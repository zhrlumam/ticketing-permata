import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/rbac-constants";
import {
  TECHNICIAN_ACTIVITY_ACTIONS,
  TICKET_ACTIVITY_LABELS,
  TICKET_TYPE_LABELS,
} from "@/lib/ticket-constants";
import { getJakartaDayStart } from "@/lib/ticket-period";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";

function formatActivityTime(date, now = new Date()) {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - date.getTime()) / 60000)
  );

  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} jam lalu`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / (24 * 60))} hari lalu`;

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export async function getTechnicianDashboardData(user) {
  await carryOverUnfinishedTickets();

  const now = new Date();
  const todayStart = getJakartaDayStart(now);

  // Tiket yang sudah diajukan verifikasi (MENUNGGU_VERIFIKASI) tetap
  // dianggap aktif bagi teknisi hingga Helpdesk memverifikasi/ditolak.
  const myActiveWhere = {
    status: { in: ["PROSES", "MENUNGGU_VERIFIKASI", "DITOLAK"] },
    assignments: {
      some: {
        technicianId: user.id,
        status: "DIAMBIL",
      },
    },
  };

  const myPendingWhere = {
    status: "PENDING",
    assignments: {
      some: {
        technicianId: user.id,
        status: "PENDING",
      },
    },
  };

  const [
    myTickets,
    myPendingTickets,
    activeCount,
    pendingCount,
    doneTodayCount,
    activities,
  ] = await Promise.all([
    prisma.ticket.findMany({
      where: myActiveWhere,
      orderBy: { updatedAt: "asc" },
      take: 6,
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerName: true,
        updatedAt: true,
        assignments: {
          where: {
            technicianId: user.id,
            status: "DIAMBIL",
          },
          select: { acceptedAt: true },
          take: 1,
        },
        _count: {
          select: { materialUsages: true },
        },
      },
    }),
    prisma.ticket.findMany({
      where: myPendingWhere,
      orderBy: { updatedAt: "asc" },
      take: 6,
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerName: true,
        updatedAt: true,
        pendingAt: true,
        pendingUntil: true,
        pendingReason: true,
        assignments: {
          where: {
            technicianId: user.id,
            status: "PENDING",
          },
          select: { pendingAt: true },
          take: 1,
        },
      },
    }),
    prisma.ticket.count({ where: myActiveWhere }),
    prisma.ticket.count({ where: myPendingWhere }),
    prisma.ticketAssignment.count({
      where: {
        technicianId: user.id,
        status: "SELESAI",
        completedAt: { gte: todayStart },
      },
    }),
    prisma.ticketActivity.findMany({
      where: {
        action: { in: TECHNICIAN_ACTIVITY_ACTIONS },
        actor: { role: { name: ROLES.TEKNISI } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        action: true,
        description: true,
        createdAt: true,
        actor: { select: { id: true, name: true } },
        ticket: {
          select: {
            id: true,
            ticketNumber: true,
            type: true,
            customerName: true,
            status: true,
            assignments: {
              where: {
                technicianId: user.id,
                status: { not: "DIBATALKAN" },
              },
              select: { id: true },
            },
          },
        },
      },
    }),
  ]);

  return {
    summary: {
      active: activeCount,
      pending: pendingCount,
      doneToday: doneTodayCount,
    },
    myTickets: myTickets.map((ticket) => ({
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      type: ticket.type,
      typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
      customerName: ticket.customerName,
      acceptedAt: ticket.assignments[0]?.acceptedAt
        ? ticket.assignments[0].acceptedAt.toISOString()
        : null,
      materialCount: ticket._count.materialUsages,
    })),
    pendingTickets: myPendingTickets.map((ticket) => ({
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      type: ticket.type,
      typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
      customerName: ticket.customerName,
      pendingAt: ticket.pendingAt
        ? ticket.pendingAt.toISOString()
        : ticket.assignments[0]?.pendingAt?.toISOString() || null,
      pendingUntil: ticket.pendingUntil
        ? ticket.pendingUntil.toISOString()
        : null,
      pendingReason: ticket.pendingReason || null,
    })),
    activities: activities.map((activity) => ({
      id: activity.id,
      actorId: activity.actor?.id || null,
      actorName: activity.actor?.name || "Teknisi",
      action: activity.action,
      actionLabel:
        TICKET_ACTIVITY_LABELS[activity.action] || activity.action,
      description: activity.description,
      timeLabel: formatActivityTime(activity.createdAt, now),
      ticketId: activity.ticket.id,
      ticketNumber: activity.ticket.ticketNumber,
      typeLabel:
        TICKET_TYPE_LABELS[activity.ticket.type] || activity.ticket.type,
      customerName: activity.ticket.customerName,
      canOpen:
        activity.ticket.status === "BARU" ||
        activity.ticket.assignments.length > 0,
    })),
  };
}
