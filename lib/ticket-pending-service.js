import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import {
  TICKET_CANCELLED_MESSAGE,
  TICKET_CLOSED_MESSAGE,
  TICKET_PENDING_STATUS,
  isTicketClosed,
} from "@/lib/ticket-constants";
import { formatDateTime } from "@/lib/ticket-message-fields";
import { notifyTicketAction } from "@/lib/ticket-telegram-notifier";
import { sendPushNotificationToUsers } from "@/lib/web-push-service";
import { validatePendingInput } from "@/lib/ticket-pending";
import { getTicketDetail } from "@/lib/ticket-service";

const PENDING_ACTION = "Tiket Dipending";
const RESUME_ACTION = "Tiket Dilanjutkan";

function formatPendingUntilLabel(date) {
  const label = formatDateTime(date);
  return label ? `${label} WIB` : "";
}

function formatDurationSeconds(totalSeconds) {
  const value = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (value < 60) return `${value} detik`;
  const minutes = Math.floor(value / 60);
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours < 24) {
    return remainingMinutes > 0
      ? `${hours} jam ${remainingMinutes} menit`
      : `${hours} jam`;
  }
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours > 0
    ? `${days} hari ${remainingHours} jam`
    : `${days} hari`;
}

function isSuperAdmin(actor) {
  return actor?.roleName === ROLES.SUPER_ADMIN;
}

/** Role yang boleh men-pending/melanjutkan tanpa harus menjadi PIC tiket. */
function canManageAnyTicketPending(actor) {
  return (
    isSuperAdmin(actor) ||
    actor?.roleName === ROLES.HELPDESK
  );
}

/** Role petugas yang boleh men-pending/melanjutkan bila ditugaskan di tiket. */
function isAssignablePendingRole(actor) {
  return (
    actor?.roleName === ROLES.TEKNISI ||
    actor?.roleName === ROLES.NOC
  );
}

async function createHelpdeskNotifications(
  tx,
  { ticketId, title, message, excludeUserId = null }
) {
  const helpdeskUsers = await tx.user.findMany({
    where: {
      isActive: true,
      role: { name: ROLES.HELPDESK },
    },
    select: { id: true },
  });
  const userIds = [
    ...new Set(
      helpdeskUsers
        .map((user) => user.id)
        .filter((id) => id !== excludeUserId)
    ),
  ];
  for (const userId of userIds) {
    await tx.notification.create({
      data: { userId, ticketId, title, message },
    });
  }
  return userIds;
}

export async function setTicketPending({
  actor,
  ticketId,
  reason,
  pendingUntil,
  meta,
}) {
  const now = new Date();
  const validation = validatePendingInput({
    reason,
    pendingUntil,
    now,
  });
  if (!validation.valid) {
    throw new ServiceError(400, validation.message);
  }
  const { reason: cleanReason, pendingUntil: untilDate } = validation.value;

  let notificationTicketIds = [];
  let resultStatus = null;
  let activityDescription = "";

  await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw`
      SELECT "id"
      FROM "Ticket"
      WHERE "id" = ${ticketId}::uuid
      FOR UPDATE
    `;
    if (!lockedRows[0]) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        status: true,
        customerName: true,
        assignments: {
          select: {
            id: true,
            technicianId: true,
            status: true,
          },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status === TICKET_PENDING_STATUS) {
      throw new ServiceError(409, "Tiket sudah berstatus PENDING.");
    }
    if (ticket.status === "DIBATALKAN") {
      throw new ServiceError(409, TICKET_CANCELLED_MESSAGE);
    }
    if (isTicketClosed(ticket)) {
      throw new ServiceError(409, TICKET_CLOSED_MESSAGE);
    }
    if (ticket.status !== "PROSES" && ticket.status !== "DITOLAK") {
      throw new ServiceError(
        409,
        "Tiket hanya dapat di-pending saat berstatus PROSES atau DITOLAK."
      );
    }

    const activeAssignments = ticket.assignments.filter(
      (assignment) => assignment.status === "DIAMBIL"
    );

    if (!canManageAnyTicketPending(actor)) {
      if (!isAssignablePendingRole(actor)) {
        throw new ServiceError(
          403,
          "Hanya Helpdesk, teknisi/NOC yang ditugaskan pada tiket ini, atau SUPER ADMIN yang dapat men-pending tiket."
        );
      }
      const isAssigned = activeAssignments.some(
        (assignment) => assignment.technicianId === actor.id
      );
      if (!isAssigned) {
        throw new ServiceError(
          403,
          "Hanya teknisi/NOC yang ditugaskan pada tiket ini atau Helpdesk/SUPER ADMIN yang dapat men-pending tiket."
        );
      }
    }

    if (activeAssignments.length === 0) {
      throw new ServiceError(
        409,
        "Tidak ada penugasan aktif yang dapat di-pending pada tiket ini."
      );
    }

    const pendingUntilLabel = untilDate
      ? formatPendingUntilLabel(untilDate)
      : "";

    const claimed = await tx.ticket.updateMany({
      where: {
        id: ticketId,
        status: { in: ["PROSES", "DITOLAK"] },
      },
      data: {
        status: TICKET_PENDING_STATUS,
        pendingAt: now,
        pendingUntil: untilDate,
        pendingReason: cleanReason,
        pendingById: actor.id,
        pendingByName: actor.name || "Teknisi",
        pendingFromStatus: ticket.status,
      },
    });
    if (claimed.count === 0) {
      throw new ServiceError(
        409,
        "Status tiket sudah berubah. Muat ulang halaman lalu coba lagi."
      );
    }

    await tx.ticketAssignment.updateMany({
      where: {
        ticketId,
        status: "DIAMBIL",
      },
      data: {
        status: "PENDING",
        pendingAt: now,
      },
    });

    activityDescription = `Tiket di-pending oleh ${actor.name || "Teknisi"}. Alasan: ${cleanReason}${
      pendingUntilLabel ? `. Rencana lanjut: ${pendingUntilLabel}` : ""
    }`;

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: TICKET_PENDING_STATUS,
        action: "TIKET_DIPENDING",
        description: activityDescription,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_PENDING",
      entity: "Ticket",
      entityId: ticketId,
      oldData: { status: ticket.status },
      newData: {
        status: TICKET_PENDING_STATUS,
        ticketNumber: ticket.ticketNumber,
        pendingReason: cleanReason,
        pendingUntil: untilDate ? untilDate.toISOString() : null,
        pendingFromStatus: ticket.status,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    notificationTicketIds = await createHelpdeskNotifications(tx, {
      ticketId,
      title: "Tiket Dipending",
      message: `${ticket.ticketNumber} · ${ticket.customerName} di-pending oleh ${actor.name || "Pengguna"}. Alasan: ${cleanReason}${
        pendingUntilLabel ? `. Rencana lanjut: ${pendingUntilLabel}` : ""
      }`,
      excludeUserId: actor.id,
    });
    resultStatus = TICKET_PENDING_STATUS;
  });

  if (notificationTicketIds.length > 0) {
    sendPushNotificationToUsers({
      userIds: notificationTicketIds,
      title: "Tiket Dipending",
      body: activityDescription,
      url: `/dashboard/tickets/${ticketId}`,
      tag: `ticket-${ticketId}-pending`,
    }).catch(() => {});
  }

  const detail = await getTicketDetail({ user: actor, ticketId });
  const pendingDetails = [`Alasan Pending: ${cleanReason}`];
  if (untilDate) {
    pendingDetails.push(
      `Rencana Lanjut: ${formatPendingUntilLabel(untilDate)}`
    );
  }
  await notifyTicketAction({
    action: PENDING_ACTION,
    ticket: detail,
    actor,
    details: pendingDetails,
    occurredAt: now,
  });

  return { ...detail, status: resultStatus };
}

export async function resumeTicket({ actor, ticketId, meta }) {
  const now = new Date();
  let notificationTicketIds = [];
  let nextStatus = "PROSES";
  let pausedDurationSeconds = 0;
  let ticketMeta = null;

  await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw`
      SELECT "id"
      FROM "Ticket"
      WHERE "id" = ${ticketId}::uuid
      FOR UPDATE
    `;
    if (!lockedRows[0]) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        status: true,
        customerName: true,
        pendingFromStatus: true,
        assignments: {
          select: {
            id: true,
            technicianId: true,
            status: true,
            pendingAt: true,
            pendingTotalSeconds: true,
          },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status !== TICKET_PENDING_STATUS) {
      throw new ServiceError(409, "Tiket tidak sedang berstatus PENDING.");
    }

    const pausedAssignments = ticket.assignments.filter(
      (assignment) => assignment.status === "PENDING"
    );

    if (!canManageAnyTicketPending(actor)) {
      if (!isAssignablePendingRole(actor)) {
        throw new ServiceError(
          403,
          "Hanya Helpdesk, teknisi/NOC yang terkait tiket ini, atau SUPER ADMIN yang dapat melanjutkan tiket."
        );
      }
      const isAssigned = pausedAssignments.some(
        (assignment) => assignment.technicianId === actor.id
      );
      if (!isAssigned) {
        throw new ServiceError(
          403,
          "Hanya teknisi/NOC yang terkait tiket ini atau Helpdesk/SUPER ADMIN yang dapat melanjutkan tiket."
        );
      }
    }

    if (pausedAssignments.length === 0) {
      throw new ServiceError(
        409,
        "Tidak ada penugasan pending yang dapat dilanjutkan pada tiket ini."
      );
    }

    nextStatus =
      ticket.pendingFromStatus === "DITOLAK" ? "DITOLAK" : "PROSES";

    for (const assignment of pausedAssignments) {
      const startedAt = assignment.pendingAt || now;
      const deltaSeconds = Math.max(
        0,
        Math.floor((now.getTime() - startedAt.getTime()) / 1000)
      );
      pausedDurationSeconds = Math.max(pausedDurationSeconds, deltaSeconds);
      await tx.ticketAssignment.update({
        where: { id: assignment.id },
        data: {
          status: "DIAMBIL",
          pendingAt: null,
          pendingTotalSeconds: {
            increment: deltaSeconds,
          },
        },
      });
    }

    const updated = await tx.ticket.updateMany({
      where: { id: ticketId, status: TICKET_PENDING_STATUS },
      data: {
        status: nextStatus,
        pendingAt: null,
        pendingUntil: null,
        pendingReason: null,
        pendingById: null,
        pendingByName: null,
        pendingFromStatus: null,
      },
    });
    if (updated.count === 0) {
      throw new ServiceError(
        409,
        "Status tiket sudah berubah. Muat ulang halaman lalu coba lagi."
      );
    }

    const durationLabel = formatDurationSeconds(pausedDurationSeconds);
    const description = `Tiket pending dilanjutkan oleh ${actor.name || "Teknisi"}. Durasi pending: ${durationLabel}.`;

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: TICKET_PENDING_STATUS,
        toStatus: nextStatus,
        action: "TIKET_DILANJUTKAN",
        description,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_RESUMED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: { status: TICKET_PENDING_STATUS },
      newData: {
        status: nextStatus,
        ticketNumber: ticket.ticketNumber,
        pendingDurationSeconds: pausedDurationSeconds,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    notificationTicketIds = await createHelpdeskNotifications(tx, {
      ticketId,
      title: "Tiket Dilanjutkan",
      message: `${ticket.ticketNumber} · ${ticket.customerName} dilanjutkan oleh ${actor.name || "Pengguna"} setelah pending ${durationLabel}.`,
      excludeUserId: actor.id,
    });
    ticketMeta = { description, durationLabel };
  });

  if (notificationTicketIds.length > 0) {
    sendPushNotificationToUsers({
      userIds: notificationTicketIds,
      title: "Tiket Dilanjutkan",
      body: ticketMeta?.description || "Tiket pending dilanjutkan.",
      url: `/dashboard/tickets/${ticketId}`,
      tag: `ticket-${ticketId}-resumed`,
    }).catch(() => {});
  }

  const detail = await getTicketDetail({ user: actor, ticketId });
  await notifyTicketAction({
    action: RESUME_ACTION,
    ticket: detail,
    actor,
    details: [`Durasi Pending: ${ticketMeta?.durationLabel || "0 detik"}`],
    occurredAt: now,
  });

  return { ...detail, status: nextStatus };
}
