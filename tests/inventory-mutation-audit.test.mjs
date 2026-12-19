import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  createInventoryCategoryWithAudit,
  createInventoryItemWithAudit,
  createStockLocationWithAudit,
  listInventoryTransactions,
  mutateStockWithAudit,
} from "@/lib/inventory-service";

const RUN_ID = `MUT-${Date.now()}`;
const suffix = Date.now().toString().slice(-4);
const cleanup = { categoryIds: [], itemIds: [], locationIds: [], transactionIds: [] };

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [{ entityId: { in: cleanup.transactionIds } }, { entityId: { in: cleanup.itemIds } }],
    },
  });
  await prisma.inventoryTransaction.deleteMany({ where: { itemId: { in: cleanup.itemIds } } });
  await prisma.inventoryBalance.deleteMany({ where: { itemId: { in: cleanup.itemIds } } });
  await prisma.inventoryItem.deleteMany({ where: { id: { in: cleanup.itemIds } } });
  await prisma.stockLocation.deleteMany({ where: { id: { in: cleanup.locationIds } } });
  await prisma.inventoryCategory.deleteMany({ where: { id: { in: cleanup.categoryIds } } });
  await prisma.$disconnect();
});

test("mutasi stok DIREKTUR KEUANGAN: masuk, keluar, penyesuaian, dan audit trail lengkap", async () => {
  const user = await prisma.user.findFirst({ select: { id: true, name: true } });
  assert.ok(user, "Butuh minimal satu user di database untuk pengujian.");
  const actor = { id: user.id, name: user.name };
  const meta = {};

  const unit = await prisma.materialUnit.findFirst({
    where: { isActive: true },
    select: { name: true },
  });
  assert.ok(unit, "Butuh minimal satu satuan material aktif.");

  const category = await createInventoryCategoryWithAudit({
    actor,
    data: { code: `M${suffix}`.slice(0, 5), name: `${RUN_ID}-Kategori`, description: null },
    meta,
  });
  cleanup.categoryIds.push(category.id);

  const item = await createInventoryItemWithAudit({
    actor,
    data: {
      name: `${RUN_ID}-Material`,
      brand: null,
      serialNumber: null,
      minimumStock: "1",
      categoryId: category.id,
      unit: unit.name,
      description: null,
    },
    meta,
  });
  cleanup.itemIds.push(item.id);

  const location = await createStockLocationWithAudit({
    actor,
    data: { code: `G${suffix}`, name: `${RUN_ID}-Gudang`, type: "KANTOR" },
    meta,
  });
  cleanup.locationIds.push(location.id);

  const masuk = await mutateStockWithAudit({
    actor,
    data: {
      itemId: item.id,
      type: "STOK_MASUK",
      quantity: "10",
      toLocationId: location.id,
      referenceNumber: `${RUN_ID}-REF-IN`,
      notes: "Pembelian awal",
    },
    meta,
  });
  cleanup.transactionIds.push(masuk.id);
  assert.equal(masuk.createdBy?.name, user.name);

  const keluar = await mutateStockWithAudit({
    actor,
    data: {
      itemId: item.id,
      type: "STOK_KELUAR",
      quantity: "3",
      fromLocationId: location.id,
      notes: "Dipakai instalasi",
    },
    meta,
  });
  cleanup.transactionIds.push(keluar.id);

  const penyesuaian = await mutateStockWithAudit({
    actor,
    data: {
      itemId: item.id,
      type: "PENYESUAIAN_MASUK",
      quantity: "2",
      toLocationId: location.id,
      notes: "Hasil opname",
    },
    meta,
  });
  cleanup.transactionIds.push(penyesuaian.id);

  // Audit trail: setiap mutasi wajib tercatat dengan jenis, jumlah, gudang, dan keterangan.
  const audits = await prisma.auditLog.findMany({
    where: { action: "INVENTORY_STOCK_MUTATED", entityId: { in: cleanup.transactionIds } },
  });
  assert.equal(audits.length, 3);
  for (const audit of audits) {
    assert.equal(audit.userId, user.id);
    assert.ok(audit.createdAt, "audit wajib memiliki tanggal");
    assert.ok(audit.newData?.type, "audit wajib memiliki jenis transaksi");
    assert.ok(audit.newData?.quantity, "audit wajib memiliki jumlah");
    assert.ok(
      audit.newData?.fromLocationId || audit.newData?.toLocationId,
      "audit wajib memiliki gudang asal/tujuan"
    );
    assert.ok(audit.newData?.notes, "audit wajib memiliki keterangan");
  }

  // Riwayat mutasi dapat difilter per material dan gudang, serta menampilkan pengguna.
  const filtered = await listInventoryTransactions({
    itemId: item.id,
    locationId: location.id,
    limit: 10,
  });
  assert.equal(filtered.items.length, 3);
  assert.ok(filtered.items.every((trx) => trx.createdBy?.name === user.name));
  assert.ok(filtered.items.every((trx) => trx.createdAt));

  const balance = await prisma.inventoryBalance.findUnique({
    where: { itemId_locationId: { itemId: item.id, locationId: location.id } },
  });
  assert.equal(Number(balance.quantity), 9); // 10 - 3 + 2
});
