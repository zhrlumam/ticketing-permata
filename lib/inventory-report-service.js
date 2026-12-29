import { prisma } from "@/lib/prisma";
import {
  INVENTORY_TRANSACTION_LABELS,
  INVENTORY_TRANSACTION_TYPES,
} from "@/lib/inventory-constants";
import {
  isLowStockInventoryItem,
  listInventoryItems,
  listInventoryTransactions,
} from "@/lib/inventory-service";

export const INVENTORY_REPORT_PAGE_SIZE = 10;
const EXPORT_ROW_LIMIT = 10000;

function toQuantity(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function formatQuantity(value) {
  const number = toQuantity(value);
  if (Number.isInteger(number)) return String(number);
  return number.toFixed(3).replace(/\.?0+$/, "");
}

function buildItemSearchWhere(search) {
  const term = String(search || "").trim();
  if (!term) return {};
  return {
    OR: [
      { name: { contains: term, mode: "insensitive" } },
      { code: { contains: term, mode: "insensitive" } },
      { brand: { contains: term, mode: "insensitive" } },
      { serialNumber: { contains: term, mode: "insensitive" } },
      {
        category: {
          is: {
            OR: [
              { code: { contains: term, mode: "insensitive" } },
              { name: { contains: term, mode: "insensitive" } },
            ],
          },
        },
      },
    ],
  };
}

function normalizeTransactionType(type) {
  const value = String(type || "").trim();
  return INVENTORY_TRANSACTION_TYPES.includes(value) ? value : "all";
}

function buildTransactionWhere({ search, type }) {
  const normalizedType = normalizeTransactionType(type);
  const conditions = [];
  if (normalizedType !== "all") {
    conditions.push({ type: normalizedType });
  }
  const term = String(search || "").trim();
  if (term) {
    conditions.push({
      OR: [
        { item: { name: { contains: term, mode: "insensitive" } } },
        { item: { code: { contains: term, mode: "insensitive" } } },
        { referenceNumber: { contains: term, mode: "insensitive" } },
        { notes: { contains: term, mode: "insensitive" } },
      ],
    });
  }
  return conditions.length > 0 ? { AND: conditions } : {};
}

/**
 * Ringkasan analisis laporan persediaan: komposisi status material,
 * sebaran kategori/satuan/gudang, material stok menipis, dan jenis transaksi.
 */
export async function getInventoryReportSummary({
  search = "",
  type = "all",
} = {}) {
  const [items, transactionGroups] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: buildItemSearchWhere(search),
      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        isActive: true,
        minimumStock: true,
        category: { select: { name: true } },
        balances: {
          select: {
            quantity: true,
            safetyStock: true,
            location: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.inventoryTransaction.groupBy({
      by: ["type"],
      where: buildTransactionWhere({ search, type }),
      _count: { _all: true },
    }),
  ]);

  const categoryMap = new Map();
  const unitMap = new Map();
  const locationMap = new Map();
  const lowStockItems = [];
  let activeCount = 0;
  let inactiveCount = 0;

  for (const item of items) {
    if (item.isActive) activeCount += 1;
    else inactiveCount += 1;

    const categoryName = item.category?.name || "Tanpa Kategori";
    categoryMap.set(categoryName, (categoryMap.get(categoryName) || 0) + 1);

    const unitName = String(item.unit || "-").toUpperCase();
    const unitEntry = unitMap.get(unitName) || {
      key: unitName,
      name: unitName,
      itemCount: 0,
      totalStock: 0,
    };
    unitEntry.itemCount += 1;

    let totalStock = 0;
    const locationsWithStock = new Set();
    for (const balance of item.balances || []) {
      const quantity = toQuantity(balance.quantity);
      totalStock += quantity;
      if (quantity > 0) {
        const balanceLocation = balance.location?.name || "Tanpa Gudang";
        locationsWithStock.add(balanceLocation);
        locationMap.set(balanceLocation, (locationMap.get(balanceLocation) || 0) + 1);
      }
    }
    unitEntry.totalStock += totalStock;
    unitMap.set(unitName, unitEntry);

    if (isLowStockInventoryItem(item)) {
      lowStockItems.push({
        id: item.id,
        code: item.code,
        name: item.name,
        unit: unitName,
        totalStock,
        totalStockLabel: formatQuantity(totalStock),
        minimumStock: toQuantity(item.minimumStock),
        minimumStockLabel: formatQuantity(item.minimumStock),
      });
    }
  }

  const categories = [...categoryMap.entries()]
    .map(([name, count]) => ({ key: name, name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));

  const units = [...unitMap.values()]
    .map((entry) => ({
      key: entry.key,
      name: entry.name,
      count: entry.itemCount,
      totalStock: entry.totalStock,
      totalStockLabel: formatQuantity(entry.totalStock),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));

  const locations = [...locationMap.entries()]
    .map(([name, count]) => ({ key: name, name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));

  const sortedLowStock = [...lowStockItems].sort(
    (a, b) => a.totalStock - b.totalStock || a.name.localeCompare(b.name, "id")
  );

  const transactionCountByType = new Map(
    transactionGroups.map((group) => [group.type, group._count?._all ?? 0])
  );
  const transactionTypes = INVENTORY_TRANSACTION_TYPES.map((key) => ({
    key,
    name: INVENTORY_TRANSACTION_LABELS[key] || key,
    count: transactionCountByType.get(key) || 0,
  }));
  const transactionTotal = transactionTypes.reduce(
    (sum, entry) => sum + entry.count,
    0
  );

  return {
    totalItems: items.length,
    activeItems: activeCount,
    inactiveItems: inactiveCount,
    lowStockCount: sortedLowStock.length,
    locationsCount: locations.length,
    categories,
    units,
    locations,
    lowStockItems: sortedLowStock.slice(0, 8),
    transactionTypes,
    transactionTotal,
  };
}

/**
 * Laporan persediaan material: satu baris per material yang memiliki
 * saldo, dengan total stok dan rincian stok per gudang.
 */
export async function listInventoryStockReport({
  search = "",
  page = 1,
  limit = INVENTORY_REPORT_PAGE_SIZE,
}) {
  const result = await listInventoryItems({ search, page, limit });
  return {
    items: result.items.map((item) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      brand: item.brand,
      serialNumber: item.serialNumber,
      unit: item.unit,
      minimumStock: item.minimumStock,
      description: item.description,
      categoryCode: item.categoryCode,
      categoryName: item.categoryName,
      totalStock: item.totalStock,
      balances: item.balances,
      isActive: item.isActive,
    })),
    pagination: result.pagination,
  };
}

/**
 * Riwayat transaksi stok: sama seperti Mutasi & Riwayat Stok,
 * dengan data lengkap (jenis, jumlah, asal, tujuan, pengguna, catatan).
 */
export async function listInventoryTransactionReport({
  search = "",
  type = "all",
  page = 1,
  limit = 15,
}) {
  return listInventoryTransactions({
    search,
    type: normalizeTransactionType(type),
    page,
    limit,
  });
}

export async function getInventoryStockExportRows({
  search = "",
} = {}) {
  const result = await listInventoryItems({
    search,
    page: 1,
    limit: EXPORT_ROW_LIMIT,
  });
  return result.items;
}

export async function getInventoryTransactionExportRows({
  search = "",
  type = "all",
} = {}) {
  const result = await listInventoryTransactions({
    search,
    type: normalizeTransactionType(type),
    page: 1,
    limit: EXPORT_ROW_LIMIT,
  });
  return result.items;
}
