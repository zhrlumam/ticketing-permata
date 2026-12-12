import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { getCustomerDetailById } from "@/lib/customer-service";
import { getPeriodKey } from "@/lib/ticket-period";

const RUN_ID = `TEST-CUSTMAT-${Date.now()}`;
const cleanup = {
  customerIds: [],
  ticketIds: [],
  itemIds: [],
  categoryIds: [],
  locationIds: [],
};

test.after(async () => {
  await prisma.ticket.deleteMany({
    where: { id: { in: cleanup.ticketIds } },
  });
  await prisma.customer.deleteMany({
    where: { id: { in: cleanup.customerIds } },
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
  await prisma.$disconnect();
});

test("riwayat material pelanggan dari tiket terkait", async () => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

  const category = await prisma.inventoryCategory.create({
    data: { name: `${RUN_ID}-CATEGORY` },
    select: { id: true },
  });
  cleanup.categoryIds.push(category.id);

  const modemItem = await prisma.inventoryItem.create({
    data: {
      name: `${RUN_ID} MODEM UNIT`,
      code: `${RUN_ID}-MODEM`,
      unit: "unit",
      categoryId: category.id,
    },
    select: { id: true },
  });
  cleanup.itemIds.push(modemItem.id);

  const cableItem = await prisma.inventoryItem.create({
    data: {
      name: `${RUN_ID} KABEL`,
      code: `${RUN_ID}-KABEL`,
      unit: "meter",
      categoryId: category.id,
    },
    select: { id: true },
  });
  cleanup.itemIds.push(cableItem.id);

  const location = await prisma.stockLocation.create({
    data: { name: `${RUN_ID}-LOCATION`, code: `${RUN_ID}-LOC` },
    select: { id: true },
  });
  cleanup.locationIds.push(location.id);

  async function createCustomer(name) {
    const customer = await prisma.customer.create({
      data: { name: `${RUN_ID} ${name}` },
      select: { id: true, name: true },
    });
    cleanup.customerIds.push(customer.id);
    return customer;
  }

  const customerA = await createCustomer("Pelanggan A");
  const customerB = await createCustomer("Pelanggan B");
  const customerEmpty = await createCustomer("Pelanggan Kosong");

  const periodKey = getPeriodKey(new Date());
  const ticketA = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-A`,
      periodKey,
      type: "MAINTENANCE",
      status: "DONE",
      customerName: customerA.name,
      customerId: customerA.id,
      createdById: creator.id,
      maintenance: { create: { kendala: "Ganti Modem" } },
      materialUsages: {
        create: [
          {
            source: "GUDANG_KANTOR",
            itemId: modemItem.id,
            locationId: location.id,
            quantity: 1,
            notes: "SN-CUST-001",
            createdById: creator.id,
          },
          {
            source: "GUDANG_KANTOR",
            itemId: cableItem.id,
            locationId: location.id,
            quantity: 12.5,
            createdById: creator.id,
          },
        ],
      },
    },
    select: { id: true, ticketNumber: true },
  });
  cleanup.ticketIds.push(ticketA.id);

  const ticketB = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-B`,
      periodKey,
      type: "MAINTENANCE",
      status: "DONE",
      customerName: customerB.name,
      customerId: customerB.id,
      createdById: creator.id,
      maintenance: { create: { kendala: "LOS" } },
      materialUsages: {
        create: {
          source: "GUDANG_KANTOR",
          itemId: cableItem.id,
          locationId: location.id,
          quantity: 3,
          createdById: creator.id,
        },
      },
    },
    select: { id: true, ticketNumber: true },
  });
  cleanup.ticketIds.push(ticketB.id);

  const detailA = await getCustomerDetailById(customerA.id);
  assert.ok(detailA, "Detail pelanggan A tidak ditemukan.");
  assert.equal(detailA.materialHistoryCount, 2);
  assert.equal(detailA.materialHistory.length, 2);

  const modemUsage = detailA.materialHistory.find(
    (usage) => usage.item?.id === modemItem.id
  );
  assert.ok(modemUsage, "Pemakaian modem pelanggan A tidak ditemukan.");
  assert.equal(modemUsage.item.name, `${RUN_ID} MODEM UNIT`);
  assert.equal(modemUsage.item.code, `${RUN_ID}-MODEM`);
  assert.equal(modemUsage.notes, "SN-CUST-001");
  assert.equal(modemUsage.sourceLabel, "Gudang Kantor");
  assert.equal(modemUsage.location?.name, `${RUN_ID}-LOCATION`);
  assert.equal(modemUsage.ticket?.ticketNumber, ticketA.ticketNumber);
  assert.equal(modemUsage.ticket?.type, "MAINTENANCE");

  const cableUsage = detailA.materialHistory.find(
    (usage) => usage.item?.id === cableItem.id
  );
  assert.ok(cableUsage, "Pemakaian kabel pelanggan A tidak ditemukan.");
  assert.equal(Number(cableUsage.quantity), 12.5);
  assert.equal(cableUsage.item.unit, "meter");

  // Terbaru lebih dulu.
  const createdTimes = detailA.materialHistory.map((usage) =>
    new Date(usage.createdAt).getTime()
  );
  assert.deepEqual(
    createdTimes,
    [...createdTimes].sort((a, b) => b - a)
  );

  const detailB = await getCustomerDetailById(customerB.id);
  assert.equal(detailB.materialHistoryCount, 1);
  assert.equal(detailB.materialHistory[0].ticket?.ticketNumber, ticketB.ticketNumber);

  const detailEmpty = await getCustomerDetailById(customerEmpty.id);
  assert.equal(detailEmpty.materialHistoryCount, 0);
  assert.deepEqual(detailEmpty.materialHistory, []);
});
