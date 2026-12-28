import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/rbac-constants";
import {
  TICKET_ACTIVITY_LABELS,
  TICKET_TYPE_LABELS,
} from "@/lib/ticket-constants";
import { getJakartaDayStart } from "@/lib/ticket-period";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";
import { getUserAvatarUrl } from "@/lib/user-service";

export const HELPDESK_AGING_WARNING_MINUTES = 120;
export const HELPDESK_AGING_CRITICAL_MINUTES = 360;

function formatDuration(minutes) {
  const value = Math.max(0, Math.floor(minutes));
  if (value < 1) return "kurang dari 1 menit";
  if (value < 60) return `${value} menit`;
  if (value < 24 * 60) return `${Math.floor(value / 60)} jam`;
  return `${Math.floor(value / (24 * 60))} hari`;
}

function getAgingLevel(minutes) {
  if (minutes >= HELPDESK_AGING_CRITICAL_MINUTES) return "critical";
  if (minutes >= HELPDESK_AGING_WARNING_MINUTES) return "warning";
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

function getAreaResellerLabel(ticket) {
  const area = ticket.customer?.area || ticket.installation?.area;
  const reseller = ticket.customer?.reseller || ticket.installation?.reseller;
  const parts = [];

  if (area) parts.push(`${area.code} — ${area.name}`);
  if (reseller) parts.push(reseller.name);

  return parts.join(" · ") || null;
}

export async function getHelpdeskDashboardData() {
  await carryOverUnfinishedTickets();

  const now = new Date();
  const todayStart = getJakartaDayStart(now);
  const warningCutoff = new Date(
    now.getTime() - HELPDESK_AGING_WARNING_MINUTES * 60000
  );

  const queueWhere = {
    status: "BARU",
    assignments: {
      none: {
        status: { in: ["DITUGASKAN", "DIAMBIL"] },
      },
    },
  };

  const [
    queueTickets,
    queueCount,
    attentionCount,
    queueGroupedByType,
    activeTickets,
    activeCount,
    waitingTickets,
    waitingCount,
    doneTodayCount,
    activities,
    technicians,
  ] = await Promise.all([
    prisma.ticket.findMany({
      where: queueWhere,
      orderBy: { createdAt: "asc" },
      take: 100,
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerName: true,
        createdAt: true,
        ticketDate: true,
        createdById: true,
        createdBy: {
          select: {
            id: true,
            name: true,
            role: { select: { name: true } },
          },
        },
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
    prisma.ticket.count({ where: queueWhere }),
    prisma.ticket.count({
      where: {
        ...queueWhere,
        createdAt: { lte: warningCutoff },
      },
    }),
    prisma.ticket.groupBy({
      by: ["type"],
      where: queueWhere,
      _count: { _all: true },
    }),
    prisma.ticket.findMany({
      where: { status: { in: ["PROSES", "DITOLAK"] } },
      orderBy: { updatedAt: "asc" },
      take: 8,
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerName: true,
        updatedAt: true,
        assignments: {
          where: { status: { not: "DIBATALKAN" } },
          select: {
            acceptedAt: true,
            status: true,
            technician: { select: { id: true, name: true } },
          },
        },
        _count: {
          select: { materialUsages: true },
        },
      },
    }),
    prisma.ticket.count({ where: { status: { in: ["PROSES", "DITOLAK"] } } }),
    prisma.ticket.findMany({
      where: { status: "MENUNGGU_VERIFIKASI" },
      orderBy: { updatedAt: "asc" },
      take: 8,
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerName: true,
        updatedAt: true,
        assignments: {
          where: { status: { not: "DIBATALKAN" } },
          select: {
            technician: { select: { name: true } },
          },
        },
        _count: {
          select: { materialUsages: true, evidences: true },
        },
      },
    }),
    prisma.ticket.count({ where: { status: "MENUNGGU_VERIFIKASI" } }),
    prisma.ticket.count({
      where: {
        status: "DONE",
        completedAt: { gte: todayStart },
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
    prisma.user.findMany({
      where: {
        isActive: true,
        role: { name: ROLES.TEKNISI },
      },
      select: {
        id: true,
        name: true,
        email: true,
        avatarPath: true,
        updatedAt: true,
        assignments: {
          where: {
            status: { in: ["DITUGASKAN", "DIAMBIL"] },
          },
          select: { id: true },
        },
      },
    }),
  ]);

  const queueByType = {};
  for (const row of queueGroupedByType) {
    queueByType[row.type] = row._count._all;
  }

  return {
    summary: {
      queue: queueCount,
      attention: attentionCount,
      active: activeCount,
      waitingVerification: waitingCount,
      doneToday: doneTodayCount,
    },
    waitingVerificationTickets: waitingTickets.map((ticket) => ({
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      type: ticket.type,
      typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
      customerName: ticket.customerName,
      updatedAt: ticket.updatedAt.toISOString(),
      technicians: ticket.assignments
        .map((assignment) => assignment.technician?.name)
        .filter(Boolean),
      materialCount: ticket._count.materialUsages,
      evidenceCount: ticket._count.evidences,
    })),
    queueByType,
    queueTickets: queueTickets.map((ticket) => {
      const waitingMinutes = Math.max(
        0,
        Math.floor((now.getTime() - ticket.createdAt.getTime()) / 60000)
      );

      return {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        type: ticket.type,
        typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
        customerName: ticket.customerName,
        areaLabel: getAreaResellerLabel(ticket),
        createdAt: ticket.createdAt.toISOString(),
        ticketDate: ticket.ticketDate.toISOString(),
        createdById: ticket.createdById,
        createdByName: ticket.createdBy?.name || null,
        waitingMinutes,
        waitingLabel: formatDuration(waitingMinutes),
        agingLevel: getAgingLevel(waitingMinutes),
        isTechnicianTermination:
          ticket.type === "TERMINASI" &&
          ticket.createdBy?.role?.name === ROLES.TEKNISI,
      };
    }),
    activeTickets: activeTickets.map((ticket) => {
      const activeAssignment =
        ticket.assignments.find(
          (assignment) => assignment.status === "DIAMBIL"
        ) || ticket.assignments[0];
      const acceptedAt = activeAssignment?.acceptedAt || null;
      const activeMinutes = acceptedAt
        ? Math.max(
            0,
            Math.floor((now.getTime() - acceptedAt.getTime()) / 60000)
          )
        : null;

      return {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        type: ticket.type,
        typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
        customerName: ticket.customerName,
        technicians: ticket.assignments.map(
          (assignment) => assignment.technician.name
        ),
        acceptedAt: acceptedAt ? acceptedAt.toISOString() : null,
        activeDurationLabel:
          activeMinutes !== null ? formatDuration(activeMinutes) : null,
        materialCount: ticket._count.materialUsages,
      };
    }),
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
    technicianWorkload: technicians
      .map((technician) => ({
        id: technician.id,
        name: technician.name,
        email: technician.email,
        avatarUrl: getUserAvatarUrl(technician),
        activeCount: technician.assignments.length,
      }))
      .sort(
        (a, b) =>
          b.activeCount - a.activeCount || a.name.localeCompare(b.name)
      )
      .slice(0, 6),
  };
}
