import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import {
  getDashboardSummary,
  getHeadTechnicianAttention,
} from "@/lib/dashboard-data";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import {
  buildWorkloadTrend,
  WORKLOAD_TREND_DAYS,
} from "@/lib/head-technician-workload-trend";
import {
  TICKET_ACTIVITY_LABELS,
  TICKET_TYPE_LABELS,
} from "@/lib/ticket-constants";

function formatDurationMinutes(minutes) {
  const value = Math.max(0, Math.floor(minutes));
  if (value < 60) return `${value} menit`;
  if (value < 24 * 60) return `${Math.floor(value / 60)} jam`;
  return `${Math.floor(value / (24 * 60))} hari`;
}

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

/**
 * Data dashboard khusus Kepala Teknisi (pantau saja):
 * statistik tiket dari ringkasan umum + panel Perlu Perhatian +
 * beban teknisi terurut + aktivitas terbaru.
 *
 * Data teknisi dan aktivitas hanya dimuat bila pengguna memiliki
 * permission yang relevan (prinsip least privilege), konsisten
 * dengan gating di getDashboardSummary dan getHeadTechnicianAttention.
 */
export async function getHeadTechnicianDashboardData(user) {
  const canViewTechnicians = hasPermission(user, PERMISSIONS.TECHNICIANS_VIEW);
  const canViewActivities = hasPermission(user, PERMISSIONS.TICKETS_VIEW);

  const [summary, attention] = await Promise.all([
    getDashboardSummary(user),
    getHeadTechnicianAttention(user),
  ]);

  const [technicians, activities] = await Promise.all([
    canViewTechnicians
      ? prisma.user.findMany({
          where: { isActive: true, role: { name: ROLES.TEKNISI } },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            assignments: {
              where: { status: { in: ["DITUGASKAN", "DIAMBIL"] } },
              orderBy: [{ acceptedAt: "asc" }, { assignedAt: "asc" }],
              select: {
                acceptedAt: true,
                assignedAt: true,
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
        })
      : Promise.resolve([]),
    canViewActivities
      ? prisma.ticketActivity.findMany({
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            action: true,
            description: true,
            createdAt: true,
            actor: { select: { name: true } },
            ticket: {
              select: {
                id: true,
                ticketNumber: true,
                type: true,
                status: true,
                customerName: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const now = new Date();

  // Tren beban teknisi: gunakan penugasan aktif yang sudah dimuat
  // untuk beban teknisi (status DITUGASKAN / DIAMBIL).
  const trendAssignments = technicians.flatMap(
    (technician) => technician.assignments
  );
  const workloadTrend = buildWorkloadTrend({
    assignments: trendAssignments,
    days: WORKLOAD_TREND_DAYS,
  });

  const technicianWorkload = technicians
    .map((technician) => {
      const oldest = technician.assignments[0];
      const oldestAt = oldest?.acceptedAt || oldest?.assignedAt || null;
      return {
        id: technician.id,
        name: technician.name,
        activeCount: technician.assignments.length,
        oldestDurationLabel: oldestAt
          ? formatDurationMinutes((now.getTime() - oldestAt.getTime()) / 60000)
          : null,
        tickets: technician.assignments.slice(0, 3).map((assignment) => ({
          id: assignment.ticket.id,
          ticketNumber: assignment.ticket.ticketNumber,
          typeLabel:
            TICKET_TYPE_LABELS[assignment.ticket.type] || assignment.ticket.type,
          customerName: assignment.ticket.customerName,
        })),
      };
    })
    .sort((a, b) => b.activeCount - a.activeCount || a.name.localeCompare(b.name))
    .slice(0, 6);

  return {
    ticketStats: summary.ticketStats,
    recentTickets: summary.recentTickets || [],
    attention,
    technicianWorkload,
    workloadTrend,
    activities: activities.map((activity) => ({
      id: activity.id,
      actorName: activity.actor?.name || "Sistem",
      action: activity.action,
      actionLabel:
        TICKET_ACTIVITY_LABELS[activity.action] || activity.action,
      description: activity.description,
      timeLabel: DATE_TIME_FORMATTER.format(activity.createdAt),
      ticketId: activity.ticket.id,
      ticketNumber: activity.ticket.ticketNumber,
      ticketStatus: activity.ticket.status,
      typeLabel:
        TICKET_TYPE_LABELS[activity.ticket.type] || activity.ticket.type,
      customerName: activity.ticket.customerName,
    })),
  };
}
