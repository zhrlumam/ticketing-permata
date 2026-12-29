import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/rbac-constants";
import {
  TICKET_ACTIVITY_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
} from "@/lib/ticket-constants";
import {
  getCurrentPeriodKey,
  getPeriodLabel,
} from "@/lib/ticket-period";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";
import { getUserAvatarUrl } from "@/lib/user-service";

const BARU_WARNING_MINUTES = 120;
const BARU_CRITICAL_MINUTES = 360;
const PROSES_WARNING_MINUTES = 360;
const PROSES_CRITICAL_MINUTES = 720;

function formatDuration(minutes) {
  const value = Math.max(0, Math.floor(minutes));
  if (value < 1) return "kurang dari 1 menit";
  if (value < 60) return `${value} menit`;
  if (value < 24 * 60) return `${Math.floor(value / 60)} jam`;
  return `${Math.floor(value / (24 * 60))} hari`;
}

function getAgingLevel(status, minutes) {
  if (status === "BARU") {
    if (minutes >= BARU_CRITICAL_MINUTES) return "critical";
    if (minutes >= BARU_WARNING_MINUTES) return "warning";
    return "normal";
  }
  if (minutes >= PROSES_CRITICAL_MINUTES) return "critical";
  if (minutes >= PROSES_WARNING_MINUTES) return "warning";
  return "normal";
}

function formatActivityTime(date, now = new Date()) {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - date.getTime()) / 60000)
  );

  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} jam lalu`;
  if (minutes < 7 * 24 * 60) {
    return `${Math.floor(minutes / (24 * 60))} hari lalu`;
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function sortAttentionTickets(tickets) {
  const rank = { critical: 0, warning: 1, normal: 2 };
  return [...tickets].sort(
    (a, b) =>
      rank[a.agingLevel] - rank[b.agingLevel] ||
      b.durationMinutes - a.durationMinutes
  );
}

export async function getOperationalDirectorDashboardData() {
  await carryOverUnfinishedTickets();

  const now = new Date();
  const periodKey = getCurrentPeriodKey();
  const baruWarningCutoff = new Date(
    now.getTime() - BARU_WARNING_MINUTES * 60000
  );
  const prosesWarningCutoff = new Date(
    now.getTime() - PROSES_WARNING_MINUTES * 60000
  );

  const [
    groupedByStatus,
    newAttentionTickets,
    processAttentionTickets,
    technicians,
    stockBalances,
    activities,
  ] = await Promise.all([
    prisma.ticket.groupBy({
      by: ["status"],
      where: { periodKey },
      _count: { _all: true },
    }),
    prisma.ticket.findMany({
      where: {
        periodKey,
        status: "BARU",
        createdAt: { lte: baruWarningCutoff },
      },
      orderBy: { createdAt: "asc" },
      take: 50,
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerName: true,
        createdAt: true,
        assignments: {
          where: { status: { not: "DIBATALKAN" } },
          select: {
            technician: { select: { name: true } },
          },
        },
      },
    }),
    prisma.ticket.findMany({
      where: {
        periodKey,
        status: { in: ["PROSES", "DITOLAK"] },
        assignments: {
          some: {
            status: "DIAMBIL",
            acceptedAt: { lte: prosesWarningCutoff },
          },
        },
      },
      orderBy: { createdAt: "asc" },
      take: 50,
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerName: true,
        createdAt: true,
        assignments: {
          where: { status: "DIAMBIL" },
          select: {
            acceptedAt: true,
            technician: { select: { name: true } },
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        isActive: true,
        role: { name: ROLES.TEKNISI },
      },
      select: {
        id: true,
        name: true,
        avatarPath: true,
        updatedAt: true,
        assignments: {
          where: { status: "DIAMBIL" },
          select: {
            acceptedAt: true,
            ticket: {
              select: {
                id: true,
                ticketNumber: true,
                type: true,
                customerName: true,
              },
            },
          },
        },
      },
    }),
    prisma.inventoryBalance.findMany({
      where: {
        safetyStock: { gt: 0 },
        item: { isActive: true },
      },
      select: {
        itemId: true,
        locationId: true,
        quantity: true,
        safetyStock: true,
        item: {
          select: {
            id: true,
            code: true,
            name: true,
            unit: true,
          },
        },
        location: {
          select: { id: true, name: true },
        },
      },
    }),
    prisma.ticketActivity.findMany({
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
          },
        },
      },
    }),
  ]);

  const countsByStatus = {
    BARU: 0,
    PROSES: 0,
    PENDING: 0,
    MENUNGGU_VERIFIKASI: 0,
    DONE: 0,
  };
  for (const row of groupedByStatus) {
    countsByStatus[row.status] = row._count._all;
  }

  const allAttentionTickets = sortAttentionTickets([
    ...newAttentionTickets.map((ticket) => {
      const durationMinutes = Math.max(
        0,
        Math.floor((now.getTime() - ticket.createdAt.getTime()) / 60000)
      );
      return {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        type: ticket.type,
        typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
        customerName: ticket.customerName,
        status: "BARU",
        statusLabel: "Belum diambil",
        durationMinutes,
        durationLabel: formatDuration(durationMinutes),
        agingLevel: getAgingLevel("BARU", durationMinutes),
        technicians: ticket.assignments.map(
          (assignment) => assignment.technician.name
        ),
      };
    }),
    ...processAttentionTickets.map((ticket) => {
      const activeAssignment = ticket.assignments.find(
        (assignment) => assignment.acceptedAt
      );
      const acceptedAt = activeAssignment?.acceptedAt || ticket.createdAt;
      const durationMinutes = Math.max(
        0,
        Math.floor((now.getTime() - acceptedAt.getTime()) / 60000)
      );
      return {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        type: ticket.type,
        typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
        customerName: ticket.customerName,
        status: ticket.status === "DITOLAK" ? "DITOLAK" : "PROSES",
        statusLabel:
          ticket.status === "DITOLAK"
            ? TICKET_STATUS_LABELS.DITOLAK
            : "Berjalan",
        durationMinutes,
        durationLabel: formatDuration(durationMinutes),
        agingLevel: getAgingLevel("PROSES", durationMinutes),
        technicians: ticket.assignments.map(
          (assignment) => assignment.technician.name
        ),
      };
    }),
  ]);

  const attentionTickets = allAttentionTickets.slice(0, 12);

  const criticalStock = stockBalances
    .filter(
      (balance) =>
        Number(balance.quantity) <= Number(balance.safetyStock)
    )
    .map((balance) => {
      const quantity = Number(balance.quantity);
      const safetyStock = Number(balance.safetyStock);
      return {
        itemId: balance.itemId,
        locationId: balance.locationId,
        itemCode: balance.item.code || null,
        itemName: balance.item.name,
        itemUnit: balance.item.unit,
        locationName: balance.location.name,
        quantity: balance.quantity.toString(),
        safetyStock: balance.safetyStock.toString(),
        ratio: safetyStock > 0 ? quantity / safetyStock : 1,
      };
    })
    .sort(
      (a, b) =>
        a.ratio - b.ratio ||
        a.itemName.localeCompare(b.itemName)
    );

  return {
    periodKey,
    periodLabel: getPeriodLabel(periodKey),
    summary: {
      queue: countsByStatus.BARU,
      active: countsByStatus.PROSES,
      pending: countsByStatus.PENDING,
      menungguVerifikasi: countsByStatus.MENUNGGU_VERIFIKASI,
      attention: allAttentionTickets.length,
      criticalStock: criticalStock.length,
    },
    attentionTickets,
    technicianWorkload: technicians
      .map((technician) => {
        const assignments = [...technician.assignments].sort((a, b) => {
          const aTime = a.acceptedAt?.getTime() || 0;
          const bTime = b.acceptedAt?.getTime() || 0;
          return aTime - bTime;
        });
        const oldestAcceptedAt = assignments[0]?.acceptedAt || null;
        const oldestMinutes = oldestAcceptedAt
          ? Math.max(
              0,
              Math.floor(
                (now.getTime() - oldestAcceptedAt.getTime()) / 60000
              )
            )
          : null;

        return {
          id: technician.id,
          name: technician.name,
          avatarUrl: getUserAvatarUrl(technician),
          activeCount: assignments.length,
          oldestDurationLabel:
            oldestMinutes !== null ? formatDuration(oldestMinutes) : null,
          tickets: assignments.slice(0, 3).map((assignment) => ({
            id: assignment.ticket.id,
            ticketNumber: assignment.ticket.ticketNumber,
            typeLabel:
              TICKET_TYPE_LABELS[assignment.ticket.type] ||
              assignment.ticket.type,
            customerName: assignment.ticket.customerName,
          })),
        };
      })
      .sort(
        (a, b) =>
          b.activeCount - a.activeCount || a.name.localeCompare(b.name)
      )
      .slice(0, 6),
    criticalStock: criticalStock.slice(0, 8),
    activities: activities.map((activity) => ({
      id: activity.id,
      actorName: activity.actor?.name || "Sistem",
      action: activity.action,
      actionLabel:
        TICKET_ACTIVITY_LABELS[activity.action] || activity.action,
      description: activity.description,
      timeLabel: formatActivityTime(activity.createdAt, now),
      ticketId: activity.ticket.id,
      ticketNumber: activity.ticket.ticketNumber,
      ticketStatus: activity.ticket.status,
      typeLabel:
        TICKET_TYPE_LABELS[activity.ticket.type] || activity.ticket.type,
      customerName: activity.ticket.customerName,
    })),
  };
}
