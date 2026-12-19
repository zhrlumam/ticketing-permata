import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  createInventoryCategoryWithAudit,
  createInventoryItemWithAudit,
  updateInventoryCategoryWithAudit,
  updateInventoryItemWithAudit,
} from "@/lib/inventory-service";

const RUN_ID = `INV-${Date.now()}`;
const suffix = Date.now().toString().slice(-4);
const CODE_A = `T${suffix}`.slice(0, 5);
const CODE_B = `U${suffix}`.slice(0, 5);
const cleanup = {
  categoryIds: [],
  itemIds: [],
  userIds: [],
};

test.after(async () => {
  await prisma.inventoryBalance.deleteMany({
    where: { itemId: { in: cleanup.itemIds } },
  });
  await prisma.inventoryItem.deleteMany({
    where: { id: { in: cleanup.itemIds } },
  });
  await prisma.inventoryCategory.deleteMany({
    where: { id: { in: cleanup.categoryIds } },
  });
  await prisma.$disconnect();
});

test("master material: kode kategori, kode otomatis, merek, SN, dan minimum stok", async (t) => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user di database untuk pengujian.");
  const actor = { id: user.id, name: "Test Admin" };
  const meta = {};

  const unit = await prisma.materialUnit.findFirst({
    where: { isActive: true },
    select: { name: true },
  });
  assert.ok(unit, "Butuh minimal satu satuan material aktif.");

  const categoryA = await createInventoryCategoryWithAudit({
    actor,
    data: { code: CODE_A, name: `${RUN_ID}-Kategori A`, description: null },
    meta,
  });
  cleanup.categoryIds.push(categoryA.id);
  assert.equal(categoryA.code, CODE_A);

  const categoryB = await createInventoryCategoryWithAudit({
    actor,
    data: { code: CODE_B, name: `${RUN_ID}-Kategori B`, description: null },
    meta,
  });
  cleanup.categoryIds.push(categoryB.id);

  await t.test("kode kategori duplikat ditolak", async () => {
    await assert.rejects(
      createInventoryCategoryWithAudit({
        actor,
        data: { code: CODE_A, name: `${RUN_ID}-Duplikat`, description: null },
        meta,
      }),
      (error) => error.statusCode === 409
    );
  });

  const item = await createInventoryItemWithAudit({
    actor,
    data: {
      name: `${RUN_ID}-Kabel`,
      brand: "FiberHome / Dropcore",
      serialNumber: "SN-TEST-001",
      minimumStock: "12.5",
      categoryId: categoryA.id,
      unit: unit.name,
      description: null,
    },
    meta,
  });
  cleanup.itemIds.push(item.id);

  assert.equal(item.code, `${CODE_A}-0001`);
  assert.equal(item.categoryCode, CODE_A);
  assert.equal(item.brand, "FiberHome / Dropcore");
  assert.equal(item.serialNumber, "SN-TEST-001");
  assert.equal(item.minimumStock, "12.5");

  await t.test("kode material berikutnya melanjutkan urutan kategori", async () => {
    const second = await createInventoryItemWithAudit({
      actor,
      data: {
        name: `${RUN_ID}-Konektor`,
        brand: null,
        serialNumber: null,
        minimumStock: "3",
        categoryId: categoryA.id,
        unit: unit.name,
        description: null,
      },
      meta,
    });
    cleanup.itemIds.push(second.id);
    assert.equal(second.code, `${CODE_A}-0002`);
  });

  await t.test("ganti kategori menghasilkan kode dengan prefix kategori baru", async () => {
    const updated = await updateInventoryItemWithAudit({
      actor,
      itemId: item.id,
      data: {
        name: `${RUN_ID}-Kabel`,
        brand: "FiberHome / Dropcore",
        serialNumber: "SN-TEST-001",
        minimumStock: "15",
        categoryId: categoryB.id,
        unit: unit.name,
        description: null,
        isActive: true,
      },
      meta,
    });
    assert.equal(updated.code, `${CODE_B}-0001`);
    assert.equal(updated.minimumStock, "15");
    assert.equal(updated.categoryCode, CODE_B);
  });

  await t.test("ubah kode kategori memperbarui prefix kode material", async () => {
    const newCode = `V${suffix}`.slice(0, 5);
    await updateInventoryCategoryWithAudit({
      actor,
      categoryId: categoryB.id,
      data: { code: newCode, name: `${RUN_ID}-Kategori B`, description: null },
      meta,
    });

    const updatedItem = await prisma.inventoryItem.findUnique({
      where: { id: item.id },
      select: { code: true },
    });
    assert.equal(updatedItem.code, `${newCode}-0001`);
  });
});
