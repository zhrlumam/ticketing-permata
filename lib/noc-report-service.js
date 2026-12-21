import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";

export const MAX_NOC_ATTACHMENT_SIZE = 10 * 1024 * 1024;
export const MAX_NOC_ATTACHMENTS_PER_REPORT = 12;

const NOC_ATTACHMENT_MIME_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const STORAGE_ROOT = path.join(process.cwd(), "storage");

function resolveAttachmentStoragePath(storagePath) {
  const absolute = path.join(STORAGE_ROOT, storagePath);
  if (!absolute.startsWith(STORAGE_ROOT)) {
    throw new ServiceError(400, "Path penyimpanan gambar tidak valid.");
  }
  return absolute;
}

async function removeNocAttachmentFiles(storagePaths = []) {
  await Promise.all(
    storagePaths
      .filter(Boolean)
      .map((storagePath) =>
        unlink(resolveAttachmentStoragePath(storagePath)).catch(() => {})
      )
  );
}

const REPORT_INCLUDE = {
  createdBy: {
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
    },
  },
  attachments: {
    orderBy: [{ createdAt: "asc" }],
    include: {
      uploadedBy: { select: { id: true, name: true } },
    },
  },
};

const ACTIVITY_INCLUDE = {
  createdBy: {
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
    },
  },
  reports: {
    orderBy: [{ createdAt: "asc" }],
    include: REPORT_INCLUDE,
  },
};

export function serializeNocReportAttachment(attachment) {
  if (!attachment) return null;
  return {
    id: attachment.id,
    reportId: attachment.reportId,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    fileSize: attachment.fileSize,
    caption: attachment.caption || null,
    uploadedById: attachment.uploadedById || null,
    uploadedByName: attachment.uploadedBy?.name || null,
    createdAt: attachment.createdAt
      ? attachment.createdAt.toISOString()
      : null,
    fileUrl: `/api/noc-reports/${attachment.reportId}/attachments/${attachment.id}/file`,
  };
}

function normalizeNetworkEntries(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      type:
        typeof item.type === "string" && item.type.trim()
          ? item.type.trim()
          : "IP Address",
      value: typeof item.value === "string" ? item.value : String(item.value ?? ""),
      subnet: typeof item.subnet === "string" ? item.subnet : "",
      gateway: typeof item.gateway === "string" ? item.gateway : "",
      note: typeof item.note === "string" ? item.note : "",
    }))
    .filter((item) => item.value.trim());
}

function expandLegacyNetworkEntries(entries = []) {
  const result = [];
  const seen = new Set();
  const push = (type, value, note = "") => {
    const trimmedType = String(type || "").trim() || "IP Address";
    const trimmedValue = String(value || "").trim();
    if (!trimmedValue) return;
    const key = `${trimmedType.toLowerCase()}:${trimmedValue.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      type: trimmedType,
      value: trimmedValue,
      subnet: "",
      gateway: "",
      note: String(note || ""),
    });
  };

  for (const entry of entries) {
    push(entry.type, entry.value, entry.note);
    if (entry.subnet) push("Subnet", entry.subnet);
    if (entry.gateway) push("Gateway", entry.gateway);
  }
  return result;
}

function serializeReport(report) {
  return {
    id: report.id,
    activityId: report.activityId,
    activityTitle: report.activity?.title || null,
    activityDate: report.activity?.activityDate || null,
    workDescription: report.workDescription,
    ipAddresses: Array.isArray(report.ipAddresses) ? report.ipAddresses : [],
    networkEntries: expandLegacyNetworkEntries(
      normalizeNetworkEntries(report.networkEntries)
    ),
    devices: Array.isArray(report.devices) ? report.devices : [],
    revisionNote: report.revisionNote,
    attachments: Array.isArray(report.attachments)
      ? report.attachments.map(serializeNocReportAttachment).filter(Boolean)
      : [],
    createdById: report.createdById,
    createdByName: report.createdBy?.name || null,
    createdByRole: report.createdBy?.role?.name || null,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
    isRevised: report.updatedAt.getTime() > report.createdAt.getTime(),
  };
}

function serializeActivity(activity) {
  const reports = (activity.reports || []).map(serializeReport);
  return {
    id: activity.id,
    activityDate: activity.activityDate,
    title: activity.title,
    location: activity.location,
    description: activity.description,
    status: activity.status,
    createdById: activity.createdById,
    createdByName: activity.createdBy?.name || null,
    createdByRole: activity.createdBy?.role?.name || null,
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
    reports,
    reportCount: reports.length,
  };
}

function isOwner(user, record) {
  return record.createdById === user.id;
}

function canManageActivity(user, activity) {
  return user.roleName !== ROLES.NOC || isOwner(user, activity);
}

export async function listNocActivities({ user }) {
  // NOC hanya melihat kegiatan miliknya; Super Admin melihat seluruh kegiatan NOC.
  const where = user.roleName === ROLES.NOC ? { createdById: user.id } : {};
  const activities = await prisma.nocActivity.findMany({
    where,
    orderBy: [{ activityDate: "desc" }, { createdAt: "desc" }],
    include: ACTIVITY_INCLUDE,
  });
  return activities.map(serializeActivity);
}

export async function getNocActivityById({ user, activityId }) {
  const activity = await prisma.nocActivity.findUnique({
    where: { id: activityId },
    include: ACTIVITY_INCLUDE,
  });

  if (!activity) return null;

  // NOC hanya boleh membuka detail kegiatan miliknya sendiri.
  if (user.roleName === ROLES.NOC && !isOwner(user, activity)) {
    return null;
  }

  return serializeActivity(activity);
}

export async function listNocReports({ user }) {
  const where = user.roleName === ROLES.NOC ? { createdById: user.id } : {};
  const reports = await prisma.nocDailyReport.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    include: { ...REPORT_INCLUDE, activity: true },
  });
  return reports.map(serializeReport);
}

export async function createNocActivityWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const activity = await tx.nocActivity.create({
      data: {
        activityDate: data.activityDate,
        title: data.title,
        location: data.location || null,
        description: data.description || null,
        status: data.status || "BERLANGSUNG",
        createdById: actor.id,
      },
      include: ACTIVITY_INCLUDE,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NOC_ACTIVITY_CREATED",
      entity: "NocActivity",
      entityId: activity.id,
      newData: {
        activityDate: activity.activityDate,
        title: activity.title,
        location: activity.location,
        description: activity.description,
        status: activity.status,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return activity;
  });

  return serializeActivity(created);
}

export async function updateNocActivityWithAudit({
  actor,
  activityId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.nocActivity.findUnique({
      where: { id: activityId },
    });

    if (!existing) {
      throw new ServiceError(404, "Kegiatan NOC tidak ditemukan.");
    }

    if (!canManageActivity(actor, existing)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat mengubah kegiatan NOC milik sendiri."
      );
    }

    const activity = await tx.nocActivity.update({
      where: { id: activityId },
      data: {
        activityDate: data.activityDate,
        title: data.title,
        location: data.location || null,
        description: data.description || null,
        status: data.status || "BERLANGSUNG",
      },
      include: ACTIVITY_INCLUDE,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NOC_ACTIVITY_UPDATED",
      entity: "NocActivity",
      entityId: activity.id,
      oldData: {
        activityDate: existing.activityDate,
        title: existing.title,
        location: existing.location,
        description: existing.description,
        status: existing.status,
      },
      newData: {
        activityDate: activity.activityDate,
        title: activity.title,
        location: activity.location,
        description: activity.description,
        status: activity.status,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return activity;
  });

  return serializeActivity(updated);
}

export async function updateNocActivityStatusWithAudit({
  actor,
  activityId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.nocActivity.findUnique({
      where: { id: activityId },
    });

    if (!existing) {
      throw new ServiceError(404, "Kegiatan NOC tidak ditemukan.");
    }

    if (!canManageActivity(actor, existing)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat mengubah kegiatan NOC milik sendiri."
      );
    }

    const activity = await tx.nocActivity.update({
      where: { id: activityId },
      data: {
        status: data.status,
      },
      include: ACTIVITY_INCLUDE,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NOC_ACTIVITY_UPDATED",
      entity: "NocActivity",
      entityId: activity.id,
      oldData: {
        title: existing.title,
        status: existing.status,
      },
      newData: {
        title: existing.title,
        status: activity.status,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return activity;
  });

  return serializeActivity(updated);
}

export async function deleteNocActivityWithAudit({
  actor,
  activityId,
  meta,
}) {
  let storagePathsToRemove = [];

  await prisma.$transaction(async (tx) => {
    const existing = await tx.nocActivity.findUnique({
      where: { id: activityId },
      include: { reports: { include: { attachments: true } } },
    });

    if (!existing) {
      throw new ServiceError(404, "Kegiatan NOC tidak ditemukan.");
    }

    if (!canManageActivity(actor, existing)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat menghapus kegiatan NOC milik sendiri."
      );
    }

    storagePathsToRemove = existing.reports.flatMap((report) =>
      (report.attachments || []).map((attachment) => attachment.storagePath)
    );

    await tx.nocActivity.delete({ where: { id: activityId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NOC_ACTIVITY_DELETED",
      entity: "NocActivity",
      entityId: existing.id,
      oldData: {
        activityDate: existing.activityDate,
        title: existing.title,
        location: existing.location,
        description: existing.description,
        status: existing.status,
        reportCount: existing.reports.length,
        reports: existing.reports.map((report) => ({
          workDescription: report.workDescription,
          ipAddresses: report.ipAddresses,
          networkEntries: report.networkEntries,
          devices: report.devices,
          revisionNote: report.revisionNote,
          attachmentCount: (report.attachments || []).length,
        })),
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  await removeNocAttachmentFiles(storagePathsToRemove);

  return { id: activityId };
}

export async function createNocReportWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const activity = await tx.nocActivity.findUnique({
      where: { id: data.activityId },
    });

    if (!activity) {
      throw new ServiceError(404, "Kegiatan NOC tidak ditemukan.");
    }

    if (!canManageActivity(actor, activity)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat menambah pekerjaan pada kegiatan NOC milik sendiri."
      );
    }

    const report = await tx.nocDailyReport.create({
      data: {
        activityId: activity.id,
        workDescription: data.workDescription,
        ipAddresses: data.ipAddresses || [],
        networkEntries: data.networkEntries || [],
        devices: data.devices || [],
        revisionNote: data.revisionNote || null,
        createdById: actor.id,
      },
      include: { ...REPORT_INCLUDE, activity: true },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NOC_REPORT_CREATED",
      entity: "NocDailyReport",
      entityId: report.id,
      newData: {
        activityId: report.activityId,
        activityTitle: report.activity?.title || null,
        workDescription: report.workDescription,
        ipAddresses: report.ipAddresses,
        networkEntries: report.networkEntries,
        devices: report.devices,
        revisionNote: report.revisionNote,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return report;
  });

  return serializeReport(created);
}

export async function updateNocReportWithAudit({
  actor,
  reportId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.nocDailyReport.findUnique({
      where: { id: reportId },
      include: { activity: true },
    });

    if (!existing) {
      throw new ServiceError(404, "Catatan NOC tidak ditemukan.");
    }

    if (actor.roleName === ROLES.NOC && !isOwner(actor, existing)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat mengubah catatan NOC milik sendiri."
      );
    }

    const activity = await tx.nocActivity.findUnique({
      where: { id: data.activityId },
    });

    if (!activity) {
      throw new ServiceError(404, "Kegiatan NOC tidak ditemukan.");
    }

    if (!canManageActivity(actor, activity)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat memindahkan pekerjaan ke kegiatan NOC milik sendiri."
      );
    }

    const report = await tx.nocDailyReport.update({
      where: { id: reportId },
      data: {
        activityId: activity.id,
        workDescription: data.workDescription,
        ipAddresses: data.ipAddresses || [],
        networkEntries: data.networkEntries || [],
        devices: data.devices || [],
        revisionNote: data.revisionNote || null,
      },
      include: { ...REPORT_INCLUDE, activity: true },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NOC_REPORT_UPDATED",
      entity: "NocDailyReport",
      entityId: report.id,
      oldData: {
        activityId: existing.activityId,
        workDescription: existing.workDescription,
        ipAddresses: existing.ipAddresses,
        networkEntries: existing.networkEntries,
        devices: existing.devices,
        revisionNote: existing.revisionNote,
      },
      newData: {
        activityId: report.activityId,
        workDescription: report.workDescription,
        ipAddresses: report.ipAddresses,
        networkEntries: report.networkEntries,
        devices: report.devices,
        revisionNote: report.revisionNote,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return report;
  });

  return serializeReport(updated);
}

export async function deleteNocReportWithAudit({ actor, reportId, meta }) {
  let storagePathsToRemove = [];

  await prisma.$transaction(async (tx) => {
    const existing = await tx.nocDailyReport.findUnique({
      where: { id: reportId },
      include: { activity: true, attachments: true },
    });

    if (!existing) {
      throw new ServiceError(404, "Catatan NOC tidak ditemukan.");
    }

    if (actor.roleName === ROLES.NOC && !isOwner(actor, existing)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat menghapus catatan NOC milik sendiri."
      );
    }

    storagePathsToRemove = (existing.attachments || []).map(
      (attachment) => attachment.storagePath
    );

    await tx.nocDailyReport.delete({ where: { id: reportId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NOC_REPORT_DELETED",
      entity: "NocDailyReport",
      entityId: existing.id,
      oldData: {
        activityId: existing.activityId,
        workDescription: existing.workDescription,
        ipAddresses: existing.ipAddresses,
        networkEntries: existing.networkEntries,
        devices: existing.devices,
        revisionNote: existing.revisionNote,
        attachmentCount: (existing.attachments || []).length,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  await removeNocAttachmentFiles(storagePathsToRemove);

  return { id: reportId };
}

export async function saveNocReportAttachment({
  actor,
  reportId,
  file,
  caption,
  meta,
}) {
  const mimeType = String(file?.mimeType || "").toLowerCase();
  const extension = NOC_ATTACHMENT_MIME_EXTENSIONS[mimeType];
  if (!extension) {
    throw new ServiceError(
      400,
      "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP."
    );
  }

  const buffer = file?.buffer;
  if (!buffer || buffer.length === 0) {
    throw new ServiceError(400, "File gambar tidak boleh kosong.");
  }
  if (buffer.length > MAX_NOC_ATTACHMENT_SIZE) {
    throw new ServiceError(400, "Ukuran gambar maksimal 10 MB.");
  }

  const normalizedCaption = String(caption ?? "").trim();
  if (normalizedCaption.length > 300) {
    throw new ServiceError(400, "Keterangan gambar maksimal 300 karakter.");
  }

  const report = await prisma.nocDailyReport.findUnique({
    where: { id: reportId },
    include: {
      activity: true,
      _count: { select: { attachments: true } },
    },
  });

  if (!report) {
    throw new ServiceError(404, "Catatan NOC tidak ditemukan.");
  }
  if (
    actor.roleName === ROLES.NOC &&
    (!isOwner(actor, report) || !canManageActivity(actor, report.activity))
  ) {
    throw new ServiceError(
      403,
      "Anda hanya dapat menambah gambar pada pekerjaan NOC milik sendiri."
    );
  }
  if ((report._count?.attachments || 0) >= MAX_NOC_ATTACHMENTS_PER_REPORT) {
    throw new ServiceError(
      400,
      `Maksimal ${MAX_NOC_ATTACHMENTS_PER_REPORT} gambar per pekerjaan.`
    );
  }

  const attachmentId = randomUUID();
  const storagePath = path.join(
    "noc-attachments",
    reportId,
    `${attachmentId}${extension}`
  );
  const absolutePath = resolveAttachmentStoragePath(storagePath);
  const originalName = String(file.name || `gambar${extension}`).slice(0, 200);

  let created = null;
  try {
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, buffer);

    created = await prisma.$transaction(async (tx) => {
      const attachment = await tx.nocReportAttachment.create({
        data: {
          id: attachmentId,
          reportId,
          fileName: originalName,
          mimeType,
          fileSize: buffer.length,
          storagePath,
          caption: normalizedCaption || null,
          uploadedById: actor.id,
        },
        include: { uploadedBy: { select: { id: true, name: true } } },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "NOC_REPORT_ATTACHMENT_ADDED",
        entity: "NocReportAttachment",
        entityId: attachment.id,
        newData: {
          reportId,
          activityId: report.activityId,
          fileName: originalName,
          mimeType,
          fileSize: buffer.length,
          caption: normalizedCaption || null,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      return attachment;
    });
  } catch (error) {
    await unlink(absolutePath).catch(() => {});
    throw error;
  }

  return serializeNocReportAttachment(created);
}

export async function getNocReportAttachmentFile({
  user,
  reportId,
  attachmentId,
}) {
  const attachment = await prisma.nocReportAttachment.findUnique({
    where: { id: attachmentId },
    include: {
      report: {
        select: { id: true, createdById: true },
      },
    },
  });

  if (!attachment || attachment.reportId !== reportId) {
    throw new ServiceError(404, "Gambar tidak ditemukan.");
  }

  if (
    user.roleName === ROLES.NOC &&
    attachment.report?.createdById !== user.id
  ) {
    throw new ServiceError(403, "Anda tidak memiliki akses ke gambar ini.");
  }

  const absolutePath = resolveAttachmentStoragePath(attachment.storagePath);
  let buffer;
  try {
    buffer = await readFile(absolutePath);
  } catch {
    throw new ServiceError(404, "File gambar tidak ditemukan di server.");
  }

  return {
    buffer,
    mimeType: attachment.mimeType,
    fileName: attachment.fileName,
    attachment: serializeNocReportAttachment(attachment),
  };
}

export async function deleteNocReportAttachment({
  actor,
  reportId,
  attachmentId,
  meta,
}) {
  const existing = await prisma.nocReportAttachment.findUnique({
    where: { id: attachmentId },
    include: { report: { select: { id: true, createdById: true } } },
  });

  if (!existing || existing.reportId !== reportId) {
    throw new ServiceError(404, "Gambar tidak ditemukan.");
  }

  const canDelete =
    actor.roleName !== ROLES.NOC || existing.report?.createdById === actor.id;
  if (!canDelete) {
    throw new ServiceError(
      403,
      "Anda hanya dapat menghapus gambar pada pekerjaan NOC milik sendiri."
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.nocReportAttachment.delete({ where: { id: attachmentId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NOC_REPORT_ATTACHMENT_DELETED",
      entity: "NocReportAttachment",
      entityId: attachmentId,
      oldData: {
        reportId,
        fileName: existing.fileName,
        mimeType: existing.mimeType,
        fileSize: existing.fileSize,
        caption: existing.caption,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  await removeNocAttachmentFiles([existing.storagePath]);

  return { id: attachmentId };
}
