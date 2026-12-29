import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { recordAuditLog } from "@/lib/audit";
import {
  hasPermission,
  isSerpoTechnician,
} from "@/lib/permissions";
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

export function serializeTicketInstallationActivity(activity) {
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
      ? `/api/tickets/${activity.ticketId}/installation-activities/${activity.id}/file`
      : null,
  };
}

function normalizeDescription(value) {
  const description = String(value ?? "").trim();
  if (!description) {
    throw new ServiceError(400, "Keterangan aktivitas Instalasi wajib diisi.");
  }
  if (description.length > MAX_ACTIVITY_DESCRIPTION_LENGTH) {
    throw new ServiceError(
      400,
      `Keterangan aktivitas Instalasi maksimal ${MAX_ACTIVITY_DESCRIPTION_LENGTH} karakter.`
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

function hasSerpoTechnicianAssignment(ticket) {
  return (ticket?.assignments || []).some(
    (assignment) =>
      assignment.status !== "DIBATALKAN" &&
      assignment.technician?.role?.name === ROLES.TEKNISI &&
      (assignment.technician.additionalRoles || []).some(
        (entry) => entry?.role?.name === ROLES.SERPO
      )
  );
}

const ACTIVITY_TICKET_SELECT = {
  id: true,
  ticketNumber: true,
  type: true,
  status: true,
  assignments: {
    select: {
      status: true,
      technician: {
        select: {
          role: { select: { name: true } },
          additionalRoles: {
            select: { role: { select: { name: true } } },
          },
        },
      },
    },
  },
};

async function assertCanManageInstallationActivity(tx, { actor, ticket }) {
  if (ticket.type !== "INSTALASI") {
    throw new ServiceError(
      400,
      "Aktivitas Instalasi hanya dapat diisi pada tiket jenis INSTALASI."
    );
  }

  if (!hasSerpoTechnicianAssignment(ticket)) {
    throw new ServiceError(
      409,
      "Aktivitas Instalasi hanya berlaku untuk tiket Instalasi yang ditangani Teknisi dengan role tambahan SERPO."
    );
  }

  if (ticket.status !== "PROSES" && ticket.status !== "DITOLAK") {
    throw new ServiceError(
      409,
      "Aktivitas Instalasi hanya dapat diubah saat tiket berstatus PROSES atau DITOLAK."
    );
  }

  if (isSuperAdmin(actor)) return;

  if (!isSerpoTechnician(actor)) {
    throw new ServiceError(
      403,
      "Hanya Teknisi dengan role tambahan SERPO yang dapat mengubah Aktivitas Instalasi."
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
      "Hanya petugas SERPO yang sedang menangani tiket ini yang dapat mengubah Aktivitas Instalasi."
    );
  }
}

async function assertCanViewActivityFile({ user, activity }) {
  if (hasPermission(user, PERMISSIONS.TICKETS_VIEW)) return;

  if (!hasPermission(user, PERMISSIONS.TICKETS_VIEW_ASSIGNED)) {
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

export async function saveTicketInstallationActivity({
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
      "installation-activity",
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
        select: ACTIVITY_TICKET_SELECT,
      });

      if (!ticket) {
        throw new ServiceError(404, "Tiket tidak ditemukan.");
      }

      await assertCanManageInstallationActivity(tx, { actor, ticket });

      const activity = await tx.ticketInstallationActivity.create({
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
          action: "AKTIVITAS_INSTALASI_DITAMBAHKAN",
          description: `Aktivitas Instalasi ditambahkan: ${normalizedDescription.slice(0, 120)}${normalizedDescription.length > 120 ? "…" : ""}`,
        },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_INSTALLATION_ACTIVITY_ADDED",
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

  return serializeTicketInstallationActivity(created);
}

export async function deleteTicketInstallationActivity({
  actor,
  ticketId,
  activityId,
  meta,
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const activity = await tx.ticketInstallationActivity.findUnique({
      where: { id: activityId },
      include: {
        ticket: {
          select: ACTIVITY_TICKET_SELECT,
        },
      },
    });

    if (!activity || activity.ticketId !== ticketId) {
      throw new ServiceError(404, "Aktivitas Instalasi tidak ditemukan.");
    }

    await assertCanManageInstallationActivity(tx, {
      actor,
      ticket: activity.ticket,
    });

    await tx.ticketInstallationActivity.delete({ where: { id: activityId } });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: activity.ticket.status,
        toStatus: activity.ticket.status,
        action: "AKTIVITAS_INSTALASI_DIHAPUS",
        description: `Aktivitas Instalasi dihapus: ${activity.description.slice(0, 120)}${activity.description.length > 120 ? "…" : ""}`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_INSTALLATION_ACTIVITY_DELETED",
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

  return serializeTicketInstallationActivity(deleted);
}

export async function getTicketInstallationActivityFile({
  user,
  ticketId,
  activityId,
}) {
  const activity = await prisma.ticketInstallationActivity.findUnique({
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
    throw new ServiceError(404, "Foto aktivitas Instalasi tidak ditemukan.");
  }

  await assertCanViewActivityFile({ user, activity });

  const absolutePath = resolveStorageAbsolutePath(activity.photoPath);
  let buffer;
  try {
    buffer = await readFile(absolutePath);
  } catch {
    throw new ServiceError(
      404,
      "File foto aktivitas Instalasi tidak ditemukan di server."
    );
  }

  return {
    buffer,
    mimeType: activity.photoMimeType || "image/jpeg",
    fileName: activity.photoFileName || "foto-aktivitas.jpg",
    activity: serializeTicketInstallationActivity(activity),
  };
}
