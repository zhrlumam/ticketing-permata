import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { recordAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";

export const MAX_TICKET_EVIDENCE_SIZE = 10 * 1024 * 1024;

const EVIDENCE_MIME_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const EVIDENCE_STORAGE_ROOT = path.join(process.cwd(), "storage");

function isSuperAdmin(actor) {
  return actor?.roleName === ROLES.SUPER_ADMIN;
}

export function serializeTicketEvidence(evidence) {
  if (!evidence) return null;
  return {
    id: evidence.id,
    ticketId: evidence.ticketId,
    fileName: evidence.fileName,
    mimeType: evidence.mimeType,
    fileSize: evidence.fileSize,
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
  if (!absolute.startsWith(EVIDENCE_STORAGE_ROOT)) {
    throw new ServiceError(400, "Path penyimpanan foto tidak valid.");
  }
  return absolute;
}

async function assertCanCaptureEvidence(tx, { actor, ticket }) {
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

  if (ticket.status !== "PROSES") {
    throw new ServiceError(
      409,
      "Foto bukti hanya dapat ditambahkan saat tiket berstatus PROSES."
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
  if (ticket.status === "BARU") return;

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

export async function saveTicketEvidence({ actor, ticketId, file, meta }) {
  const mimeType = String(file?.mimeType || "").toLowerCase();
  const extension = EVIDENCE_MIME_EXTENSIONS[mimeType];

  if (!extension) {
    throw new ServiceError(
      400,
      "Format foto tidak didukung. Gunakan JPG, PNG, atau WebP."
    );
  }

  const buffer = file?.buffer;
  if (!buffer || buffer.length === 0) {
    throw new ServiceError(400, "Foto bukti tidak boleh kosong.");
  }
  if (buffer.length > MAX_TICKET_EVIDENCE_SIZE) {
    throw new ServiceError(
      400,
      "Ukuran foto bukti maksimal 10 MB."
    );
  }

  const evidenceId = randomUUID();
  const storagePath = path.join(
    "ticket-evidence",
    ticketId,
    `${evidenceId}${extension}`
  );
  const absolutePath = resolveStorageAbsolutePath(storagePath);
  const originalName = String(file.name || `foto-bukti${extension}`).slice(
    0,
    200
  );

  let created = null;

  try {
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, buffer);

    created = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { id: ticketId },
        select: { id: true, ticketNumber: true, status: true },
      });

      if (!ticket) {
        throw new ServiceError(404, "Tiket tidak ditemukan.");
      }

      await assertCanCaptureEvidence(tx, { actor, ticket });

      const evidence = await tx.ticketEvidence.create({
        data: {
          id: evidenceId,
          ticketId,
          fileName: originalName,
          mimeType,
          fileSize: buffer.length,
          storagePath,
          uploadedById: actor.id,
        },
        include: {
          uploadedBy: { select: { id: true, name: true } },
        },
      });

      await tx.ticketActivity.create({
        data: {
          ticketId,
          actorId: actor.id,
          fromStatus: ticket.status,
          toStatus: ticket.status,
          action: "FOTO_BUKTI_DITAMBAHKAN",
          description: `Foto bukti ditambahkan: ${originalName}.`,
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
          fileName: originalName,
          mimeType,
          fileSize: buffer.length,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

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

    const isOwner = evidence.uploadedById === actor.id;
    if (!isOwner && !isSuperAdmin(actor)) {
      throw new ServiceError(
        403,
        "Hanya pengunggah foto atau SUPER ADMIN yang dapat menghapus foto bukti ini."
      );
    }

    if (!isSuperAdmin(actor) && evidence.ticket.status === "PROSES") {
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

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: evidence.ticket.status,
        toStatus: evidence.ticket.status,
        action: "FOTO_BUKTI_DIHAPUS",
        description: `Foto bukti dihapus: ${evidence.fileName}.`,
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
