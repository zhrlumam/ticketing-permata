import { prisma } from "@/lib/prisma";
import {
  TICKET_TYPE_LABELS,
  TICKET_TYPES,
} from "@/lib/ticket-constants";
import {
  getCurrentPeriodKey,
  isValidPeriodKey,
} from "@/lib/ticket-period";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

export const MATERIAL_REPORT_PAGE_SIZE = 12;

function normalizePeriodKey(periodKey) {
  return isValidPeriodKey(periodKey) ? periodKey : getCurrentPeriodKey();
}

function normalizeType(type) {
  return TICKET_TYPES.includes(type) ? type : "all";
}

function buildMaterialUsageWhere({ periodKey, type, search }) {
  const normalizedPeriod = normalizePeriodKey(periodKey);
  const normalizedType = normalizeType(type);
  const normalizedSearch = String(search || "").trim().slice(0, 100);

  const ticketWhere = { periodKey: normalizedPeriod };
  if (normalizedType !== "all") {
    ticketWhere.type = normalizedType;
  }

  const where = { ticket: ticketWhere };

  if (normalizedSearch) {
    where.OR = [
      {
        ticket: {
          ticketNumber: {
            contains: normalizedSearch,
            mode: "insensitive",
          },
        },
      },
      {
        ticket: {
          customerName: {
            contains: normalizedSearch,
            mode: "insensitive",
          },
        },
      },
      {
        item: {
          name: { contains: normalizedSearch, mode: "insensitive" },
        },
      },
      {
        item: {
          code: { contains: normalizedSearch, mode: "insensitive" },
        },
      },
    ];
  }

  return {
    where,
    periodKey: normalizedPeriod,
    type: normalizedType,
    search: normalizedSearch,
  };
}

const MATERIAL_USAGE_SELECT = {
  id: true,
  quantity: true,
  notes: true,
  deductedAt: true,
  item: {
    select: {
      id: true,
      code: true,
      name: true,
      unit: true,
      category: { select: { name: true } },
    },
  },
  location: {
    select: { id: true, code: true, name: true },
  },
  ticket: {
    select: {
      id: true,
      ticketNumber: true,
      type: true,
      customerName: true,
      ticketDate: true,
      periodKey: true,
      assignments: {
        where: { status: { not: "DIBATALKAN" } },
        select: {
          technician: { select: { name: true } },
        },
      },
    },
  },
};

function serializeMaterialUsage(usage) {
  const date = usage.deductedAt || usage.ticket.ticketDate;

  return {
    id: usage.id,
    date: date.toISOString(),
    deductedAt: usage.deductedAt
      ? usage.deductedAt.toISOString()
      : null,
    isDeducted: Boolean(usage.deductedAt),
    ticketId: usage.ticket.id,
    ticketNumber: usage.ticket.ticketNumber,
    ticketType: usage.ticket.type,
    ticketTypeLabel:
      TICKET_TYPE_LABELS[usage.ticket.type] || usage.ticket.type,
    customerName: usage.ticket.customerName,
    periodKey: usage.ticket.periodKey,
    technicians: usage.ticket.assignments.map(
      (assignment) => assignment.technician.name
    ),
    itemId: usage.item.id,
    itemCode: usage.item.code || null,
    itemName: usage.item.name,
    itemUnit: usage.item.unit,
    categoryName: usage.item.category?.name || null,
    locationId: usage.location.id,
    locationCode: usage.location.code || null,
    locationName: usage.location.name,
    quantity: usage.quantity.toString(),
    notes: usage.notes || null,
  };
}

function formatDateTime(value) {
  if (!value) return null;
  return DATE_TIME_FORMATTER.format(new Date(value));
}

export async function listMaterialUsageReport({
  periodKey,
  type = "all",
  search = "",
  page = 1,
  limit = MATERIAL_REPORT_PAGE_SIZE,
}) {
  const normalized = buildMaterialUsageWhere({ periodKey, type, search });
  const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    prisma.ticketMaterialUsage.findMany({
      where: normalized.where,
      orderBy: [
        { deductedAt: { sort: "desc", nulls: "last" } },
        { ticket: { ticketDate: "desc" } },
      ],
      skip,
      take: safeLimit,
      select: MATERIAL_USAGE_SELECT,
    }),
    prisma.ticketMaterialUsage.count({ where: normalized.where }),
  ]);

  const totalPages = Math.max(Math.ceil(total / safeLimit), 1);

  return {
    periodKey: normalized.periodKey,
    type: normalized.type,
    search: normalized.search,
    items: items.map((usage) => ({
      ...serializeMaterialUsage(usage),
      dateLabel: formatDateTime(usage.deductedAt || usage.ticket.ticketDate),
    })),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
    },
  };
}

export async function getMaterialUsageSummary({
  periodKey,
  type = "all",
  search = "",
}) {
  const normalized = buildMaterialUsageWhere({ periodKey, type, search });

  const usages = await prisma.ticketMaterialUsage.findMany({
    where: normalized.where,
    select: {
      ticketId: true,
      itemId: true,
      locationId: true,
      quantity: true,
      deductedAt: true,
      item: { select: { name: true, unit: true } },
    },
  });

  const ticketIds = new Set();
  const itemIds = new Set();
  const locationIds = new Set();
  const unitTotals = new Map();
  const itemTotals = new Map();
  let deductedCount = 0;

  for (const usage of usages) {
    ticketIds.add(usage.ticketId);
    itemIds.add(usage.itemId);
    locationIds.add(usage.locationId);
    if (usage.deductedAt) deductedCount += 1;

    const unit = usage.item.unit || "unit";
    const quantity = Number(usage.quantity);
    unitTotals.set(unit, (unitTotals.get(unit) || 0) + quantity);

    const itemEntry = itemTotals.get(usage.itemId) || {
      itemId: usage.itemId,
      name: usage.item.name,
      unit,
      total: 0,
      lines: 0,
    };
    itemEntry.total += quantity;
    itemEntry.lines += 1;
    itemTotals.set(usage.itemId, itemEntry);
  }

  const totalsByUnit = [...unitTotals.entries()]
    .map(([unit, total]) => ({
      unit,
      total: Number.isInteger(total)
        ? String(total)
        : total.toFixed(3).replace(/\.?0+$/, ""),
    }))
    .sort((a, b) => a.unit.localeCompare(b.unit));

  const topMaterials = [...itemTotals.values()]
    .sort((a, b) => b.total - a.total || b.lines - a.lines)
    .slice(0, 5)
    .map((item) => ({
      ...item,
      total: Number.isInteger(item.total)
        ? String(item.total)
        : item.total.toFixed(3).replace(/\.?0+$/, ""),
    }));

  return {
    periodKey: normalized.periodKey,
    type: normalized.type,
    search: normalized.search,
    usageCount: usages.length,
    ticketCount: ticketIds.size,
    itemCount: itemIds.size,
    locationCount: locationIds.size,
    deductedCount,
    pendingCount: usages.length - deductedCount,
    totalsByUnit,
    topMaterials,
  };
}

export async function listRecentMaterialUsage({ periodKey, limit = 10 }) {
  const normalized = buildMaterialUsageWhere({ periodKey });
  const usages = await prisma.ticketMaterialUsage.findMany({
    where: normalized.where,
    orderBy: [
      { deductedAt: { sort: "desc", nulls: "last" } },
      { ticket: { ticketDate: "desc" } },
    ],
    take: Math.min(Math.max(Number(limit) || 10, 1), 50),
    select: MATERIAL_USAGE_SELECT,
  });

  return usages.map((usage) => ({
    ...serializeMaterialUsage(usage),
    dateLabel: formatDateTime(usage.deductedAt || usage.ticket.ticketDate),
  }));
}

export async function getMaterialUsageExportRows({
  periodKey,
  type = "all",
  search = "",
}) {
  const normalized = buildMaterialUsageWhere({ periodKey, type, search });
  const usages = await prisma.ticketMaterialUsage.findMany({
    where: normalized.where,
    orderBy: [
      { deductedAt: { sort: "desc", nulls: "last" } },
      { ticket: { ticketDate: "desc" } },
    ],
    take: 10000,
    select: MATERIAL_USAGE_SELECT,
  });

  return usages.map((usage) => {
    const row = serializeMaterialUsage(usage);
    return {
      ...row,
      dateLabel: formatDateTime(usage.deductedAt || usage.ticket.ticketDate),
    };
  });
}
