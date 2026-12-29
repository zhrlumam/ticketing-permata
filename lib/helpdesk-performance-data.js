import { prisma } from "@/lib/prisma";
import {
  buildPerformancePeriodRange,
  normalizePerformancePeriod,
} from "@/lib/performance-period";
import {
  TICKET_TYPE_LABELS,
  TICKET_TYPES,
} from "@/lib/ticket-constants";
import { getJakartaDateInputValue } from "@/lib/ticket-period";

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  timeZone: "Asia/Jakarta",
});

export async function getHelpdeskPerformance(user, period = "30d") {
  const normalizedPeriod = normalizePerformancePeriod(period);
  const { start, end, days } = buildPerformancePeriodRange(
    normalizedPeriod
  );

  const [
    createdTickets,
    takenAssignments,
    completedCount,
    activeCount,
    pendingCount,
  ] = await Promise.all([
      prisma.ticket.findMany({
        where: {
          createdById: user.id,
          createdAt: { gte: start, lte: end },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          ticketNumber: true,
          type: true,
          customerName: true,
          status: true,
          createdAt: true,
          assignments: {
            where: { status: { not: "DIBATALKAN" } },
            select: {
              technician: { select: { name: true } },
            },
          },
        },
      }),
      prisma.ticketAssignment.findMany({
        where: {
          technicianId: user.id,
          status: { not: "DIBATALKAN" },
          acceptedAt: { gte: start, lte: end },
        },
        select: { acceptedAt: true },
      }),
      prisma.ticketAssignment.count({
        where: {
          technicianId: user.id,
          status: "SELESAI",
          completedAt: { gte: start, lte: end },
        },
      }),
      prisma.ticketAssignment.count({
        where: {
          technicianId: user.id,
          status: "DIAMBIL",
        },
      }),
      prisma.ticketAssignment.count({
        where: {
          technicianId: user.id,
          status: "PENDING",
        },
      }),
    ]);

  const buckets = [];
  const bucketMap = new Map();
  for (let index = 0; index < days; index += 1) {
    const date = new Date(start.getTime() + index * 86400000);
    const key = getJakartaDateInputValue(date);
    const bucket = {
      key,
      label: DAY_LABEL_FORMATTER.format(date),
      created: 0,
      taken: 0,
    };
    buckets.push(bucket);
    bucketMap.set(key, bucket);
  }

  for (const ticket of createdTickets) {
    const bucket = bucketMap.get(getJakartaDateInputValue(ticket.createdAt));
    if (bucket) bucket.created += 1;
  }

  for (const assignment of takenAssignments) {
    if (!assignment.acceptedAt) continue;
    const bucket = bucketMap.get(
      getJakartaDateInputValue(assignment.acceptedAt)
    );
    if (bucket) bucket.taken += 1;
  }

  const typeCounts = new Map(
    TICKET_TYPES.map((type) => [type, 0])
  );
  for (const ticket of createdTickets) {
    typeCounts.set(ticket.type, (typeCounts.get(ticket.type) || 0) + 1);
  }

  const typeDistribution = TICKET_TYPES.map((type) => ({
    type,
    label: TICKET_TYPE_LABELS[type] || type,
    count: typeCounts.get(type) || 0,
  }));

  return {
    period: normalizedPeriod,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    summary: {
      created: createdTickets.length,
      taken: takenAssignments.length,
      completed: completedCount,
      active: activeCount,
      pending: pendingCount,
    },
    trend: buckets,
    typeDistribution,
    recentCreated: createdTickets.slice(0, 10).map((ticket) => ({
      id: ticket.id,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
      customerName: ticket.customerName,
      status: ticket.status,
      createdAt: ticket.createdAt.toISOString(),
      technicians: ticket.assignments.map(
        (assignment) => assignment.technician.name
      ),
    })),
  };
}
