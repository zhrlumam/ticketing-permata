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

function buildMaterialUsageWhere({ periodKey, type, search, source }) {
  const normalizedPeriod = normalizePeriodKey(periodKey);
  const normalizedType = normalizeType(type);
  const normalizedSearch = String(search || "").trim().slice(0, 100);
  const normalizedSource =
    source === "GUDANG_KANTOR" || source === "RESELLER" ? source : "all";

  const ticketWhere = { periodKey: normalizedPeriod };
  if (normalizedType !== "all") {
    ticketWhere.type = normalizedType;
  }

  const where = { ticket: ticketWhere };
  if (normalizedSource !== "all") {
    where.source = normalizedSource;
  }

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
      {
        materialName: {
          contains: normalizedSearch,
          mode: "insensitive",
        },
      },
      {
        resellerName: {
          contains: normalizedSearch,
          mode: "insensitive",
        },
      },
      {
        partnerName: {
          contains: normalizedSearch,
          mode: "insensitive",
        },
      },
    ];
  }

  return {
    where,
    periodKey: normalizedPeriod,
    type: normalizedType,
    search: normalizedSearch,
    source: normalizedSource,
  };
}

const MATERIAL_USAGE_SELECT = {
  id: true,
  source: true,
  quantity: true,
  notes: true,
  deductedAt: true,
  materialName: true,
  partnerName: true,
  resellerId: true,
  resellerName: true,
  unit: true,
  reseller: { select: { id: true, name: true } },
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
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      resellerId: true,
    },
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
  const isReseller = usage.source === "RESELLER";
  const displayName =
    usage.item?.name ||
    usage.materialName ||
    (isReseller ? "Material Reseller" : "Material");
  const displayUnit = usage.item?.unit || usage.unit;

  return {
    id: usage.id,
    date: date.toISOString(),
    deductedAt: usage.deductedAt
      ? usage.deductedAt.toISOString()
      : null,
    isDeducted: Boolean(usage.deductedAt),
    source: isReseller ? "RESELLER" : "GUDANG_KANTOR",
    sourceLabel: isReseller ? "Gudang Reseller" : "Gudang Kantor",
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
    itemId: usage.item?.id || null,
    itemCode: usage.item?.code || null,
    itemName: displayName,
    itemUnit: displayUnit,
    categoryName: usage.item?.category?.name || null,
    partnerId: null,
    partnerName: null,
    resellerId: usage.reseller?.id || usage.resellerId || null,
    resellerName: isReseller
      ? usage.reseller?.name || usage.resellerName || null
      : null,
    locationId: usage.location?.id || null,
    locationCode: usage.location?.code || null,
    locationName: usage.location?.name || null,
    locationType: usage.location?.type || null,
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
  source = "all",
  page = 1,
  limit = MATERIAL_REPORT_PAGE_SIZE,
}) {
  const normalized = buildMaterialUsageWhere({ periodKey, type, search, source });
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
    source: normalized.source,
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
  source = "all",
}) {
  const normalized = buildMaterialUsageWhere({ periodKey, type, search, source });

  const usages = await prisma.ticketMaterialUsage.findMany({
    where: normalized.where,
    select: {
      ticketId: true,
      source: true,
      itemId: true,
      locationId: true,
      materialName: true,
      resellerId: true,
      resellerName: true,
      unit: true,
      quantity: true,
      deductedAt: true,
      item: { select: { name: true, unit: true } },
      reseller: { select: { id: true, name: true } },
    },
  });

  const ticketIds = new Set();
  const itemIds = new Set();
  const locationIds = new Set();
  const unitTotals = new Map();
  const itemTotals = new Map();
  let deductedCount = 0;
  let pendingCount = 0;
  let officeCount = 0;
  let resellerCount = 0;

  for (const usage of usages) {
    const isReseller = usage.source === "RESELLER";
    const sourceKey = isReseller ? "RESELLER" : "GUDANG_KANTOR";
    const itemKey = `${sourceKey}:${usage.itemId || usage.materialName || usage.item?.name || "material"}`;
    const itemName =
      usage.item?.name ||
      usage.materialName ||
      (isReseller ? "Material Reseller" : "Material");
    const resellerName = isReseller
      ? usage.reseller?.name || usage.resellerName || null
      : null;

    if (isReseller) {
      resellerCount += 1;
    } else {
      officeCount += 1;
    }

    ticketIds.add(usage.ticketId);
    itemIds.add(itemKey);
    if (usage.locationId) locationIds.add(usage.locationId);
    if (usage.deductedAt) {
      deductedCount += 1;
    } else if (!isReseller) {
      pendingCount += 1;
    }

    const unit = usage.item?.unit || usage.unit || "unit";
    const quantity = Number(usage.quantity);
    unitTotals.set(unit, (unitTotals.get(unit) || 0) + quantity);

    const itemEntry = itemTotals.get(itemKey) || {
      itemId: itemKey,
      name: itemName,
      unit,
      total: 0,
      lines: 0,
      source: sourceKey,
      resellerName,
    };
    itemEntry.total += quantity;
    itemEntry.lines += 1;
    itemTotals.set(itemKey, itemEntry);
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
    source: normalized.source,
    usageCount: usages.length,
    officeCount,
    resellerCount,
    bySource: {
      GUDANG_KANTOR: officeCount,
      RESELLER: resellerCount,
    },
    ticketCount: ticketIds.size,
    itemCount: itemIds.size,
    locationCount: locationIds.size,
    deductedCount,
    pendingCount,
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
  source = "all",
}) {
  const normalized = buildMaterialUsageWhere({ periodKey, type, search, source });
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
