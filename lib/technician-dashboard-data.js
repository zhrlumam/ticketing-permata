import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/rbac-constants";
import {
  TECHNICIAN_ACTIVITY_ACTIONS,
  TICKET_ACTIVITY_LABELS,
  TICKET_TYPE_LABELS,
} from "@/lib/ticket-constants";
import { getJakartaDayStart } from "@/lib/ticket-period";
import { rolloverOverdueTickets } from "@/lib/ticket-service";

function formatWaitingTime(minutes) {
  const value = Math.max(0, Math.floor(minutes));
  if (value < 1) return "kurang dari 1 menit";
  if (value < 60) return `${value} menit`;
  if (value < 24 * 60) return `${Math.floor(value / 60)} jam`;
  return `${Math.floor(value / (24 * 60))} hari`;
}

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

function getAreaResellerLabel(ticket) {
  const area = ticket.customer?.area || ticket.installation?.area;
  const reseller = ticket.customer?.reseller || ticket.installation?.reseller;
  const parts = [];

  if (area) parts.push(`${area.code} — ${area.name}`);
  if (reseller) parts.push(reseller.name);

  return parts.join(" · ") || null;
}

export async function getTechnicianDashboardData(user) {
  await rolloverOverdueTickets();

  const now = new Date();
  const todayStart = getJakartaDayStart(now);

  const availableWhere = {
    status: "BARU",
    assignments: {
      none: {
        status: { in: ["DITUGASKAN", "DIAMBIL"] },
      },
    },
  };

  const myActiveWhere = {
    status: "PROSES",
    assignments: {
      some: {
        technicianId: user.id,
        status: "DIAMBIL",
      },
    },
  };

  const [
    availableTickets,
    availableCount,
    availableGroupedByType,
    myTickets,
    activeCount,
    doneTodayCount,
    activities,
  ] = await Promise.all([
    prisma.ticket.findMany({
      where: availableWhere,
      orderBy: { createdAt: "asc" },
      take: 100,
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        status: true,
        customerName: true,
        createdAt: true,
        ticketDate: true,
        createdById: true,
        customer: {
          select: {
            area: { select: { code: true, name: true } },
            reseller: { select: { name: true } },
          },
        },
        installation: {
          select: {
            area: { select: { code: true, name: true } },
            reseller: { select: { name: true } },
          },
        },
      },
    }),
    prisma.ticket.count({ where: availableWhere }),
    prisma.ticket.groupBy({
      by: ["type"],
      where: availableWhere,
      _count: { _all: true },
    }),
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
    prisma.ticket.count({ where: myActiveWhere }),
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

  const availableByType = {};
  for (const row of availableGroupedByType) {
    availableByType[row.type] = row._count._all;
  }

  return {
    summary: {
      available: availableCount,
      active: activeCount,
      doneToday: doneTodayCount,
    },
    availableByType,
    availableTickets: availableTickets.map((ticket) => ({
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      type: ticket.type,
      typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
      customerName: ticket.customerName,
      areaLabel: getAreaResellerLabel(ticket),
      createdAt: ticket.createdAt.toISOString(),
      ticketDate: ticket.ticketDate.toISOString(),
      createdById: ticket.createdById,
      waitingLabel: formatWaitingTime(
        (now.getTime() - ticket.createdAt.getTime()) / 60000
      ),
    })),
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
