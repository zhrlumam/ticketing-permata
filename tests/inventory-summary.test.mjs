import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { listInventoryItems } from "@/lib/inventory-service";

test.after(async () => {
  await prisma.$disconnect();
});

test("summary kartu statistik inventaris tercatat dari database", async () => {
  const result = await listInventoryItems({ page: 1, limit: 5 });
  const { summary } = result;

  const [totalItems, activeItems, locationsCount, lowCandidates] =
    await Promise.all([
      prisma.inventoryItem.count(),
      prisma.inventoryItem.count({ where: { isActive: true } }),
      prisma.stockLocation.count({ where: { isActive: true } }),
      prisma.inventoryItem.findMany({
        where: { isActive: true, minimumStock: { gt: 0 } },
        select: {
          minimumStock: true,
          balances: { select: { quantity: true, safetyStock: true } },
        },
      }),
    ]);

  const lowStockCount = lowCandidates.filter((item) => {
    if (!item.balances || item.balances.length === 0) return true;
    const minimumStock = Number(item.minimumStock);
    return item.balances.some((balance) => {
      const threshold = Math.max(Number(balance.safetyStock), minimumStock);
      return threshold > 0 && Number(balance.quantity) <= threshold;
    });
  }).length;

  // Keempat kartu di /dashboard/inventory membaca field berikut.
  assert.equal(summary.totalItems, totalItems);
  assert.equal(summary.activeItems, activeItems);
  assert.equal(summary.locationsCount, locationsCount);
  assert.equal(summary.lowStockCount, lowStockCount);

  // Kompatibilitas kunci lama tetap ada.
  assert.equal(summary.total, totalItems);
  assert.equal(summary.active, activeItems);

  for (const key of ["totalItems", "activeItems", "locationsCount", "lowStockCount"]) {
    assert.equal(typeof summary[key], "number", `${key} harus berupa angka`);
    assert.ok(summary[key] >= 0, `${key} tidak boleh negatif`);
  }

  const activeResult = await listInventoryItems({
    status: "active",
    page: 1,
    limit: 5,
  });
  assert.equal(activeResult.pagination.total, activeItems);
  for (const item of activeResult.items) {
    assert.equal(item.isActive, true);
  }

  const inactiveTotal = await prisma.inventoryItem.count({
    where: { isActive: false },
  });
  const inactiveResult = await listInventoryItems({
    status: "inactive",
    page: 1,
    limit: 5,
  });
  assert.equal(inactiveResult.pagination.total, inactiveTotal);
  for (const item of inactiveResult.items) {
    assert.equal(item.isActive, false);
  }

  // Filter "Stok Menipis" hanya mengembalikan material dengan stok menipis
  // dan jumlahnya sama dengan kartu statistik.
  const lowStockResult = await listInventoryItems({
    lowStock: true,
    page: 1,
    limit: 50,
  });
  assert.equal(lowStockResult.pagination.total, lowStockCount);
  for (const item of lowStockResult.items) {
    assert.equal(item.isActive, true);
    assert.ok(Number(item.minimumStock) > 0);
    assert.ok(
      item.balances.length === 0 ||
        item.balances.some(
          (balance) =>
            Number(balance.quantity) <=
            Math.max(Number(balance.safetyStock), Number(item.minimumStock))
        ),
      `${item.name} tidak boleh muncul pada filter stok menipis`
    );
  }

  // Filter tetap bisa digabung dengan pencarian/filter lain.
  const lowStockActive = await listInventoryItems({
    lowStock: true,
    status: "active",
    page: 1,
    limit: 50,
  });
  assert.equal(lowStockActive.pagination.total, lowStockCount);
  const lowStockInactive = await listInventoryItems({
    lowStock: true,
    status: "inactive",
    page: 1,
    limit: 50,
  });
  assert.equal(lowStockInactive.pagination.total, 0);
});
