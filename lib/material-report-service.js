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

export const MATERIAL_REPORT_PAGE_SIZE = 10;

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
  createdAt: true,
  materialName: true,
  partnerId: true,
  partnerName: true,
  partner: { select: { id: true, name: true } },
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
  const date =
    usage.createdAt || usage.deductedAt || usage.ticket.ticketDate;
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
    createdAt: usage.createdAt ? usage.createdAt.toISOString() : null,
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
    partnerId: usage.partner?.id || usage.partnerId || null,
    partnerName: usage.partner?.name || usage.partnerName || null,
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
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    prisma.ticketMaterialUsage.findMany({
      where: normalized.where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
      dateLabel: formatDateTime(
        usage.createdAt || usage.deductedAt || usage.ticket.ticketDate
      ),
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
      ticket: { select: { type: true } },
      location: { select: { name: true } },
      item: { select: { name: true, unit: true } },
      reseller: { select: { id: true, name: true } },
    },
  });

  const ticketIds = new Set();
  const itemIds = new Set();
  const locationIds = new Set();
  const unitTotals = new Map();
  const itemTotals = new Map();
  const ticketTypeCounts = new Map();
  const locationTotals = new Map();
  let deductedCount = 0;
  let pendingCount = 0;
  let officeCount = 0;
  let resellerCount = 0;

  for (const usage of usages) {
    const isReseller = usage.source === "RESELLER";
    const sourceKey = isReseller ? "RESELLER" : "GUDANG_KANTOR";
    const itemKey = `${sourceKey}:${usage.itemId || usage.materialName || usage.item?.name || "material"}`;

    const ticketType = usage.ticket?.type || "LAINNYA";
    ticketTypeCounts.set(ticketType, (ticketTypeCounts.get(ticketType) || 0) + 1);

    const locationName =
      usage.location?.name ||
      (isReseller ? "Gudang Reseller" : "Tanpa Gudang");
    locationTotals.set(locationName, (locationTotals.get(locationName) || 0) + 1);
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

  const orderedTicketTypes = [
    ...TICKET_TYPES,
    ...[...ticketTypeCounts.keys()].filter((key) => !TICKET_TYPES.includes(key)),
  ];
  const byTicketType = orderedTicketTypes
    .map((key) => ({
      key,
      name: TICKET_TYPE_LABELS[key] || key,
      count: ticketTypeCounts.get(key) || 0,
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));

  const byLocation = [...locationTotals.entries()]
    .map(([name, count]) => ({
      key: name,
      name,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"))
    .slice(0, 8);

  const materialRanking = [...itemTotals.values()]
    .sort((a, b) => b.lines - a.lines || b.total - a.total || a.name.localeCompare(b.name, "id"))
    .slice(0, 8)
    .map((item) => ({
      key: item.itemId,
      name: item.name,
      source: item.source,
      sourceLabel: item.source === "RESELLER" ? "Reseller" : "Kantor",
      resellerName: item.resellerName,
      unit: item.unit,
      lines: item.lines,
      total: item.total,
      totalLabel: Number.isInteger(item.total)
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
    byTicketType,
    byLocation,
    materialRanking,
  };
}

function quantityValue(value) {
  return Number(value ?? 0);
}

function formatQuantity(value) {
  const number = quantityValue(value);
  if (Number.isInteger(number)) return String(number);
  return number.toFixed(3).replace(/\.?0+$/, "");
}

function buildUnitTotals(itemMap) {
  const totals = new Map();
  for (const item of itemMap.values()) {
    totals.set(item.unit, (totals.get(item.unit) || 0) + item.quantity);
  }
  return [...totals.entries()]
    .map(([unit, total]) => ({ unit, total }))
    .sort((a, b) => a.unit.localeCompare(b.unit, "id"));
}

export async function getResellerMaterialSummary({
  periodKey,
  type = "all",
  search = "",
  source = "all",
}) {
  const normalized = buildMaterialUsageWhere({
    periodKey,
    type,
    search,
    source,
  });

  const ticketWhere = {
    periodKey: normalized.periodKey,
    ...(normalized.type !== "all" ? { type: normalized.type } : {}),
  };

  const [usages, returns] = await Promise.all([
    prisma.ticketMaterialUsage.findMany({
      where: normalized.where,
      select: {
        id: true,
        ticketId: true,
        source: true,
        itemId: true,
        quantity: true,
        materialName: true,
        unit: true,
        resellerId: true,
        resellerName: true,
        item: {
          select: {
            code: true,
            name: true,
            unit: true,
            category: { select: { name: true } },
          },
        },
        reseller: { select: { id: true, name: true } },
        ticket: {
          select: {
            installation: {
              select: {
                resellerId: true,
                reseller: { select: { id: true, name: true } },
              },
            },
            customer: {
              select: {
                resellerId: true,
                reseller: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.ticketMaterialReturn.findMany({
      where: { ticket: ticketWhere },
      select: {
        id: true,
        ticketId: true,
        itemId: true,
        sourceUsageId: true,
        quantity: true,
      },
    }),
  ]);

  const usageById = new Map(usages.map((usage) => [usage.id, usage]));

  const returnsByUsage = new Map();
  const unlinkedReturns = [];
  for (const entry of returns) {
    const linkedUsage = entry.sourceUsageId
      ? usageById.get(entry.sourceUsageId)
      : null;
    // Relasi ke pemakaian hanya dipercaya bila tiket dan materialnya sama;
    // bila tidak cocok, retur diperlakukan seperti retur tanpa relasi.
    if (
      linkedUsage &&
      linkedUsage.ticketId === entry.ticketId &&
      linkedUsage.itemId === entry.itemId
    ) {
      returnsByUsage.set(
        entry.sourceUsageId,
        (returnsByUsage.get(entry.sourceUsageId) || 0) + quantityValue(entry.quantity)
      );
    } else {
      unlinkedReturns.push(entry);
    }
  }

  const usagesByTicketItem = new Map();
  for (const usage of usages) {
    const key = `${usage.ticketId}:${usage.itemId || usage.materialName || ""}`;
    const list = usagesByTicketItem.get(key) || [];
    list.push(usage);
    usagesByTicketItem.set(key, list);
  }

  // Retur tanpa relasi pemakaian hanya mengurangi bila pemakaian pada tiket
  // dan material yang sama hanya satu, agar tidak salah atribusi.
  for (const entry of unlinkedReturns) {
    const key = `${entry.ticketId}:${entry.itemId}`;
    const list = usagesByTicketItem.get(key) || [];
    if (list.length === 1) {
      returnsByUsage.set(
        list[0].id,
        (returnsByUsage.get(list[0].id) || 0) + quantityValue(entry.quantity)
      );
    }
  }

  const resellerMap = new Map();
  const materialMap = new Map();

  for (const usage of usages) {
    const netQuantity = Math.max(
      quantityValue(usage.quantity) - (returnsByUsage.get(usage.id) || 0),
      0
    );
    const returnedQuantity = Math.min(
      returnsByUsage.get(usage.id) || 0,
      quantityValue(usage.quantity)
    );
    const grossQuantity = quantityValue(usage.quantity);

    const installationReseller = usage.ticket?.installation?.reseller || null;
    const customerReseller = usage.ticket?.customer?.reseller || null;
    const usageReseller = usage.reseller || null;
    const resolvedReseller =
      usageReseller ||
      installationReseller ||
      customerReseller ||
      null;
    const resolvedResellerId =
      usage.resellerId ||
      resolvedReseller?.id ||
      usage.ticket?.installation?.resellerId ||
      usage.ticket?.customer?.resellerId ||
      null;
    const resolvedResellerName =
      usage.reseller?.name ||
      usage.resellerName?.trim() ||
      resolvedReseller?.name ||
      "Tanpa Mitra";
    const resellerKey =
      resolvedResellerId ||
      `name:${String(resolvedResellerName || "").trim().toLowerCase()}`;
    const resellerName = resolvedResellerName;
    const isResellerSource = usage.source === "RESELLER";

    const itemKey =
      usage.itemId ||
      `name:${String(usage.materialName || "").trim().toLowerCase()}`;
    const itemName =
      usage.item?.name ||
      usage.materialName?.trim() ||
      (isResellerSource ? "Material Reseller" : "Material");
    const itemUnit = usage.item?.unit || usage.unit || "unit";
    const itemCode = usage.item?.code || null;
    const categoryName = usage.item?.category?.name || null;

    if (!resellerMap.has(resellerKey)) {
      resellerMap.set(resellerKey, {
        id: resolvedResellerId,
        key: resellerKey,
        name: resellerName,
        ticketIds: new Set(),
        lines: 0,
        officeLines: 0,
        resellerLines: 0,
        items: new Map(),
      });
    }
    const reseller = resellerMap.get(resellerKey);
    reseller.ticketIds.add(usage.ticketId);
    reseller.lines += 1;
    if (isResellerSource) {
      reseller.resellerLines += 1;
    } else {
      reseller.officeLines += 1;
    }

    if (!reseller.items.has(itemKey)) {
      reseller.items.set(itemKey, {
        key: itemKey,
        id: usage.itemId || null,
        code: itemCode,
        name: itemName,
        unit: itemUnit,
        categoryName,
        quantity: 0,
        grossQuantity: 0,
        returnedQuantity: 0,
      });
    }
    const resellerItem = reseller.items.get(itemKey);
    resellerItem.quantity += netQuantity;
    resellerItem.grossQuantity += grossQuantity;
    resellerItem.returnedQuantity += returnedQuantity;

    if (!materialMap.has(itemKey)) {
      materialMap.set(itemKey, {
        key: itemKey,
        id: usage.itemId || null,
        code: itemCode,
        name: itemName,
        unit: itemUnit,
        total: 0,
        grossTotal: 0,
        returnedTotal: 0,
        byReseller: new Map(),
      });
    }
    const material = materialMap.get(itemKey);
    material.total += netQuantity;
    material.grossTotal += grossQuantity;
    material.returnedTotal += returnedQuantity;
    material.byReseller.set(
      resellerKey,
      (material.byReseller.get(resellerKey) || 0) + netQuantity
    );
  }

  const resellers = [...resellerMap.values()]
    .map((reseller) => ({
      id: reseller.id,
      key: reseller.key,
      name: reseller.name,
      ticketCount: reseller.ticketIds.size,
      lineCount: reseller.lines,
      officeLineCount: reseller.officeLines,
      resellerLineCount: reseller.resellerLines,
      items: [...reseller.items.values()]
        .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "id"))
        .map((item) => ({
          ...item,
          quantity: item.quantity,
          quantityLabel: formatQuantity(item.quantity),
          grossLabel: formatQuantity(item.grossQuantity),
          returnedTotal: item.returnedQuantity,
          returnedLabel: formatQuantity(item.returnedQuantity),
        })),
      totalByUnit: buildUnitTotals(reseller.items).map((entry) => {
        let gross = 0;
        let returned = 0;
        for (const item of reseller.items.values()) {
          if (item.unit === entry.unit) {
            gross += item.grossQuantity;
            returned += item.returnedQuantity;
          }
        }
        return {
          ...entry,
          totalLabel: formatQuantity(entry.total),
          grossTotal: gross,
          grossLabel: formatQuantity(gross),
          returnedTotal: returned,
          returnedLabel: formatQuantity(returned),
        };
      }),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "id"));

  const materials = [...materialMap.values()]
    .map((material) => ({
      id: material.id,
      key: material.key,
      code: material.code,
      name: material.name,
      unit: material.unit,
      total: material.total,
      totalLabel: formatQuantity(material.total),
      grossTotal: material.grossTotal,
      grossLabel: formatQuantity(material.grossTotal),
      returnedTotal: material.returnedTotal,
      returnedLabel: formatQuantity(material.returnedTotal),
      byReseller: Object.fromEntries(
        [...material.byReseller.entries()].map(([key, value]) => [
          key,
          formatQuantity(value),
        ])
      ),
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "id"));

  const allTickets = new Set();
  for (const reseller of resellerMap.values()) {
    for (const ticketId of reseller.ticketIds) allTickets.add(ticketId);
  }

  // Total bersih setelah retur menjadi angka utama; gross tetap disertakan
  // agar keuangan bisa menelusuri selisih retur.
  const unitTotals = new Map();
  const grossUnitTotals = new Map();
  const returnedUnitTotals = new Map();
  for (const material of materialMap.values()) {
    unitTotals.set(
      material.unit,
      (unitTotals.get(material.unit) || 0) + material.total
    );
    grossUnitTotals.set(
      material.unit,
      (grossUnitTotals.get(material.unit) || 0) + material.grossTotal
    );
    returnedUnitTotals.set(
      material.unit,
      (returnedUnitTotals.get(material.unit) || 0) + material.returnedTotal
    );
  }

  return {
    periodKey: normalized.periodKey,
    resellers,
    materials,
    resellerColumns: resellers.map(({ key, id, name }) => ({ key, id, name })),
    totals: {
      resellerCount: resellers.length,
      ticketCount: allTickets.size,
      lineCount: resellers.reduce((sum, item) => sum + item.lineCount, 0),
      officeLineCount: resellers.reduce(
        (sum, item) => sum + item.officeLineCount,
        0
      ),
      resellerLineCount: resellers.reduce(
        (sum, item) => sum + item.resellerLineCount,
        0
      ),
      materialCount: materials.length,
      totalByUnit: [...unitTotals.entries()]
        .map(([unit, total]) => ({
          unit,
          total,
          totalLabel: formatQuantity(total),
          grossTotal: grossUnitTotals.get(unit) || 0,
          grossLabel: formatQuantity(grossUnitTotals.get(unit) || 0),
          returnedTotal: returnedUnitTotals.get(unit) || 0,
          returnedLabel: formatQuantity(returnedUnitTotals.get(unit) || 0),
        }))
        .sort((a, b) => a.unit.localeCompare(b.unit, "id")),
    },
  };
}

export async function listRecentMaterialUsage({ periodKey, limit = 10 }) {
  const normalized = buildMaterialUsageWhere({ periodKey });
  const usages = await prisma.ticketMaterialUsage.findMany({
    where: normalized.where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(Number(limit) || 10, 1), 50),
    select: MATERIAL_USAGE_SELECT,
  });

  return usages.map((usage) => ({
    ...serializeMaterialUsage(usage),
    dateLabel: formatDateTime(
      usage.createdAt || usage.deductedAt || usage.ticket.ticketDate
    ),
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
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 10000,
    select: MATERIAL_USAGE_SELECT,
  });

  return usages.map((usage) => {
    const row = serializeMaterialUsage(usage);
    return {
      ...row,
      dateLabel: formatDateTime(
        usage.createdAt || usage.deductedAt || usage.ticket.ticketDate
      ),
    };
  });
}
