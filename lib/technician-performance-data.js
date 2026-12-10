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

export async function getTechnicianPerformance(user, period = "30d") {
  const normalizedPeriod = normalizePerformancePeriod(period);
  const { start, end, days } = buildPerformancePeriodRange(
    normalizedPeriod
  );

  const [assignments, activeCount] = await Promise.all([
    prisma.ticketAssignment.findMany({
      where: {
        technicianId: user.id,
        status: { not: "DIBATALKAN" },
        OR: [
          { acceptedAt: { gte: start, lte: end } },
          { completedAt: { gte: start, lte: end } },
        ],
      },
      select: {
        id: true,
        status: true,
        acceptedAt: true,
        completedAt: true,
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
    prisma.ticketAssignment.count({
      where: {
        technicianId: user.id,
        status: "DIAMBIL",
      },
    }),
  ]);

  const takenAssignments = assignments.filter(
    (assignment) =>
      assignment.acceptedAt &&
      assignment.acceptedAt >= start &&
      assignment.acceptedAt <= end
  );
  const completedAssignments = assignments.filter(
    (assignment) =>
      assignment.completedAt &&
      assignment.completedAt >= start &&
      assignment.completedAt <= end
  );

  const durations = completedAssignments
    .map((assignment) => {
      if (!assignment.acceptedAt || !assignment.completedAt) return null;
      return (
        (assignment.completedAt.getTime() -
          assignment.acceptedAt.getTime()) /
        60000
      );
    })
    .filter((value) => typeof value === "number" && value >= 0);

  const averageDurationMinutes =
    durations.length > 0
      ? Math.round(
          durations.reduce((total, value) => total + value, 0) /
            durations.length
        )
      : 0;

  const completedFromTaken = takenAssignments.filter(
    (assignment) => assignment.completedAt
  ).length;
  const completionRate =
    takenAssignments.length > 0
      ? Math.round((completedFromTaken / takenAssignments.length) * 100)
      : 0;

  const buckets = [];
  const bucketMap = new Map();
  for (let index = 0; index < days; index += 1) {
    const date = new Date(start.getTime() + index * 86400000);
    const key = getJakartaDateInputValue(date);
    const bucket = {
      key,
      label: DAY_LABEL_FORMATTER.format(date),
      taken: 0,
      done: 0,
    };
    buckets.push(bucket);
    bucketMap.set(key, bucket);
  }

  for (const assignment of assignments) {
    if (
      assignment.acceptedAt &&
      assignment.acceptedAt >= start &&
      assignment.acceptedAt <= end
    ) {
      const bucket = bucketMap.get(
        getJakartaDateInputValue(assignment.acceptedAt)
      );
      if (bucket) bucket.taken += 1;
    }

    if (
      assignment.completedAt &&
      assignment.completedAt >= start &&
      assignment.completedAt <= end
    ) {
      const bucket = bucketMap.get(
        getJakartaDateInputValue(assignment.completedAt)
      );
      if (bucket) bucket.done += 1;
    }
  }

  const typeCounts = new Map(
    TICKET_TYPES.map((type) => [type, 0])
  );
  for (const assignment of completedAssignments) {
    const type = assignment.ticket.type;
    typeCounts.set(type, (typeCounts.get(type) || 0) + 1);
  }

  const typeDistribution = TICKET_TYPES.map((type) => ({
    type,
    label: TICKET_TYPE_LABELS[type] || type,
    count: typeCounts.get(type) || 0,
  }));

  const recentCompleted = completedAssignments
    .sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime())
    .slice(0, 10)
    .map((assignment) => {
      const durationMinutes =
        assignment.acceptedAt && assignment.completedAt
          ? Math.max(
              0,
              Math.round(
                (assignment.completedAt.getTime() -
                  assignment.acceptedAt.getTime()) /
                  60000
              )
            )
          : null;

      return {
        id: assignment.id,
        ticketId: assignment.ticket.id,
        ticketNumber: assignment.ticket.ticketNumber,
        typeLabel:
          TICKET_TYPE_LABELS[assignment.ticket.type] ||
          assignment.ticket.type,
        customerName: assignment.ticket.customerName,
        acceptedAt: assignment.acceptedAt
          ? assignment.acceptedAt.toISOString()
          : null,
        completedAt: assignment.completedAt.toISOString(),
        durationMinutes,
      };
    });

  return {
    period: normalizedPeriod,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    summary: {
      taken: takenAssignments.length,
      completed: completedAssignments.length,
      active: activeCount,
      averageDurationMinutes,
      completionRate,
    },
    trend: buckets,
    typeDistribution,
    recentCompleted,
  };
}
