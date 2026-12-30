import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { recordAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import { MAX_TICKET_EVIDENCE_SIZE } from "@/lib/ticket-evidence-service";
import { notifyTicketAction } from "@/lib/ticket-telegram-notifier";
import { getTicketNotificationSnapshot } from "@/lib/ticket-notification-snapshot";
import {
  detectImageMimeType,
  normalizeImageMimeType,
} from "@/lib/image-upload";

const ACTIVITY_PHOTO_MIME_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const ACTIVITY_STORAGE_ROOT = path.join(process.cwd(), "storage");
const MAX_ACTIVITY_DESCRIPTION_LENGTH = 2000;

function isSuperAdmin(actor) {
  return actor?.roleName === ROLES.SUPER_ADMIN;
}

function resolveStorageAbsolutePath(storagePath) {
  const absolute = path.join(ACTIVITY_STORAGE_ROOT, storagePath);
  const relative = path.relative(ACTIVITY_STORAGE_ROOT, absolute);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new ServiceError(400, "Path foto aktivitas tidak valid.");
  }
  return absolute;
}

function getActivityPhotoRecords(activity) {
  const stored = Array.isArray(activity?.photos)
    ? activity.photos
        .filter((photo) => photo && typeof photo === "object" && photo.storagePath)
        .map((photo) => ({
          id: photo.id || randomUUID(),
          storagePath: photo.storagePath,
          mimeType: photo.mimeType || "image/jpeg",
          fileName: photo.fileName || "foto-aktivitas.jpg",
          fileSize: photo.fileSize ?? null,
        }))
    : [];

  if (stored.length > 0) return stored;
  if (activity?.photoPath) {
    return [
      {
        id: "legacy",
        storagePath: activity.photoPath,
        mimeType: activity.photoMimeType || "image/jpeg",
        fileName: activity.photoFileName || "foto-aktivitas.jpg",
        fileSize: activity.photoSize ?? null,
      },
    ];
  }
  return [];
}

export function serializeTicketWorkActivity(activity) {
  if (!activity) return null;
  const photoRecords = getActivityPhotoRecords(activity);
  const photos = photoRecords.map((photo) => ({
    id: photo.id,
    fileName: photo.fileName,
    mimeType: photo.mimeType,
    fileSize: photo.fileSize,
    photoUrl: `/api/tickets/${activity.ticketId}/activities/${activity.id}/photos/${photo.id}/file`,
  }));
  const firstPhoto = photos[0] || null;
  const hasPhoto = photos.length > 0;
  return {
    id: activity.id,
    ticketId: activity.ticketId,
    description: activity.description,
    createdAt: activity.createdAt ? activity.createdAt.toISOString() : null,
    createdById: activity.createdById || null,
    createdBy: activity.createdBy
      ? { id: activity.createdBy.id, name: activity.createdBy.name }
      : null,
    hasPhoto,
    photoFileName: firstPhoto?.fileName || null,
    photoMimeType: firstPhoto?.mimeType || null,
    photoSize: firstPhoto?.fileSize ?? null,
    photoUrl: hasPhoto
      ? `/api/tickets/${activity.ticketId}/activities/${activity.id}/file`
      : null,
    photos,
  };
}

function normalizeDescription(value) {
  const description = String(value ?? "").trim();
  if (!description) {
    throw new ServiceError(400, "Keterangan aktivitas pengerjaan wajib diisi.");
  }
  if (description.length > MAX_ACTIVITY_DESCRIPTION_LENGTH) {
    throw new ServiceError(
      400,
      `Keterangan aktivitas pengerjaan maksimal ${MAX_ACTIVITY_DESCRIPTION_LENGTH} karakter.`
    );
  }
  return description;
}

function validatePhotoFile(file) {
  if (!file) return null;
  const mimeType = normalizeImageMimeType(file.mimeType);
  const extension = ACTIVITY_PHOTO_MIME_EXTENSIONS[mimeType];
  if (!extension) {
    throw new ServiceError(
      400,
      "Format foto tidak didukung. Gunakan JPG, PNG, atau WebP."
    );
  }
  const buffer = file.buffer;
  if (!buffer || buffer.length === 0) {
    throw new ServiceError(400, "Foto aktivitas tidak boleh kosong.");
  }
  if (buffer.length > MAX_TICKET_EVIDENCE_SIZE) {
    throw new ServiceError(400, "Ukuran foto aktivitas maksimal 10 MB.");
  }
  const detected = detectImageMimeType(buffer);
  if (!detected || detected !== mimeType) {
    throw new ServiceError(
      400,
      "File yang diunggah bukan gambar yang valid. Gunakan JPG, PNG, atau WebP."
    );
  }
  return {
    buffer,
    mimeType,
    extension,
    fileName: String(file.name || `foto-aktivitas${extension}`).slice(0, 200),
  };
}

const ACTIVITY_TICKET_SELECT = {
  id: true,
  ticketNumber: true,
  type: true,
  status: true,
};

async function assertCanManageWorkActivity(tx, { actor, ticket }) {
  if (ticket.status !== "PROSES" && ticket.status !== "DITOLAK") {
    throw new ServiceError(
      409,
      "Aktivitas pengerjaan hanya dapat diubah saat tiket berstatus PROSES atau DITOLAK."
    );
  }

  if (isSuperAdmin(actor)) return;

  if (
    actor?.roleName !== ROLES.TEKNISI &&
    actor?.roleName !== ROLES.HELPDESK
  ) {
    throw new ServiceError(
      403,
      "Hanya teknisi atau helpdesk yang sedang bertugas dan SUPER ADMIN yang dapat mengubah aktivitas pengerjaan."
    );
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
      "Hanya teknisi yang sedang bertugas pada tiket ini yang dapat mengubah aktivitas pengerjaan."
    );
  }
}

async function assertCanViewActivityFile({ user, activity }) {
  if (hasPermission(user, PERMISSIONS.TICKETS_VIEW)) return;

  const canViewAssigned = hasPermission(
    user,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED
  );
  if (!canViewAssigned) {
    throw new ServiceError(403, "Anda tidak memiliki izin melihat tiket.");
  }

  const ticket = activity.ticket;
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

export async function saveTicketWorkActivity({
  actor,
  ticketId,
  description,
  file,
  files = [],
  meta,
}) {
  const normalizedDescription = normalizeDescription(description);
  const rawFiles = [
    ...(Array.isArray(files) ? files : []),
    ...(file ? [file] : []),
  ];
  const validatedPhotos = rawFiles
    .map((item) => validatePhotoFile(item))
    .filter(Boolean);
  const activityId = randomUUID();
  const preparedPhotos = validatedPhotos.map((photo) => {
    const photoId = randomUUID();
    const storagePath = path.join(
      "ticket-activity",
      ticketId,
      activityId,
      `${photoId}${photo.extension}`
    );
    return {
      id: photoId,
      fileName: photo.fileName,
      mimeType: photo.mimeType,
      fileSize: photo.buffer.length,
      storagePath,
      absolutePath: resolveStorageAbsolutePath(storagePath),
      buffer: photo.buffer,
    };
  });
  let created = null;

  try {
    for (const photo of preparedPhotos) {
      await mkdir(path.dirname(photo.absolutePath), { recursive: true });
      await writeFile(photo.absolutePath, photo.buffer);
    }

    created = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { id: ticketId },
        select: ACTIVITY_TICKET_SELECT,
      });

      if (!ticket) {
        throw new ServiceError(404, "Tiket tidak ditemukan.");
      }

      await assertCanManageWorkActivity(tx, { actor, ticket });

      const activity = await tx.ticketWorkActivity.create({
        data: {
          id: activityId,
          ticketId,
          description: normalizedDescription,
          photos:
            preparedPhotos.length > 0
              ? preparedPhotos.map((photo) => ({
                  id: photo.id,
                  storagePath: photo.storagePath,
                  mimeType: photo.mimeType,
                  fileName: photo.fileName,
                  fileSize: photo.fileSize,
                }))
              : null,
          createdById: actor.id,
        },
        include: {
          createdBy: { select: { id: true, name: true } },
        },
      });

      await tx.ticketActivity.create({
        data: {
          ticketId,
          actorId: actor.id,
          fromStatus: ticket.status,
          toStatus: ticket.status,
          action: "AKTIVITAS_PENGERJAAN_DITAMBAHKAN",
          description: `Aktivitas pengerjaan ditambahkan: ${normalizedDescription.slice(0, 120)}${normalizedDescription.length > 120 ? "…" : ""}`,
        },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_WORK_ACTIVITY_ADDED",
        entity: "Ticket",
        entityId: ticketId,
        newData: {
          activityId: activity.id,
          ticketNumber: ticket.ticketNumber,
          description: normalizedDescription,
          hasPhoto: preparedPhotos.length > 0,
          photoCount: preparedPhotos.length,
          photoFileNames: preparedPhotos.map((photo) => photo.fileName),
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      return activity;
    });
  } catch (error) {
    await Promise.all(
      preparedPhotos.map((photo) =>
        unlink(photo.absolutePath).catch(() => {})
      )
    );
    throw error;
  }

  // Broadcast Telegram: setiap penambahan aktivitas mengirim pesan baru
  // berisi seluruh timeline aktivitas pengerjaan tiket sampai saat ini.
  try {
    const snapshot = await getTicketNotificationSnapshot(ticketId);
    if (snapshot) {
      await notifyTicketAction({
        action: "Aktivitas Pengerjaan",
        ticket: snapshot,
        actor,
        activities: snapshot.workActivities || [],
        occurredAt: created.createdAt,
      });
    }
  } catch (error) {
    console.error(
      `[notifier] Gagal mengirim broadcast aktivitas pengerjaan tiket ${ticketId}: ${error?.message || error}`
    );
  }

  return serializeTicketWorkActivity(created);
}

export async function deleteTicketWorkActivity({
  actor,
  ticketId,
  activityId,
  meta,
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const activity = await tx.ticketWorkActivity.findUnique({
      where: { id: activityId },
      include: {
        ticket: {
          select: ACTIVITY_TICKET_SELECT,
        },
      },
    });

    if (!activity || activity.ticketId !== ticketId) {
      throw new ServiceError(404, "Aktivitas pengerjaan tidak ditemukan.");
    }

    await assertCanManageWorkActivity(tx, {
      actor,
      ticket: activity.ticket,
    });

    await tx.ticketWorkActivity.delete({ where: { id: activityId } });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: activity.ticket.status,
        toStatus: activity.ticket.status,
        action: "AKTIVITAS_PENGERJAAN_DIHAPUS",
        description: `Aktivitas pengerjaan dihapus: ${activity.description.slice(0, 120)}${activity.description.length > 120 ? "…" : ""}`,
      },
    });

    const photoRecords = getActivityPhotoRecords(activity);
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_WORK_ACTIVITY_DELETED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        activityId: activity.id,
        ticketNumber: activity.ticket.ticketNumber,
        description: activity.description,
        hasPhoto: photoRecords.length > 0,
        photoCount: photoRecords.length,
        photoFileName: photoRecords[0]?.fileName || null,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return { activity, photoRecords };
  });

  await Promise.all(
    deleted.photoRecords.map((photo) =>
      unlink(resolveStorageAbsolutePath(photo.storagePath)).catch(() => {})
    )
  );

  return serializeTicketWorkActivity(deleted.activity);
}

async function loadTicketWorkActivityFile({
  user,
  ticketId,
  activityId,
  photoId = null,
}) {
  const activity = await prisma.ticketWorkActivity.findUnique({
    where: { id: activityId },
    include: {
      createdBy: { select: { id: true, name: true } },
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

  if (!activity || activity.ticketId !== ticketId) {
    throw new ServiceError(404, "Foto aktivitas pengerjaan tidak ditemukan.");
  }

  const photoRecords = getActivityPhotoRecords(activity);
  const photo = photoId
    ? photoRecords.find((item) => item.id === photoId)
    : photoRecords[0];
  if (!photo) {
    throw new ServiceError(404, "Foto aktivitas pengerjaan tidak ditemukan.");
  }

  await assertCanViewActivityFile({ user, activity });

  const absolutePath = resolveStorageAbsolutePath(photo.storagePath);
  let buffer;
  try {
    buffer = await readFile(absolutePath);
  } catch {
    throw new ServiceError(
      404,
      "File foto aktivitas pengerjaan tidak ditemukan di server."
    );
  }

  return {
    buffer,
    mimeType: photo.mimeType || "image/jpeg",
    fileName: photo.fileName || "foto-aktivitas.jpg",
    activity: serializeTicketWorkActivity(activity),
  };
}

export async function getTicketWorkActivityFile({
  user,
  ticketId,
  activityId,
}) {
  return loadTicketWorkActivityFile({ user, ticketId, activityId });
}

export async function getTicketWorkActivityPhotoFile({
  user,
  ticketId,
  activityId,
  photoId,
}) {
  return loadTicketWorkActivityFile({ user, ticketId, activityId, photoId });
}
