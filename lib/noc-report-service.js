import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";

const REPORT_INCLUDE = {
  createdBy: {
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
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

function serializeReport(report) {
  return {
    id: report.id,
    activityId: report.activityId,
    activityTitle: report.activity?.title || null,
    activityDate: report.activity?.activityDate || null,
    workDescription: report.workDescription,
    ipAddresses: Array.isArray(report.ipAddresses) ? report.ipAddresses : [],
    devices: Array.isArray(report.devices) ? report.devices : [],
    revisionNote: report.revisionNote,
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
  await prisma.$transaction(async (tx) => {
    const existing = await tx.nocActivity.findUnique({
      where: { id: activityId },
      include: { reports: true },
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
          devices: report.devices,
          revisionNote: report.revisionNote,
        })),
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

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
        devices: existing.devices,
        revisionNote: existing.revisionNote,
      },
      newData: {
        activityId: report.activityId,
        workDescription: report.workDescription,
        ipAddresses: report.ipAddresses,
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
  await prisma.$transaction(async (tx) => {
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
        "Anda hanya dapat menghapus catatan NOC milik sendiri."
      );
    }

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
        devices: existing.devices,
        revisionNote: existing.revisionNote,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: reportId };
}
