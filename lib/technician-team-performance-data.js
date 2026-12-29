import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/rbac-constants";
import {
  buildPerformancePeriodRange,
  buildPreviousPerformancePeriodRange,
  normalizePerformancePeriod,
} from "@/lib/performance-period";
import { TICKET_TYPE_LABELS, TICKET_TYPES } from "@/lib/ticket-constants";
import { getJakartaDateInputValue } from "@/lib/ticket-period";
import { calculateEffectiveDurationMinutes } from "@/lib/ticket-pending";
import { getUserAvatarUrl } from "@/lib/user-service";

export const ACTIVE_TASK_ATTENTION_MINUTES = 360;

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  timeZone: "Asia/Jakarta",
});

const ASSIGNMENT_SELECT = {
  id: true,
  technicianId: true,
  status: true,
  acceptedAt: true,
  completedAt: true,
  pendingTotalSeconds: true,
  ticket: {
    select: {
      id: true,
      ticketNumber: true,
      type: true,
      status: true,
      customerName: true,
    },
  },
};

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isWithin(date, start, end, inclusiveEnd = true) {
  if (!date) return false;
  if (inclusiveEnd) {
    return date.getTime() >= start.getTime() && date.getTime() <= end.getTime();
  }
  return date.getTime() >= start.getTime() && date.getTime() < end.getTime();
}

function effectiveDurationMinutesForAssignment(assignment) {
  const start = toDate(assignment?.acceptedAt);
  const end = toDate(assignment?.completedAt);
  if (!start || !end) return null;
  if (end.getTime() < start.getTime()) return null;
  return calculateEffectiveDurationMinutes({
    acceptedAt: start,
    completedAt: end,
    pendingTotalSeconds: assignment?.pendingTotalSeconds,
  });
}

function buildDayBuckets(start, days) {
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

  return { buckets, bucketMap };
}

function buildTypeDistribution(assignments, { uniqueTickets = false } = {}) {
  const counts = new Map(TICKET_TYPES.map((type) => [type, 0]));
  const seenTicketIds = new Set();

  for (const assignment of assignments) {
    const type = assignment.ticket?.type;
    if (!counts.has(type)) continue;

    if (uniqueTickets) {
      const ticketId = assignment.ticket?.id || assignment.ticketId;
      if (ticketId) {
        if (seenTicketIds.has(ticketId)) continue;
        seenTicketIds.add(ticketId);
      }
    }

    counts.set(type, (counts.get(type) || 0) + 1);
  }

  return TICKET_TYPES.map((type) => ({
    type,
    label: TICKET_TYPE_LABELS[type] || type,
    count: counts.get(type) || 0,
  }));
}

export function summarizeAssignmentMetrics(
  assignments = [],
  { start, end, days }
) {
  const validAssignments = assignments.filter(
    (assignment) => assignment && assignment.status !== "DIBATALKAN"
  );

  const takenAssignments = validAssignments.filter((assignment) =>
    isWithin(toDate(assignment.acceptedAt), start, end)
  );
  const completedAssignments = validAssignments.filter(
    (assignment) =>
      assignment.status === "SELESAI" &&
      isWithin(toDate(assignment.completedAt), start, end)
  );

  const completionBase = takenAssignments.filter(
    (assignment) => assignment.status !== "PENDING"
  );
  const completedFromTaken = completionBase.filter((assignment) =>
    Boolean(toDate(assignment.completedAt))
  ).length;

  const durations = completedAssignments
    .map((assignment) => effectiveDurationMinutesForAssignment(assignment))
    .filter((value) => value !== null);

  const averageDurationMinutes =
    durations.length > 0
      ? Math.round(
          durations.reduce((total, value) => total + value, 0) /
            durations.length
        )
      : 0;

  const completionRate =
    completionBase.length > 0
      ? Math.round((completedFromTaken / completionBase.length) * 100)
      : 0;

  const { buckets, bucketMap } = buildDayBuckets(start, days);

  for (const assignment of takenAssignments) {
    const bucket = bucketMap.get(
      getJakartaDateInputValue(toDate(assignment.acceptedAt))
    );
    if (bucket) bucket.taken += 1;
  }

  for (const assignment of completedAssignments) {
    const bucket = bucketMap.get(
      getJakartaDateInputValue(toDate(assignment.completedAt))
    );
    if (bucket) bucket.done += 1;
  }

  const recentCompleted = [...completedAssignments]
    .sort(
      (a, b) =>
        toDate(b.completedAt).getTime() - toDate(a.completedAt).getTime()
    )
    .slice(0, 10)
    .map((assignment) => {
      const duration = effectiveDurationMinutesForAssignment(assignment);

      return {
        id: assignment.id,
        ticketId: assignment.ticket?.id || assignment.ticketId || null,
        ticketNumber: assignment.ticket?.ticketNumber || "-",
        typeLabel:
          TICKET_TYPE_LABELS[assignment.ticket?.type] ||
          assignment.ticket?.type ||
          "-",
        customerName: assignment.ticket?.customerName || "-",
        acceptedAt: toDate(assignment.acceptedAt)?.toISOString() || null,
        completedAt: toDate(assignment.completedAt).toISOString(),
        durationMinutes:
          duration === null ? null : Math.max(0, Math.round(duration)),
      };
    });

  return {
    summary: {
      taken: takenAssignments.length,
      completed: completedAssignments.length,
      completionRate,
      averageDurationMinutes,
    },
    trend: buckets,
    typeDistribution: buildTypeDistribution(completedAssignments),
    recentCompleted,
  };
}

function buildActiveAssignmentViews(
  activeAssignments = [],
  {
    now = new Date(),
    attentionThresholdMinutes = ACTIVE_TASK_ATTENTION_MINUTES,
    technicianNameById = new Map(),
  } = {}
) {
  return activeAssignments
    .filter((assignment) => assignment?.status === "DIAMBIL")
    .map((assignment) => {
      const acceptedAt = toDate(assignment.acceptedAt);
      const activeMinutes = acceptedAt
        ? Math.max(
            0,
            Math.floor((now.getTime() - acceptedAt.getTime()) / 60000)
          )
        : null;
      const type = assignment.ticket?.type;

      return {
        id: assignment.id,
        technicianId: assignment.technicianId,
        technicianName:
          assignment.technician?.name ||
          technicianNameById.get(assignment.technicianId) ||
          "-",
        ticketId: assignment.ticket?.id || assignment.ticketId || null,
        ticketNumber: assignment.ticket?.ticketNumber || "-",
        type: type || null,
        typeLabel: TICKET_TYPE_LABELS[type] || type || "-",
        customerName: assignment.ticket?.customerName || "-",
        acceptedAt: acceptedAt ? acceptedAt.toISOString() : null,
        activeMinutes,
        isAttention:
          activeMinutes !== null &&
          activeMinutes >= attentionThresholdMinutes,
      };
    })
    .sort((a, b) => {
      const aMinutes = a.activeMinutes ?? -1;
      const bMinutes = b.activeMinutes ?? -1;
      return bMinutes - aMinutes;
    });
}

export function buildTechnicianTeamPerformance({
  technicians = [],
  assignments = [],
  activeAssignments = [],
  previousCompletedAssignments = [],
  range,
  previousRange,
  now = new Date(),
  attentionThresholdMinutes = ACTIVE_TASK_ATTENTION_MINUTES,
}) {
  const { start, end, days } = range;
  const resolvedPreviousRange =
    previousRange || buildPreviousPerformancePeriodRange(range);

  const validAssignments = assignments.filter(
    (assignment) => assignment && assignment.status !== "DIBATALKAN"
  );
  const technicianNameById = new Map(
    technicians.map((technician) => [technician.id, technician.name])
  );

  const assignmentsByTechnician = new Map();
  for (const assignment of validAssignments) {
    const list = assignmentsByTechnician.get(assignment.technicianId) || [];
    list.push(assignment);
    assignmentsByTechnician.set(assignment.technicianId, list);
  }

  const validActiveAssignments = activeAssignments.filter(
    (assignment) => assignment?.status === "DIAMBIL"
  );
  const activeByTechnician = new Map();
  for (const assignment of validActiveAssignments) {
    const list = activeByTechnician.get(assignment.technicianId) || [];
    list.push(assignment);
    activeByTechnician.set(assignment.technicianId, list);
  }

  const activeViews = buildActiveAssignmentViews(validActiveAssignments, {
    now,
    attentionThresholdMinutes,
    technicianNameById,
  });

  const technicianRows = technicians
    .map((technician) => {
      const metrics = summarizeAssignmentMetrics(
        assignmentsByTechnician.get(technician.id) || [],
        { start, end, days }
      );
      const activeList = activeViews.filter(
        (assignment) => assignment.technicianId === technician.id
      );
      const activeMinutes = activeList
        .map((assignment) => assignment.activeMinutes)
        .filter((value) => value !== null);
      const topType =
        [...metrics.typeDistribution]
          .filter((item) => item.count > 0)
          .sort(
            (a, b) =>
              b.count - a.count || a.label.localeCompare(b.label)
          )[0] || null;

      return {
        id: technician.id,
        name: technician.name,
        email: technician.email,
        avatarUrl: technician.avatarUrl ?? null,
        isActive: technician.isActive,
        taken: metrics.summary.taken,
        completed: metrics.summary.completed,
        completionRate: metrics.summary.completionRate,
        averageDurationMinutes: metrics.summary.averageDurationMinutes,
        activeCount: activeList.length,
        attentionCount: activeList.filter((item) => item.isAttention).length,
        longestActiveMinutes:
          activeMinutes.length > 0 ? Math.max(...activeMinutes) : 0,
        topType: topType
          ? { type: topType.type, label: topType.label, count: topType.count }
          : null,
      };
    })
    .filter(
      (row) =>
        row.isActive ||
        row.taken > 0 ||
        row.completed > 0 ||
        row.activeCount > 0
    )
    .sort(
      (a, b) =>
        b.completed - a.completed ||
        b.taken - a.taken ||
        a.name.localeCompare(b.name)
    );

  const takenAssignments = validAssignments.filter((assignment) =>
    isWithin(toDate(assignment.acceptedAt), start, end)
  );
  const completedAssignments = validAssignments.filter(
    (assignment) =>
      assignment.status === "SELESAI" &&
      isWithin(toDate(assignment.completedAt), start, end)
  );

  const takenTicketIds = new Set(
    takenAssignments
      .map((assignment) => assignment.ticket?.id || assignment.ticketId)
      .filter(Boolean)
  );
  const completedTicketIds = new Set(
    completedAssignments
      .map((assignment) => assignment.ticket?.id || assignment.ticketId)
      .filter(Boolean)
  );
  const completionBaseTicketIds = new Set(
    takenAssignments
      .filter((assignment) => assignment.status !== "PENDING")
      .map((assignment) => assignment.ticket?.id || assignment.ticketId)
      .filter(Boolean)
  );
  const completedFromTakenTicketIds = new Set(
    takenAssignments
      .filter((assignment) => Boolean(toDate(assignment.completedAt)))
      .map((assignment) => assignment.ticket?.id || assignment.ticketId)
      .filter(Boolean)
  );

  const teamCompletionRate =
    completionBaseTicketIds.size > 0
      ? Math.round(
          (completedFromTakenTicketIds.size / completionBaseTicketIds.size) *
            100
        )
      : 0;

  const teamDurations = completedAssignments
    .map((assignment) => effectiveDurationMinutesForAssignment(assignment))
    .filter((value) => value !== null);
  const teamAverageDurationMinutes =
    teamDurations.length > 0
      ? Math.round(
          teamDurations.reduce((total, value) => total + value, 0) /
            teamDurations.length
        )
      : 0;

  const { buckets: teamBuckets } = buildDayBuckets(start, days);
  const teamTrendTicketSets = new Map(
    teamBuckets.map((bucket) => [
      bucket.key,
      { taken: new Set(), done: new Set() },
    ])
  );

  for (const assignment of takenAssignments) {
    const ticketId = assignment.ticket?.id || assignment.ticketId;
    if (!ticketId) continue;
    const key = getJakartaDateInputValue(toDate(assignment.acceptedAt));
    teamTrendTicketSets.get(key)?.taken.add(ticketId);
  }

  for (const assignment of completedAssignments) {
    const ticketId = assignment.ticket?.id || assignment.ticketId;
    if (!ticketId) continue;
    const key = getJakartaDateInputValue(toDate(assignment.completedAt));
    teamTrendTicketSets.get(key)?.done.add(ticketId);
  }

  const teamTrend = teamBuckets.map((bucket) => ({
    ...bucket,
    taken: teamTrendTicketSets.get(bucket.key)?.taken.size || 0,
    done: teamTrendTicketSets.get(bucket.key)?.done.size || 0,
  }));

  const previousCompleted = previousCompletedAssignments.filter(
    (assignment) =>
      assignment?.status === "SELESAI" &&
      isWithin(
        toDate(assignment.completedAt),
        resolvedPreviousRange.start,
        resolvedPreviousRange.end,
        false
      )
  );
  const previousCompletedTickets = new Set(
    previousCompleted
      .map((assignment) => assignment.ticket?.id || assignment.ticketId)
      .filter(Boolean)
  ).size;
  const previousDurations = previousCompleted
    .map((assignment) => effectiveDurationMinutesForAssignment(assignment))
    .filter((value) => value !== null);
  const previousAverageDurationMinutes =
    previousDurations.length > 0
      ? Math.round(
          previousDurations.reduce((total, value) => total + value, 0) /
            previousDurations.length
        )
      : 0;

  const attentionAssignments = activeViews
    .filter((assignment) => assignment.isAttention)
    .slice(0, 8);

  return {
    summary: {
      activeTechnicians: technicians.filter((technician) => technician.isActive)
        .length,
      busyTechnicians: technicians.filter(
        (technician) =>
          technician.isActive &&
          (activeByTechnician.get(technician.id)?.length || 0) > 0
      ).length,
      takenTickets: takenTicketIds.size,
      completedTickets: completedTicketIds.size,
      completionRate: teamCompletionRate,
      averageDurationMinutes: teamAverageDurationMinutes,
      activeAssignments: validActiveAssignments.length,
      attentionCount: activeViews.filter((assignment) => assignment.isAttention)
        .length,
      previousCompletedTickets,
      completedChangePercent:
        previousCompletedTickets > 0
          ? Math.round(
              ((completedTicketIds.size - previousCompletedTickets) /
                previousCompletedTickets) *
                100
            )
          : null,
      previousAverageDurationMinutes,
      averageDurationChangePercent:
        previousAverageDurationMinutes > 0
          ? Math.round(
              ((teamAverageDurationMinutes -
                previousAverageDurationMinutes) /
                previousAverageDurationMinutes) *
                100
            )
          : null,
    },
    trend: teamTrend,
    typeDistribution: buildTypeDistribution(completedAssignments, {
      uniqueTickets: true,
    }),
    technicians: technicianRows,
    attentionAssignments,
    attentionThresholdMinutes,
  };
}

export function buildTechnicianPerformanceDetail({
  technician,
  assignments = [],
  activeAssignments = [],
  range,
  now = new Date(),
  attentionThresholdMinutes = ACTIVE_TASK_ATTENTION_MINUTES,
}) {
  const metrics = summarizeAssignmentMetrics(assignments, range);
  const technicianNameById = new Map([[technician.id, technician.name]]);
  const activeForTechnician = buildActiveAssignmentViews(
    activeAssignments.filter(
      (assignment) => assignment.technicianId === technician.id
    ),
    {
      now,
      attentionThresholdMinutes,
      technicianNameById,
    }
  );
  const activeMinutes = activeForTechnician
    .map((assignment) => assignment.activeMinutes)
    .filter((value) => value !== null);

  return {
    technician: {
      id: technician.id,
      name: technician.name,
      email: technician.email,
      isActive: technician.isActive,
    },
    summary: {
      taken: metrics.summary.taken,
      completed: metrics.summary.completed,
      completionRate: metrics.summary.completionRate,
      averageDurationMinutes: metrics.summary.averageDurationMinutes,
      activeCount: activeForTechnician.length,
      attentionCount: activeForTechnician.filter(
        (assignment) => assignment.isAttention
      ).length,
      longestActiveMinutes:
        activeMinutes.length > 0 ? Math.max(...activeMinutes) : 0,
    },
    trend: metrics.trend,
    typeDistribution: metrics.typeDistribution,
    recentCompleted: metrics.recentCompleted,
    activeAssignments: activeForTechnician,
    attentionThresholdMinutes,
  };
}

export async function getTechnicianTeamPerformance(period = "30d") {
  const normalizedPeriod = normalizePerformancePeriod(period);
  const now = new Date();
  const range = buildPerformancePeriodRange(normalizedPeriod, now);
  const previousRange = buildPreviousPerformancePeriodRange(range);

  const technicianRecords = await prisma.user.findMany({
    where: { role: { name: ROLES.TEKNISI } },
    select: {
      id: true,
      name: true,
      email: true,
      avatarPath: true,
      updatedAt: true,
      isActive: true,
    },
    orderBy: { name: "asc" },
  });
  const technicians = technicianRecords.map((technician) => ({
    ...technician,
    avatarUrl: getUserAvatarUrl(technician),
  }));

  const technicianIds = technicians.map((technician) => technician.id);
  let assignments = [];
  let activeAssignments = [];
  let previousCompletedAssignments = [];

  if (technicianIds.length > 0) {
    [assignments, activeAssignments, previousCompletedAssignments] =
      await Promise.all([
        prisma.ticketAssignment.findMany({
          where: {
            technicianId: { in: technicianIds },
            status: { not: "DIBATALKAN" },
            OR: [
              { acceptedAt: { gte: range.start, lte: range.end } },
              { completedAt: { gte: range.start, lte: range.end } },
            ],
          },
          select: ASSIGNMENT_SELECT,
        }),
        prisma.ticketAssignment.findMany({
          where: {
            technicianId: { in: technicianIds },
            status: "DIAMBIL",
          },
          select: ASSIGNMENT_SELECT,
        }),
        prisma.ticketAssignment.findMany({
          where: {
            technicianId: { in: technicianIds },
            status: "SELESAI",
            completedAt: {
              gte: previousRange.start,
              lt: previousRange.end,
            },
          },
          select: {
            id: true,
            technicianId: true,
            status: true,
            acceptedAt: true,
            completedAt: true,
            pendingTotalSeconds: true,
            ticket: { select: { id: true } },
          },
        }),
      ]);
  }

  const built = buildTechnicianTeamPerformance({
    technicians,
    assignments,
    activeAssignments,
    previousCompletedAssignments,
    range,
    previousRange,
    now,
  });

  return {
    period: normalizedPeriod,
    periodStart: range.start.toISOString(),
    periodEnd: range.end.toISOString(),
    ...built,
  };
}

export async function getTechnicianPerformanceDetail(userId, period = "30d") {
  const normalizedPeriod = normalizePerformancePeriod(period);
  const now = new Date();
  const range = buildPerformancePeriodRange(normalizedPeriod, now);

  const technician = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      role: { select: { name: true } },
    },
  });

  if (!technician || technician.role?.name !== ROLES.TEKNISI) {
    return null;
  }

  const [assignments, activeAssignments] = await Promise.all([
    prisma.ticketAssignment.findMany({
      where: {
        technicianId: technician.id,
        status: { not: "DIBATALKAN" },
        OR: [
          { acceptedAt: { gte: range.start, lte: range.end } },
          { completedAt: { gte: range.start, lte: range.end } },
        ],
      },
      select: ASSIGNMENT_SELECT,
    }),
    prisma.ticketAssignment.findMany({
      where: {
        technicianId: technician.id,
        status: "DIAMBIL",
      },
      select: ASSIGNMENT_SELECT,
    }),
  ]);

  const technicianProfile = {
    id: technician.id,
    name: technician.name,
    email: technician.email,
    isActive: technician.isActive,
  };
  const built = buildTechnicianPerformanceDetail({
    technician: technicianProfile,
    assignments,
    activeAssignments,
    range,
    now,
  });

  return {
    period: normalizedPeriod,
    periodStart: range.start.toISOString(),
    periodEnd: range.end.toISOString(),
    ...built,
  };
}
