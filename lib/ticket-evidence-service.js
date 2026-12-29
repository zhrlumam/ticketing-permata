import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { recordAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import {
  IMAGE_UPLOAD_MIME_EXTENSIONS,
  MAX_IMAGE_UPLOAD_SIZE,
  MAX_IMAGE_UPLOAD_SIZE_MB,
  detectImageMimeType,
  normalizeImageMimeType,
  validateImageFormat,
} from "@/lib/image-upload";
import {
  MAX_TICKET_EVIDENCE_COUNT,
  TICKET_EVIDENCE_CATEGORIES,
  TICKET_EVIDENCE_CATEGORY_LABELS,
  getAllowedTicketEvidenceCategories,
  isNewInstallationTicket,
} from "@/lib/ticket-constants";

export const MAX_TICKET_EVIDENCE_SIZE = MAX_IMAGE_UPLOAD_SIZE;

const EVIDENCE_STORAGE_ROOT = path.join(process.cwd(), "storage");

function isSuperAdmin(actor) {
  return actor?.roleName === ROLES.SUPER_ADMIN;
}

function serializeDecimal(value) {
  if (value === null || value === undefined) return null;
  return value.toString();
}

function parseCoordinateInput(value, label, min, max) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new ServiceError(400, `${label} foto tidak valid.`);
  }
  return parsed;
}

function normalizeEvidenceCategory(value) {
  const category = String(
    value || TICKET_EVIDENCE_CATEGORIES.BUKTI
  )
    .trim()
    .toUpperCase();
  if (!Object.values(TICKET_EVIDENCE_CATEGORIES).includes(category)) {
    throw new ServiceError(400, "Kategori foto tiket tidak valid.");
  }
  return category;
}

function buildEvidenceMapUrl(latitude, longitude, mapUrl) {
  let explicit = "";
  if (typeof mapUrl === "string" && mapUrl.trim()) {
    try {
      const parsed = new URL(mapUrl.trim());
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        explicit = parsed.toString().slice(0, 500);
      }
    } catch {
      explicit = "";
    }
  }
  if (explicit) return explicit;
  if (typeof latitude === "number" && typeof longitude === "number") {
    return `https://www.google.com/maps?q=${latitude},${longitude}`;
  }
  return null;
}

export function serializeTicketEvidence(evidence) {
  if (!evidence) return null;
  const category = evidence.category || TICKET_EVIDENCE_CATEGORIES.BUKTI;
  return {
    id: evidence.id,
    ticketId: evidence.ticketId,
    category,
    categoryLabel:
      TICKET_EVIDENCE_CATEGORY_LABELS[category] || category,
    fileName: evidence.fileName,
    mimeType: evidence.mimeType,
    fileSize: evidence.fileSize,
    latitude: serializeDecimal(evidence.latitude),
    longitude: serializeDecimal(evidence.longitude),
    mapUrl: evidence.mapUrl || null,
    uploadedById: evidence.uploadedById || null,
    uploadedBy: evidence.uploadedBy
      ? { id: evidence.uploadedBy.id, name: evidence.uploadedBy.name }
      : null,
    createdAt: evidence.createdAt ? evidence.createdAt.toISOString() : null,
    fileUrl: `/api/tickets/${evidence.ticketId}/evidence/${evidence.id}/file`,
  };
}

function resolveStorageAbsolutePath(storagePath) {
  const absolute = path.join(EVIDENCE_STORAGE_ROOT, storagePath);
  const relative = path.relative(EVIDENCE_STORAGE_ROOT, absolute);
  if (
    !relative ||
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    throw new ServiceError(400, "Path penyimpanan foto tidak valid.");
  }
  return absolute;
}

async function assertCanCaptureEvidence(tx, { actor, ticket }) {
  if (ticket.status === "DONE") {
    throw new ServiceError(
      409,
      "Foto bukti tidak dapat ditambahkan karena tiket sudah DONE dan ditutup buku."
    );
  }

  if (ticket.status === "MENUNGGU_VERIFIKASI") {
    throw new ServiceError(
      409,
      "Foto bukti tidak dapat ditambahkan karena tiket sedang menunggu verifikasi Helpdesk."
    );
  }

  if (ticket.status === "DIBATALKAN") {
    throw new ServiceError(
      409,
      "Foto bukti tidak dapat ditambahkan karena tiket sudah DIBATALKAN."
    );
  }

  if (isSuperAdmin(actor)) {
    return;
  }

  const assignment = await tx.ticketAssignment.findFirst({
    where: {
      ticketId: ticket.id,
      technicianId: actor.id,
      status: "DIAMBIL",
    },
    select: { id: true },
  });

  if (!assignment) {
    throw new ServiceError(
      403,
      "Hanya teknisi pelaksana yang dapat menambahkan foto bukti tiket ini."
    );
  }

  if (ticket.status !== "PROSES" && ticket.status !== "DITOLAK") {
    throw new ServiceError(
      409,
      "Foto bukti hanya dapat ditambahkan saat tiket berstatus PROSES atau DITOLAK."
    );
  }
}

async function assertCanViewEvidenceFile({ user, evidence }) {
  const canViewAll = hasPermission(user, PERMISSIONS.TICKETS_VIEW);
  if (canViewAll) return;

  const canViewAssigned = hasPermission(
    user,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED
  );
  if (!canViewAssigned) {
    throw new ServiceError(403, "Anda tidak memiliki izin melihat tiket.");
  }

  const ticket = evidence.ticket;

  const isAssigned = ticket.assignments.some(
    (assignment) =>
      assignment.technicianId === user.id &&
      assignment.status !== "DIBATALKAN"
  );
  const hasHandedOver = (ticket.activities || []).some(
    (activity) =>
      activity.actorId === user.id && activity.action === "SERAH_TERIMA_TIKET"
  );

  if (!isAssigned && !hasHandedOver) {
    throw new ServiceError(403, "Anda tidak memiliki akses ke tiket ini.");
  }
}

export async function saveTicketEvidence({
  actor,
  ticketId,
  file,
  category,
  latitude,
  longitude,
  mapUrl,
  meta,
}) {
  const originalName = String(file?.name || "").trim().slice(0, 200);
  const mimeType = normalizeImageMimeType(file?.mimeType);

  const formatError = validateImageFormat({
    name: originalName,
    mimeType,
  });
  if (formatError) {
    throw new ServiceError(400, formatError);
  }
  const allowedExtensions = IMAGE_UPLOAD_MIME_EXTENSIONS[mimeType];
  const extension = allowedExtensions?.[0] || "";
  if (!extension) {
    throw new ServiceError(
      400,
      "Format foto tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP."
    );
  }

  const buffer = file?.buffer;
  if (!buffer || buffer.length === 0) {
    throw new ServiceError(400, "Foto bukti tidak boleh kosong.");
  }
  if (buffer.length > MAX_TICKET_EVIDENCE_SIZE) {
    throw new ServiceError(
      400,
      `Ukuran foto bukti maksimal ${MAX_IMAGE_UPLOAD_SIZE_MB} MB.`
    );
  }

  // Tolak file non-gambar atau file yang MIME-nya tidak sesuai isi file.
  const detectedMimeType = detectImageMimeType(buffer);
  if (!detectedMimeType || detectedMimeType !== mimeType) {
    throw new ServiceError(
      400,
      "File yang diunggah bukan gambar yang valid. Gunakan JPG, JPEG, PNG, atau WEBP."
    );
  }

  const requestedCategory = normalizeEvidenceCategory(category);
  const evidenceLatitude = parseCoordinateInput(
    latitude,
    "Latitude",
    -90,
    90
  );
  const evidenceLongitude = parseCoordinateInput(
    longitude,
    "Longitude",
    -180,
    180
  );
  const evidenceMapUrl = buildEvidenceMapUrl(
    evidenceLatitude,
    evidenceLongitude,
    mapUrl
  );

  const evidenceId = randomUUID();
  const storagePath = path.join(
    "ticket-evidence",
    ticketId,
    `${evidenceId}${extension}`
  );
  const absolutePath = resolveStorageAbsolutePath(storagePath);

  let created = null;

  try {
    created = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { id: ticketId },
        select: {
          id: true,
          ticketNumber: true,
          type: true,
          status: true,
          customerId: true,
          installation: { select: { layanan: true } },
        },
      });

      if (!ticket) {
        throw new ServiceError(404, "Tiket tidak ditemukan.");
      }

      await assertCanCaptureEvidence(tx, { actor, ticket });

      const allowedCategories = getAllowedTicketEvidenceCategories(ticket);
      if (!allowedCategories.includes(requestedCategory)) {
        throw new ServiceError(
          400,
          `${TICKET_EVIDENCE_CATEGORY_LABELS[requestedCategory] || "Kategori foto"} tidak berlaku untuk tiket jenis ini.`
        );
      }

      if (
        requestedCategory === TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER &&
        !ticket.customerId &&
        !isNewInstallationTicket(ticket)
      ) {
        throw new ServiceError(
          409,
          "Data pelanggan pada tiket belum tersedia untuk menyimpan foto rumah customer."
        );
      }

      // Serialisasi unggahan bersamaan pada tiket yang sama agar kuota foto
      // tidak terlampaui oleh dua permintaan yang membaca jumlah yang sama.
      await tx.$queryRaw`
        SELECT "id" FROM "Ticket" WHERE "id" = ${ticketId}::uuid FOR UPDATE
      `;

      const evidenceCount = await tx.ticketEvidence.count({
        where: { ticketId },
      });
      if (evidenceCount >= MAX_TICKET_EVIDENCE_COUNT) {
        throw new ServiceError(
          409,
          `Maksimal ${MAX_TICKET_EVIDENCE_COUNT} foto per tiket.`
        );
      }

      await mkdir(path.dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, buffer);

      const evidence = await tx.ticketEvidence.create({
        data: {
          id: evidenceId,
          ticketId,
          category: requestedCategory,
          fileName: originalName,
          mimeType,
          fileSize: buffer.length,
          storagePath,
          latitude: evidenceLatitude,
          longitude: evidenceLongitude,
          mapUrl: evidenceMapUrl,
          uploadedById: actor.id,
        },
        include: {
          uploadedBy: { select: { id: true, name: true } },
        },
      });

      const categoryLabel =
        TICKET_EVIDENCE_CATEGORY_LABELS[requestedCategory] || "Foto bukti";

      await tx.ticketActivity.create({
        data: {
          ticketId,
          actorId: actor.id,
          fromStatus: ticket.status,
          toStatus: ticket.status,
          action: "FOTO_BUKTI_DITAMBAHKAN",
          description: `${categoryLabel} ditambahkan: ${originalName}.`,
        },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_EVIDENCE_ADDED",
        entity: "TicketEvidence",
        entityId: evidence.id,
        newData: {
          ticketId,
          ticketNumber: ticket.ticketNumber,
          category: requestedCategory,
          fileName: originalName,
          mimeType,
          fileSize: buffer.length,
          latitude: evidenceLatitude,
          longitude: evidenceLongitude,
          mapUrl: evidenceMapUrl,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      // Foto Rumah Customer ikut disimpan ke data pelanggan beserta
      // long/lat/maps. Untuk Instalasi Baru data pelanggan baru dibuat saat
      // tiket DONE, sehingga penyalinan dilakukan di completeTicket.
      if (
        requestedCategory === TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER &&
        ticket.customerId
      ) {
        const hasCoords =
          evidenceLatitude !== null && evidenceLongitude !== null;
        await tx.customer.update({
          where: { id: ticket.customerId },
          data: {
            housePhotoPath: storagePath,
            housePhotoMimeType: mimeType,
            housePhotoUpdatedAt: evidence.createdAt,
            ...(hasCoords
              ? {
                  latitude: evidenceLatitude,
                  longitude: evidenceLongitude,
                }
              : {}),
            ...(evidenceMapUrl ? { mapUrl: evidenceMapUrl } : {}),
          },
        });

        await recordAuditLog(tx, {
          userId: actor.id,
          action: "CUSTOMER_HOUSE_PHOTO_UPDATED",
          entity: "Customer",
          entityId: ticket.customerId,
          newData: {
            ticketId,
            ticketNumber: ticket.ticketNumber,
            evidenceId: evidence.id,
            fileName: originalName,
            latitude: evidenceLatitude,
            longitude: evidenceLongitude,
            mapUrl: evidenceMapUrl,
          },
          ipAddress: meta?.ipAddress || null,
          userAgent: meta?.userAgent || null,
        });
      }

      return evidence;
    });
  } catch (error) {
    await unlink(absolutePath).catch(() => {});
    throw error;
  }

  return serializeTicketEvidence(created);
}

export async function getTicketEvidenceFile({ user, ticketId, evidenceId }) {
  const evidence = await prisma.ticketEvidence.findUnique({
    where: { id: evidenceId },
    include: {
      ticket: {
        select: {
          id: true,
          status: true,
          assignments: {
            select: { technicianId: true, status: true },
          },
          activities: {
            where: { action: "SERAH_TERIMA_TIKET" },
            select: { actorId: true, action: true },
          },
        },
      },
    },
  });

  if (!evidence || evidence.ticketId !== ticketId) {
    throw new ServiceError(404, "Foto bukti tidak ditemukan.");
  }

  await assertCanViewEvidenceFile({ user, evidence });

  const absolutePath = resolveStorageAbsolutePath(evidence.storagePath);

  let buffer;
  try {
    buffer = await readFile(absolutePath);
  } catch {
    throw new ServiceError(404, "File foto bukti tidak ditemukan di server.");
  }

  return {
    buffer,
    mimeType: evidence.mimeType,
    fileName: evidence.fileName,
    evidence: serializeTicketEvidence(evidence),
  };
}

export async function deleteTicketEvidence({
  actor,
  ticketId,
  evidenceId,
  meta,
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const evidence = await tx.ticketEvidence.findUnique({
      where: { id: evidenceId },
      include: {
        ticket: {
          select: {
            id: true,
            ticketNumber: true,
            status: true,
            customerId: true,
            assignments: {
              select: { technicianId: true, status: true },
            },
          },
        },
      },
    });

    if (!evidence || evidence.ticketId !== ticketId) {
      throw new ServiceError(404, "Foto bukti tidak ditemukan.");
    }

    if (evidence.ticket.status === "DONE") {
      throw new ServiceError(
        409,
        "Foto bukti tidak dapat dihapus karena tiket sudah DONE dan ditutup buku."
      );
    }

    if (evidence.ticket.status === "MENUNGGU_VERIFIKASI") {
      throw new ServiceError(
        409,
        "Foto bukti tidak dapat dihapus karena tiket sedang menunggu verifikasi Helpdesk."
      );
    }

    if (evidence.ticket.status === "DIBATALKAN") {
      throw new ServiceError(
        409,
        "Foto bukti tidak dapat dihapus karena tiket sudah DIBATALKAN."
      );
    }

    const isOwner = evidence.uploadedById === actor.id;
    if (!isOwner && !isSuperAdmin(actor)) {
      throw new ServiceError(
        403,
        "Hanya pengunggah foto atau SUPER ADMIN yang dapat menghapus foto bukti ini."
      );
    }

    if (
      !isSuperAdmin(actor) &&
      (evidence.ticket.status === "PROSES" ||
        evidence.ticket.status === "DITOLAK")
    ) {
      const isActivePic = evidence.ticket.assignments.some(
        (assignment) =>
          assignment.technicianId === actor.id &&
          assignment.status === "DIAMBIL"
      );

      if (!isActivePic) {
        throw new ServiceError(
          403,
          "Hanya teknisi pelaksana aktif yang dapat menghapus foto bukti tiket ini."
        );
      }
    }

    await tx.ticketEvidence.delete({ where: { id: evidenceId } });

    // Foto Rumah Customer tersimpan sebagai foto utama rumah di data
    // pelanggan. Bila foto tersebut dihapus, pakai foto rumah terbaru lain
    // pada tiket ini atau kosongkan agar tidak menunjuk file yang terhapus.
    if (
      evidence.category === TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER &&
      evidence.ticket.customerId
    ) {
      const customer = await tx.customer.findUnique({
        where: { id: evidence.ticket.customerId },
        select: { id: true, housePhotoPath: true },
      });

      if (customer?.housePhotoPath === evidence.storagePath) {
        const fallback = await tx.ticketEvidence.findFirst({
          where: {
            ticketId,
            category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
          },
          orderBy: { createdAt: "desc" },
          select: {
            storagePath: true,
            mimeType: true,
            createdAt: true,
            latitude: true,
            longitude: true,
            mapUrl: true,
          },
        });

        await tx.customer.update({
          where: { id: customer.id },
          data: fallback
            ? {
                housePhotoPath: fallback.storagePath,
                housePhotoMimeType: fallback.mimeType,
                housePhotoUpdatedAt: fallback.createdAt,
                latitude: fallback.latitude,
                longitude: fallback.longitude,
                mapUrl: fallback.mapUrl,
              }
            : {
                housePhotoPath: null,
                housePhotoMimeType: null,
                housePhotoUpdatedAt: null,
                latitude: null,
                longitude: null,
                mapUrl: null,
              },
        });
      }
    }

    const categoryLabel =
      TICKET_EVIDENCE_CATEGORY_LABELS[evidence.category] || "Foto bukti";

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: evidence.ticket.status,
        toStatus: evidence.ticket.status,
        action: "FOTO_BUKTI_DIHAPUS",
        description: `${categoryLabel} dihapus: ${evidence.fileName}.`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_EVIDENCE_DELETED",
      entity: "TicketEvidence",
      entityId: evidenceId,
      oldData: {
        ticketId,
        ticketNumber: evidence.ticket.ticketNumber,
        category: evidence.category,
        fileName: evidence.fileName,
        mimeType: evidence.mimeType,
        fileSize: evidence.fileSize,
        uploadedById: evidence.uploadedById,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return evidence;
  });

  await unlink(resolveStorageAbsolutePath(deleted.storagePath)).catch(() => {});

  return serializeTicketEvidence(deleted);
}
