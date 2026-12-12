import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  addTicketMaterial,
  addTicketMaterialReturn,
  getTicketDetail,
  removeTicketMaterialReturn,
} from "@/lib/ticket-service";
import { getPeriodKey } from "@/lib/ticket-period";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

const RUN_ID = `TEST-RETURN-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  itemIds: [],
  categoryIds: [],
  locationIds: [],
  resellerIds: [],
};

async function stockOf(itemId, locationId) {
  const balance = await prisma.inventoryBalance.findUnique({
    where: { itemId_locationId: { itemId, locationId } },
    select: { quantity: true },
  });
  return Number(balance?.quantity ?? 0);
}

test.after(async () => {
  await prisma.inventoryTransaction.deleteMany({
    where: {
      OR: [
        { ticketId: { in: cleanup.ticketIds } },
        { itemId: { in: cleanup.itemIds } },
      ],
    },
  });
  await prisma.notification.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
  });
  await prisma.ticket.deleteMany({
    where: { id: { in: cleanup.ticketIds } },
  });
  await prisma.inventoryBalance.deleteMany({
    where: { itemId: { in: cleanup.itemIds } },
  });
  await prisma.inventoryItem.deleteMany({
    where: { id: { in: cleanup.itemIds } },
  });
  await prisma.inventoryCategory.deleteMany({
    where: { id: { in: cleanup.categoryIds } },
  });
  await prisma.stockLocation.deleteMany({
    where: { id: { in: cleanup.locationIds } },
  });
  await prisma.reseller.deleteMany({
    where: { id: { in: cleanup.resellerIds } },
  });
  await prisma.$disconnect();
});

test("pengembalian material tiket ke gudang kantor", async (t) => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

  const technician = {
    id: creator.id,
    name: "Test Technician",
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.INVENTORY_USE_TICKET,
    ],
  };

  const modemCategory = await prisma.inventoryCategory.create({
    data: { name: `${RUN_ID}-MODEM-CATEGORY` },
    select: { id: true },
  });
  cleanup.categoryIds.push(modemCategory.id);

  const modemItem = await prisma.inventoryItem.create({
    data: {
      name: `${RUN_ID} MODEM UNIT`,
      code: `${RUN_ID}-MODEM`,
      unit: "unit",
      categoryId: modemCategory.id,
    },
    select: { id: true },
  });
  cleanup.itemIds.push(modemItem.id);

  const probeCategory = await prisma.inventoryCategory.create({
    data: { name: `${RUN_ID}-PROBE-CATEGORY` },
    select: { id: true },
  });
  cleanup.categoryIds.push(probeCategory.id);

  const probeItem = await prisma.inventoryItem.create({
    data: {
      name: `${RUN_ID} PROBE UNIT`,
      code: `${RUN_ID}-PROBE`,
      unit: "pcs",
      categoryId: probeCategory.id,
    },
    select: { id: true },
  });
  cleanup.itemIds.push(probeItem.id);

  const location = await prisma.stockLocation.create({
    data: { name: `${RUN_ID}-LOCATION`, code: `${RUN_ID}-LOC` },
    select: { id: true },
  });
  cleanup.locationIds.push(location.id);

  const reseller = await prisma.reseller.create({
    data: { name: `${RUN_ID}-RESELLER` },
    select: { id: true },
  });
  cleanup.resellerIds.push(reseller.id);

  const resellerLocation = await prisma.stockLocation.create({
    data: {
      name: `${RUN_ID}-RESELLER-LOCATION`,
      code: `${RUN_ID}-RLOC`,
      type: "RESELLER",
      resellerId: reseller.id,
    },
    select: { id: true },
  });
  cleanup.locationIds.push(resellerLocation.id);

  await prisma.inventoryBalance.createMany({
    data: [
      { itemId: modemItem.id, locationId: location.id, quantity: 10 },
      { itemId: probeItem.id, locationId: location.id, quantity: 1 },
    ],
  });

  async function createMaintenanceTicket({ status, withAssignment }) {
    const ticket = await prisma.ticket.create({
      data: {
        ticketNumber: `${RUN_ID}-${status}-${Math.random().toString(36).slice(2, 8)}`,
        periodKey: getPeriodKey(new Date()),
        type: "MAINTENANCE",
        status,
        customerName: "Test Customer Return",
        createdById: creator.id,
        maintenance: { create: { kendala: "Ganti Modem" } },
        ...(withAssignment
          ? {
              assignments: {
                create: {
                  technicianId: creator.id,
                  status: "DIAMBIL",
                },
              },
            }
          : {}),
      },
      select: { id: true, ticketNumber: true },
    });
    cleanup.ticketIds.push(ticket.id);
    return ticket;
  }

  const ticket = await createMaintenanceTicket({
    status: "PROSES",
    withAssignment: true,
  });

  let modemReturnId = null;

  await t.test("modem yang dikembalikan wajib SN sejumlah unit", async () => {
    await assert.rejects(
      addTicketMaterialReturn({
        actor: technician,
        ticketId: ticket.id,
        itemId: modemItem.id,
        locationId: location.id,
        quantity: "2",
        notes: "SN-LAMA-SATU",
        meta: {},
      }),
      (error) => error.statusCode === 400
    );
    assert.equal(await stockOf(modemItem.id, location.id), 10);
  });

  await t.test("pengembalian modem lama menambah stok gudang dan tercatat di detail", async () => {
    const usageResult = await addTicketMaterial({
      actor: technician,
      ticketId: ticket.id,
      items: [
        {
          source: "GUDANG_KANTOR",
          itemId: modemItem.id,
          locationId: location.id,
          quantity: "1",
          notes: "SN-BARU-1",
        },
      ],
      meta: {},
    });
    const sourceUsage = usageResult.materialUsages.find(
      (usage) => usage.notes === "SN-BARU-1"
    );
    assert.ok(sourceUsage, "Pemakaian modem baru tidak ditemukan.");

    const detailAfterReturn = await addTicketMaterialReturn({
      actor: technician,
      ticketId: ticket.id,
      itemId: modemItem.id,
      locationId: location.id,
      sourceUsageId: sourceUsage.id,
      quantity: "2",
      notes: "SN-LAMA-1, SN-LAMA-2",
      meta: {},
    });

    assert.equal(detailAfterReturn.materialReturns.length, 1);
    const materialReturn = detailAfterReturn.materialReturns[0];
    modemReturnId = materialReturn.id;
    assert.equal(materialReturn.sourceUsageId, sourceUsage.id);
    assert.deepEqual(materialReturn.serialNumbers, [
      "SN-LAMA-1",
      "SN-LAMA-2",
    ]);
    assert.equal(materialReturn.location?.id, location.id);
    assert.ok(materialReturn.inventoryTransactionId);

    assert.equal(await stockOf(modemItem.id, location.id), 12);

    const transaction = await prisma.inventoryTransaction.findUnique({
      where: { id: materialReturn.inventoryTransactionId },
      select: { type: true, quantity: true, ticketId: true, toLocationId: true },
    });
    assert.equal(transaction.type, "STOK_MASUK");
    assert.equal(Number(transaction.quantity), 2);
    assert.equal(transaction.ticketId, ticket.id);
    assert.equal(transaction.toLocationId, location.id);
  });

  await t.test("pengembalian material non-modem mencatat kondisi dan stok desimal", async () => {
    const detail = await addTicketMaterialReturn({
      actor: technician,
      ticketId: ticket.id,
      itemId: probeItem.id,
      locationId: location.id,
      quantity: "2.5",
      notes: "kondisi baik",
      meta: {},
    });

    const probeReturn = detail.materialReturns.find(
      (materialReturn) => materialReturn.itemId === probeItem.id
    );
    assert.ok(probeReturn, "Pengembalian probe tidak ditemukan.");
    assert.equal(Number(probeReturn.quantity), 2.5);
    assert.equal(probeReturn.notes, "kondisi baik");
    assert.equal(await stockOf(probeItem.id, location.id), 3.5);
  });

  await t.test("pengembalian ke gudang reseller ditolak", async () => {
    await assert.rejects(
      addTicketMaterialReturn({
        actor: technician,
        ticketId: ticket.id,
        itemId: modemItem.id,
        locationId: resellerLocation.id,
        quantity: "1",
        notes: "SN-LAMA-3",
        meta: {},
      }),
      (error) => error.statusCode === 400
    );
  });

  await t.test("pengembalian pada tiket BARU ditolak", async () => {
    const baruTicket = await createMaintenanceTicket({
      status: "BARU",
      withAssignment: false,
    });

    await assert.rejects(
      addTicketMaterialReturn({
        actor: technician,
        ticketId: baruTicket.id,
        itemId: modemItem.id,
        locationId: location.id,
        quantity: "1",
        notes: "SN-LAMA-9",
        meta: {},
      }),
      (error) => error.statusCode === 409
    );
  });

  await t.test("membatalkan pengembalian modem mengembalikan saldo gudang", async () => {
    const detail = await removeTicketMaterialReturn({
      actor: technician,
      ticketId: ticket.id,
      returnId: modemReturnId,
      meta: {},
    });

    assert.equal(
      detail.materialReturns.some(
        (materialReturn) => materialReturn.id === modemReturnId
      ),
      false
    );
    assert.equal(await stockOf(modemItem.id, location.id), 10);

    const reversal = await prisma.inventoryTransaction.findFirst({
      where: { ticketId: ticket.id, type: "PENYESUAIAN_KELUAR" },
      select: { quantity: true },
    });
    assert.ok(reversal, "Transaksi pembalik pengembalian tidak ditemukan.");
    assert.equal(Number(reversal.quantity), 2);
  });
});
