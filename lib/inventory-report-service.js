import { listInventoryItems, listInventoryTransactions } from "@/lib/inventory-service";

export const INVENTORY_REPORT_PAGE_SIZE = 10;
const EXPORT_ROW_LIMIT = 10000;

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
  return listInventoryTransactions({ search, type, page, limit });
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
    type,
    page: 1,
    limit: EXPORT_ROW_LIMIT,
  });
  return result.items;
}
