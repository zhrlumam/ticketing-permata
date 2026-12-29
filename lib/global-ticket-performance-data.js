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

function uniqueNames(assignments = []) {
  const names = assignments
    .map((assignment) => assignment?.technician?.name)
    .filter(Boolean);
  return [...new Set(names)];
}

/**
 * Ringkasan performa SELURUH tiket untuk role pemantauan
 * (Direktur, Kepala Teknisi, Helpdesk, Super Admin).
 * Tidak memfilter berdasarkan pembuat/petugas akun yang sedang login.
 */
export async function getGlobalTicketPerformance(period = "30d") {
  const normalizedPeriod = normalizePerformancePeriod(period);
  const { start, end, days } = buildPerformancePeriodRange(
    normalizedPeriod
  );

  const [
    createdTickets,
    completedTickets,
    recentTickets,
    queueCount,
    activeCount,
    pendingCount,
    waitingVerificationCount,
    rejectedCount,
  ] = await Promise.all([
    prisma.ticket.findMany({
      where: { createdAt: { gte: start, lte: end } },
      select: { id: true, type: true, createdAt: true },
    }),
    prisma.ticket.findMany({
      where: {
        status: "DONE",
        completedAt: { gte: start, lte: end },
      },
      select: { id: true, completedAt: true },
    }),
    prisma.ticket.findMany({
      where: { createdAt: { gte: start, lte: end } },
      orderBy: { createdAt: "desc" },
      take: 10,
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
    prisma.ticket.count({ where: { status: "BARU" } }),
    prisma.ticket.count({ where: { status: { in: ["PROSES", "DITOLAK"] } } }),
    prisma.ticket.count({ where: { status: "PENDING" } }),
    prisma.ticket.count({ where: { status: "MENUNGGU_VERIFIKASI" } }),
    prisma.ticket.count({ where: { status: "DITOLAK" } }),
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
      completed: 0,
    };
    buckets.push(bucket);
    bucketMap.set(key, bucket);
  }

  for (const ticket of createdTickets) {
    const bucket = bucketMap.get(getJakartaDateInputValue(ticket.createdAt));
    if (bucket) bucket.created += 1;
  }

  for (const ticket of completedTickets) {
    if (!ticket.completedAt) continue;
    const bucket = bucketMap.get(
      getJakartaDateInputValue(ticket.completedAt)
    );
    if (bucket) bucket.completed += 1;
  }

  const typeCounts = new Map(TICKET_TYPES.map((type) => [type, 0]));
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
      total: createdTickets.length,
      queue: queueCount,
      active: activeCount,
      pending: pendingCount,
      menungguVerifikasi: waitingVerificationCount,
      ditolak: rejectedCount,
      completed: completedTickets.length,
    },
    trend: buckets,
    typeDistribution,
    recentTickets: recentTickets.map((ticket) => ({
      id: ticket.id,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
      customerName: ticket.customerName,
      status: ticket.status,
      createdAt: ticket.createdAt.toISOString(),
      technicians: uniqueNames(ticket.assignments),
    })),
  };
}
