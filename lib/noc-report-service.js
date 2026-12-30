import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import {
  detectImageMimeType,
  normalizeImageMimeType,
} from "@/lib/image-upload";
import {
  dispatchQueuedPushes,
  getActiveUserIdsByRoles,
  notifyUsers,
  truncateNotificationText,
} from "@/lib/notification-service";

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
  const relative = path.relative(STORAGE_ROOT, absolute);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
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
    isRevised:
      Boolean(report.revisionNote && String(report.revisionNote).trim()) ||
      report.updatedAt.getTime() - report.createdAt.getTime() > 1000,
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

function isSuperAdminUser(user) {
  return user?.roleName === ROLES.SUPER_ADMIN;
}

function canManageActivity(user, activity) {
  return isSuperAdminUser(user) || isOwner(user, activity);
}

function canManageReport(user, report) {
  if (isSuperAdminUser(user)) return true;
  return Boolean(report?.activity && isOwner(user, report.activity));
}

async function lockActivities(tx, activityIds) {
  const ids = [...new Set(activityIds.filter(Boolean))];
  for (const id of ids) {
    await tx.$queryRaw`
      SELECT "id" FROM "NocActivity" WHERE "id" = ${id}::uuid FOR UPDATE
    `;
  }
}

function assertActivityHasReportToComplete(reportCount) {
  if ((reportCount || 0) > 0) return;
  throw new ServiceError(
    400,
    "Status Selesai belum dapat dipilih karena belum ada pekerjaan yang diisi. Tambahkan minimal 1 pekerjaan terlebih dahulu."
  );
}

export async function listNocActivities({ user }) {
  // Hanya SUPER ADMIN yang melihat semua kegiatan; role lain melihat miliknya.
  const where = isSuperAdminUser(user) ? {} : { createdById: user.id };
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

  // Role non-SUPER ADMIN hanya boleh membuka detail kegiatan miliknya sendiri.
  if (!isSuperAdminUser(user) && !isOwner(user, activity)) {
    return null;
  }

  return serializeActivity(activity);
}

function ipv4ToNumber(value) {
  const parts = String(value || "").trim().split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((part) =>
    /^\d{1,3}$/.test(part) ? Number(part) : NaN
  );
  if (nums.some((num) => !Number.isInteger(num) || num < 0 || num > 255)) {
    return null;
  }
  return ((nums[0] << 24) >>> 0) + (nums[1] << 16) + (nums[2] << 8) + nums[3];
}

function entryMatchesTerm(entry, term) {
  const haystack = [
    entry.type,
    entry.value,
    entry.subnet,
    entry.gateway,
    entry.note,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (haystack.includes(term)) return true;

  // Cocokkan pencarian satu IP dengan rentang IPv4, misalnya
  // "202.154.12.66-202.154.12.70".
  const termNumber = ipv4ToNumber(term);
  if (termNumber === null) return false;

  const valuesToCheck = [entry.value, entry.gateway, entry.note];
  for (const raw of valuesToCheck) {
    const text = String(raw || "").trim();
    const rangeMatch = text.match(
      /(\d{1,3}(?:\.\d{1,3}){3})\s*-\s*(\d{1,3}(?:\.\d{1,3}){3})/
    );
    if (!rangeMatch) continue;
    const start = ipv4ToNumber(rangeMatch[1]);
    const end = ipv4ToNumber(rangeMatch[2]);
    if (
      start !== null &&
      end !== null &&
      termNumber >= Math.min(start, end) &&
      termNumber <= Math.max(start, end)
    ) {
      return true;
    }
  }

  return false;
}

function getNetworkExampleLabel(type) {
  const normalized = String(type || "").trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "ip" || normalized.startsWith("ip")) return "IP";
  if (normalized.includes("vlan")) return "VLAN";
  if (normalized === "subnet") return "Subnet";
  if (normalized === "gateway") return "Gateway";
  return null;
}

function formatNetworkExampleValue(label, value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  if (label === "VLAN") {
    return trimmed.replace(/^vlan[\s:.-]*/i, "").trim() || trimmed;
  }
  return trimmed;
}

export async function listNocNetworkExamples({ user } = {}) {
  const reportWhere =
    user && !isSuperAdminUser(user)
      ? { activity: { createdById: user.id } }
      : {};
  const reports = await prisma.nocDailyReport.findMany({
    where: reportWhere,
    orderBy: [{ createdAt: "desc" }],
    select: { networkEntries: true, ipAddresses: true },
  });

  const seen = new Set();
  const examples = [];

  for (const report of reports) {
    const expanded = expandLegacyNetworkEntries(
      normalizeNetworkEntries(report.networkEntries)
    );
    const entries =
      expanded.length > 0
        ? expanded
        : (Array.isArray(report.ipAddresses) ? report.ipAddresses : []).map(
            (ip) => ({
              type: "IP Address",
              value: ip,
              subnet: "",
              gateway: "",
              note: "",
            })
          );

    for (const entry of entries) {
      const label = getNetworkExampleLabel(entry.type);
      if (!label) continue;
      const value = formatNetworkExampleValue(label, entry.value);
      if (!value) continue;
      const key = `${label}:${value.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      examples.push({ key, label, value });
      if (examples.length >= 4) return examples;
    }
  }

  return examples;
}

export async function searchNocNetworkUsage({ query, user } = {}) {
  const rawQuery = String(query || "").trim().slice(0, 120);
  if (rawQuery.length < 2) {
    return { query: rawQuery, total: 0, results: [] };
  }

  const terms = [
    ...new Set(
      rawQuery
        .toLowerCase()
        .split(/[\s,;]+/)
        .map((term) => term.trim())
        .filter(Boolean)
    ),
  ];

  const reportWhere =
    user && !isSuperAdminUser(user)
      ? { activity: { createdById: user.id } }
      : {};
  const reports = await prisma.nocDailyReport.findMany({
    where: reportWhere,
    orderBy: [{ createdAt: "desc" }],
    include: {
      activity: {
        select: {
          id: true,
          activityDate: true,
          title: true,
          status: true,
        },
      },
      createdBy: { select: { name: true } },
    },
  });

  const results = [];
  for (const report of reports) {
    const expanded = expandLegacyNetworkEntries(
      normalizeNetworkEntries(report.networkEntries)
    );
    const entries =
      expanded.length > 0
        ? expanded
        : (Array.isArray(report.ipAddresses) ? report.ipAddresses : []).map(
            (ip) => ({
              type: "IP Address",
              value: ip,
              subnet: "",
              gateway: "",
              note: "",
            })
          );

    entries.forEach((entry, index) => {
      if (!terms.every((term) => entryMatchesTerm(entry, term))) return;

      results.push({
        id: `${report.id}:${index}`,
        reportId: report.id,
        activityId: report.activityId,
        activityTitle: report.activity?.title || "-",
        activityDate: report.activity?.activityDate || null,
        activityStatus: report.activity?.status || null,
        workDescription: report.workDescription,
        createdByName: report.createdBy?.name || null,
        type: entry.type,
        value: entry.value,
        subnet: entry.subnet || null,
        gateway: entry.gateway || null,
        note: entry.note || null,
        matchedTerms: terms,
        createdAt: report.createdAt.toISOString(),
      });
    });
  }

  return {
    query: rawQuery,
    total: results.length,
    results: results.slice(0, 200),
  };
}

export async function listNocReports({ user }) {
  const where = isSuperAdminUser(user)
    ? {}
    : { activity: { createdById: user.id } };
  const reports = await prisma.nocDailyReport.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    include: { ...REPORT_INCLUDE, activity: true },
  });
  return reports.map(serializeReport);
}

export async function createNocActivityWithAudit({ actor, data, meta }) {
  if (data.status === "SELESAI") {
    assertActivityHasReportToComplete(0);
  }

  const pendingPushes = [];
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

    const superAdminIds = (await getActiveUserIdsByRoles(tx, [ROLES.SUPER_ADMIN, ROLES.DIREKTUR_OPERASIONAL])).filter(
      (id) => id !== actor.id
    );
    if (superAdminIds.length > 0) {
      const locationText = activity.location ? ` di ${activity.location}` : "";
      const summary = truncateNotificationText(activity.description, 120);
      await notifyUsers(tx, superAdminIds, {
        title: "Kegiatan NOC Dimulai",
        message: `${actor.name || "NOC"} memulai kegiatan "${activity.title}"${locationText}.${summary ? ` Ringkasan: ${summary}` : ""}`,
        url: `/dashboard/noc-form/${activity.id}`,
        tag: `noc-activity-start-${activity.id}`,
        sendPush: true,
        deduplicateByMessage: true,
        pushQueue: pendingPushes,
      });
    }

    return activity;
  });

  dispatchQueuedPushes(pendingPushes);
  return serializeActivity(created);
}

export async function updateNocActivityWithAudit({
  actor,
  activityId,
  data,
  meta,
}) {
  const pendingPushes = [];
  const updated = await prisma.$transaction(async (tx) => {
    await lockActivities(tx, [activityId]);
    const existing = await tx.nocActivity.findUnique({
      where: { id: activityId },
      include: { _count: { select: { reports: true } } },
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

    if (data.status === "SELESAI") {
      assertActivityHasReportToComplete(existing._count?.reports || 0);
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

    if (existing.status !== "SELESAI" && activity.status === "SELESAI") {
      const superAdminIds = (
        await getActiveUserIdsByRoles(tx, [ROLES.SUPER_ADMIN, ROLES.DIREKTUR_OPERASIONAL])
      ).filter((id) => id !== actor.id);
      if (superAdminIds.length > 0) {
        const locationText = activity.location
          ? ` di ${activity.location}`
          : "";
        const summary = truncateNotificationText(activity.description, 120);
        await notifyUsers(tx, superAdminIds, {
          title: "Kegiatan NOC Selesai",
          message: `${actor.name || "NOC"} menyelesaikan kegiatan "${activity.title}"${locationText}.${summary ? ` Ringkasan: ${summary}` : ""}`,
          url: `/dashboard/noc-form/${activity.id}`,
          tag: `noc-activity-done-${activity.id}`,
          sendPush: true,
          deduplicateByMessage: true,
          pushQueue: pendingPushes,
        });
      }
    }

    return activity;
  });

  dispatchQueuedPushes(pendingPushes);
  return serializeActivity(updated);
}

export async function updateNocActivityStatusWithAudit({
  actor,
  activityId,
  data,
  meta,
}) {
  const pendingPushes = [];
  const updated = await prisma.$transaction(async (tx) => {
    await lockActivities(tx, [activityId]);
    const existing = await tx.nocActivity.findUnique({
      where: { id: activityId },
      include: { _count: { select: { reports: true } } },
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

    if (data.status === "SELESAI") {
      assertActivityHasReportToComplete(existing._count?.reports || 0);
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

    if (existing.status !== "SELESAI" && activity.status === "SELESAI") {
      const superAdminIds = (
        await getActiveUserIdsByRoles(tx, [ROLES.SUPER_ADMIN, ROLES.DIREKTUR_OPERASIONAL])
      ).filter((id) => id !== actor.id);
      if (superAdminIds.length > 0) {
        const locationText = activity.location
          ? ` di ${activity.location}`
          : "";
        const summary = truncateNotificationText(activity.description, 120);
        await notifyUsers(tx, superAdminIds, {
          title: "Kegiatan NOC Selesai",
          message: `${actor.name || "NOC"} menyelesaikan kegiatan "${activity.title}"${locationText}.${summary ? ` Ringkasan: ${summary}` : ""}`,
          url: `/dashboard/noc-form/${activity.id}`,
          tag: `noc-activity-done-${activity.id}`,
          sendPush: true,
          deduplicateByMessage: true,
          pushQueue: pendingPushes,
        });
      }
    }

    return activity;
  });

  dispatchQueuedPushes(pendingPushes);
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
  const pendingPushes = [];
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

    const superAdminIds = (
      await getActiveUserIdsByRoles(tx, [ROLES.SUPER_ADMIN, ROLES.DIREKTUR_OPERASIONAL])
    ).filter((id) => id !== actor.id);
    if (superAdminIds.length > 0) {
      const locationText = activity.location ? ` di ${activity.location}` : "";
      const summary = truncateNotificationText(report.workDescription, 140);
      await notifyUsers(tx, superAdminIds, {
        title: "Pekerjaan NOC Ditambahkan",
        message: `${actor.name || "NOC"} menambahkan pekerjaan pada "${activity.title}"${locationText}. Ringkasan: ${summary}`,
        url: `/dashboard/noc-form/${activity.id}`,
        tag: `noc-report-${report.id}`,
        sendPush: true,
        deduplicateByMessage: true,
        pushQueue: pendingPushes,
      });
    }

    return report;
  });

  dispatchQueuedPushes(pendingPushes);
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

    if (!canManageReport(actor, existing)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat mengubah catatan NOC milik sendiri."
      );
    }

    await lockActivities(tx, [existing.activityId, data.activityId]);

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

    if (
      existing.activityId !== activity.id &&
      existing.activity?.status === "SELESAI"
    ) {
      const sourceCount = await tx.nocDailyReport.count({
        where: { activityId: existing.activityId },
      });
      if (sourceCount <= 1) {
        throw new ServiceError(
          409,
          "Kegiatan berstatus Selesai harus memiliki minimal 1 pekerjaan. Ubah status kegiatan menjadi Berlangsung terlebih dahulu."
        );
      }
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

    if (!canManageReport(actor, existing)) {
      throw new ServiceError(
        403,
        "Anda hanya dapat menghapus catatan NOC milik sendiri."
      );
    }

    await lockActivities(tx, [existing.activityId]);

    if (existing.activity?.status === "SELESAI") {
      const reportCount = await tx.nocDailyReport.count({
        where: { activityId: existing.activityId },
      });
      if (reportCount <= 1) {
        throw new ServiceError(
          409,
          "Kegiatan berstatus Selesai harus memiliki minimal 1 pekerjaan. Ubah status kegiatan menjadi Berlangsung terlebih dahulu."
        );
      }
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
  const mimeType = normalizeImageMimeType(file?.mimeType);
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
  const detectedMimeType = detectImageMimeType(buffer);
  if (!detectedMimeType || detectedMimeType !== mimeType) {
    throw new ServiceError(
      400,
      "File yang diunggah bukan gambar yang valid. Gunakan JPG, PNG, atau WebP."
    );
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
  if (!canManageReport(actor, report)) {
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
        select: {
          id: true,
          createdById: true,
          activity: { select: { createdById: true } },
        },
      },
    },
  });

  if (!attachment || attachment.reportId !== reportId) {
    throw new ServiceError(404, "Gambar tidak ditemukan.");
  }

  if (!canManageReport(user, attachment.report)) {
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
    include: {
      report: {
        select: {
          id: true,
          createdById: true,
          activity: { select: { createdById: true } },
        },
      },
    },
  });

  if (!existing || existing.reportId !== reportId) {
    throw new ServiceError(404, "Gambar tidak ditemukan.");
  }

  if (!canManageReport(actor, existing.report)) {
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
