import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { recordAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import { MAX_TICKET_EVIDENCE_SIZE } from "@/lib/ticket-evidence-service";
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

export function serializeTicketTerminationActivity(activity) {
  if (!activity) return null;
  const hasPhoto = Boolean(activity.photoPath);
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
    photoFileName: activity.photoFileName || null,
    photoMimeType: activity.photoMimeType || null,
    photoSize: activity.photoSize ?? null,
    photoUrl: hasPhoto
      ? `/api/tickets/${activity.ticketId}/termination-activities/${activity.id}/file`
      : null,
  };
}

function normalizeDescription(value) {
  const description = String(value ?? "").trim();
  if (!description) {
    throw new ServiceError(400, "Keterangan aktivitas Terminasi wajib diisi.");
  }
  if (description.length > MAX_ACTIVITY_DESCRIPTION_LENGTH) {
    throw new ServiceError(
      400,
      `Keterangan aktivitas Terminasi maksimal ${MAX_ACTIVITY_DESCRIPTION_LENGTH} karakter.`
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

async function assertCanManageTerminationActivity(tx, { actor, ticket }) {
  if (ticket.type !== "TERMINASI") {
    throw new ServiceError(
      400,
      "Aktivitas Terminasi hanya dapat diisi pada tiket jenis TERMINASI."
    );
  }

  if (ticket.status !== "PROSES" && ticket.status !== "DITOLAK") {
    throw new ServiceError(
      409,
      "Aktivitas Terminasi hanya dapat diubah saat tiket berstatus PROSES atau DITOLAK."
    );
  }

  if (isSuperAdmin(actor)) return;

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
      "Hanya petugas yang sedang menangani tiket ini yang dapat mengubah Aktivitas Terminasi."
    );
  }
}

async function assertCanViewActivityFile({ user, activity }) {
  const canViewAll = hasPermission(user, PERMISSIONS.TICKETS_VIEW);
  if (canViewAll) return;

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

export async function saveTicketTerminationActivity({
  actor,
  ticketId,
  description,
  file,
  meta,
}) {
  const normalizedDescription = normalizeDescription(description);
  const photo = validatePhotoFile(file);
  const activityId = randomUUID();
  let storagePath = null;
  let absolutePath = null;

  if (photo) {
    storagePath = path.join(
      "termination-activity",
      ticketId,
      `${activityId}${photo.extension}`
    );
    absolutePath = resolveStorageAbsolutePath(storagePath);
  }

  let created = null;
  try {
    if (photo) {
      await mkdir(path.dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, photo.buffer);
    }

    created = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { id: ticketId },
        select: {
          id: true,
          ticketNumber: true,
          type: true,
          status: true,
        },
      });

      if (!ticket) {
        throw new ServiceError(404, "Tiket tidak ditemukan.");
      }

      await assertCanManageTerminationActivity(tx, { actor, ticket });

      const activity = await tx.ticketTerminationActivity.create({
        data: {
          id: activityId,
          ticketId,
          description: normalizedDescription,
          photoPath: storagePath,
          photoMimeType: photo?.mimeType ?? null,
          photoFileName: photo?.fileName ?? null,
          photoSize: photo?.buffer.length ?? null,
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
          action: "AKTIVITAS_TERMINASI_DITAMBAHKAN",
          description: `Aktivitas Terminasi ditambahkan: ${normalizedDescription.slice(0, 120)}${normalizedDescription.length > 120 ? "…" : ""}`,
        },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_TERMINATION_ACTIVITY_ADDED",
        entity: "Ticket",
        entityId: ticketId,
        newData: {
          activityId: activity.id,
          ticketNumber: ticket.ticketNumber,
          description: normalizedDescription,
          hasPhoto: Boolean(photo),
          photoFileName: photo?.fileName ?? null,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      return activity;
    });
  } catch (error) {
    if (absolutePath) await unlink(absolutePath).catch(() => {});
    throw error;
  }

  return serializeTicketTerminationActivity(created);
}

export async function deleteTicketTerminationActivity({
  actor,
  ticketId,
  activityId,
  meta,
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const activity = await tx.ticketTerminationActivity.findUnique({
      where: { id: activityId },
      include: {
        ticket: {
          select: {
            id: true,
            ticketNumber: true,
            type: true,
            status: true,
          },
        },
      },
    });

    if (!activity || activity.ticketId !== ticketId) {
      throw new ServiceError(404, "Aktivitas Terminasi tidak ditemukan.");
    }

    await assertCanManageTerminationActivity(tx, {
      actor,
      ticket: activity.ticket,
    });

    await tx.ticketTerminationActivity.delete({ where: { id: activityId } });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: activity.ticket.status,
        toStatus: activity.ticket.status,
        action: "AKTIVITAS_TERMINASI_DIHAPUS",
        description: `Aktivitas Terminasi dihapus: ${activity.description.slice(0, 120)}${activity.description.length > 120 ? "…" : ""}`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_TERMINATION_ACTIVITY_DELETED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        activityId: activity.id,
        ticketNumber: activity.ticket.ticketNumber,
        description: activity.description,
        hasPhoto: Boolean(activity.photoPath),
        photoFileName: activity.photoFileName || null,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return activity;
  });

  if (deleted.photoPath) {
    await unlink(resolveStorageAbsolutePath(deleted.photoPath)).catch(() => {});
  }

  return serializeTicketTerminationActivity(deleted);
}

export async function getTicketTerminationActivityFile({
  user,
  ticketId,
  activityId,
}) {
  const activity = await prisma.ticketTerminationActivity.findUnique({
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

  if (!activity || activity.ticketId !== ticketId || !activity.photoPath) {
    throw new ServiceError(404, "Foto aktivitas Terminasi tidak ditemukan.");
  }

  await assertCanViewActivityFile({ user, activity });

  const absolutePath = resolveStorageAbsolutePath(activity.photoPath);
  let buffer;
  try {
    buffer = await readFile(absolutePath);
  } catch {
    throw new ServiceError(
      404,
      "File foto aktivitas Terminasi tidak ditemukan di server."
    );
  }

  return {
    buffer,
    mimeType: activity.photoMimeType || "image/jpeg",
    fileName: activity.photoFileName || "foto-aktivitas.jpg",
    activity: serializeTicketTerminationActivity(activity),
  };
}
