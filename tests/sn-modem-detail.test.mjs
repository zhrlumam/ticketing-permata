import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  addTicketMaterial,
  createTicket,
  getTicketDetail,
  removeTicketMaterial,
  updateTicketMaterial,
} from "@/lib/ticket-service";
import { getPeriodKey } from "@/lib/ticket-period";
import { createTicketSchema } from "@/lib/validations/ticket";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

const RUN_ID = `TEST-SN-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  itemIds: [],
  categoryIds: [],
  locationIds: [],
  packageIds: [],
};

test.after(async () => {
  await prisma.inventoryTransaction.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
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
  await prisma.servicePackage.deleteMany({
    where: { id: { in: cleanup.packageIds } },
  });
  await prisma.$disconnect();
});

async function storedSnModem(ticketId) {
  const installation = await prisma.ticketInstallation.findUnique({
    where: { ticketId },
    select: { snModem: true },
  });
  return installation?.snModem || null;
}

test("SN MODEM detail instalasi otomatis dari material modem per tiket", async (t) => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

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

  const location1 = await prisma.stockLocation.create({
    data: { name: `${RUN_ID}-LOCATION-1`, code: `${RUN_ID}-LOC1` },
    select: { id: true },
  });
  cleanup.locationIds.push(location1.id);

  const location2 = await prisma.stockLocation.create({
    data: { name: `${RUN_ID}-LOCATION-2`, code: `${RUN_ID}-LOC2` },
    select: { id: true },
  });
  cleanup.locationIds.push(location2.id);

  await prisma.inventoryBalance.createMany({
    data: [
      { itemId: modemItem.id, locationId: location1.id, quantity: 100 },
      { itemId: modemItem.id, locationId: location2.id, quantity: 100 },
    ],
  });

  let servicePackage = await prisma.servicePackage.findFirst({
    where: { isActive: true },
    select: { id: true },
  });
  if (!servicePackage) {
    servicePackage = await prisma.servicePackage.create({
      data: { name: `${RUN_ID} Paket`, speedMbps: 50, isActive: true },
      select: { id: true },
    });
    cleanup.packageIds.push(servicePackage.id);
  }

  const helpdeskActor = {
    id: creator.id,
    name: "Test Helpdesk",
    roleName: ROLES.HELPDESK,
    permissions: [
      PERMISSIONS.TICKETS_CREATE,
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.INVENTORY_USE_TICKET,
    ],
  };
  const technicianActor = {
    id: creator.id,
    name: "Test Technician",
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.INVENTORY_USE_TICKET,
    ],
  };

  let installationTicketId = null;

  await t.test("buat Instalasi Baru dengan material modem mengisi SN MODEM detail", async () => {
    const parsed = createTicketSchema.parse({
      type: "INSTALASI",
      layanan: "Instalasi Baru",
      customerName: `${RUN_ID} Pelanggan`,
      packageId: servicePackage.id,
      salesName: "Sales Test",
      materialUsages: [
        {
          source: "GUDANG_KANTOR",
          itemId: modemItem.id,
          locationId: location1.id,
          quantity: "1",
          notes: "SN-A001",
        },
      ],
    });

    const created = await createTicket({
      actor: helpdeskActor,
      data: parsed,
      meta: {},
    });
    installationTicketId = created.id;
    cleanup.ticketIds.push(created.id);

    assert.equal(created.installation?.snModem, "SN-A001");
    assert.equal(await storedSnModem(created.id), "SN-A001");
  });

  await t.test("SN berbeda per tiket, termasuk tiket lama tanpa sinkronisasi", async () => {
    const legacy = await prisma.ticket.create({
      data: {
        ticketNumber: `${RUN_ID}-LEGACY`,
        periodKey: getPeriodKey(new Date()),
        type: "INSTALASI",
        status: "PROSES",
        customerName: `${RUN_ID} Pelanggan Lama`,
        createdById: creator.id,
        installation: {
          create: { layanan: "Instalasi Baru", snModem: null },
        },
        materialUsages: {
          create: {
            source: "GUDANG_KANTOR",
            itemId: modemItem.id,
            locationId: location1.id,
            quantity: 1,
            notes: "SN-B002",
            createdById: creator.id,
          },
        },
      },
      select: { id: true },
    });
    cleanup.ticketIds.push(legacy.id);

    const legacyDetail = await getTicketDetail({
      user: helpdeskActor,
      ticketId: legacy.id,
    });
    assert.equal(legacyDetail.installation?.snModem, "SN-B002");

    const firstDetail = await getTicketDetail({
      user: helpdeskActor,
      ticketId: installationTicketId,
    });
    assert.equal(firstDetail.installation?.snModem, "SN-A001");
  });

  await t.test("tambah material modem di detail tiket memperbarui SN MODEM", async () => {
    await prisma.ticket.update({
      where: { id: installationTicketId },
      data: { status: "PROSES" },
    });
    await prisma.ticketAssignment.create({
      data: {
        ticketId: installationTicketId,
        technicianId: creator.id,
        status: "DIAMBIL",
      },
    });

    await addTicketMaterial({
      actor: technicianActor,
      ticketId: installationTicketId,
      items: [
        {
          source: "GUDANG_KANTOR",
          itemId: modemItem.id,
          locationId: location2.id,
          quantity: "1",
          notes: "SN-A777",
        },
      ],
      meta: {},
    });

    const detail = await getTicketDetail({
      user: helpdeskActor,
      ticketId: installationTicketId,
    });
    assert.equal(detail.installation?.snModem, "SN-A001, SN-A777");
    assert.equal(
      await storedSnModem(installationTicketId),
      "SN-A001, SN-A777"
    );
  });

  await t.test("ubah SN material modem memperbarui SN MODEM detail", async () => {
    const usage = await prisma.ticketMaterialUsage.findFirst({
      where: { ticketId: installationTicketId, notes: "SN-A001" },
      select: { id: true },
    });
    assert.ok(usage, "Pemakaian material modem pertama tidak ditemukan.");

    await updateTicketMaterial({
      actor: technicianActor,
      ticketId: installationTicketId,
      usageId: usage.id,
      data: {
        source: "GUDANG_KANTOR",
        itemId: modemItem.id,
        locationId: location1.id,
        quantity: "1",
        notes: "SN-A001X",
      },
      meta: {},
    });

    const detail = await getTicketDetail({
      user: helpdeskActor,
      ticketId: installationTicketId,
    });
    assert.equal(detail.installation?.snModem, "SN-A001X, SN-A777");
  });

  await t.test("hapus material modem mengosongkan SN MODEM detail", async () => {
    const usages = await prisma.ticketMaterialUsage.findMany({
      where: { ticketId: installationTicketId },
      select: { id: true },
    });
    assert.ok(usages.length > 0);

    for (const usage of usages) {
      await removeTicketMaterial({
        actor: technicianActor,
        ticketId: installationTicketId,
        usageId: usage.id,
        meta: {},
      });
    }

    const detail = await getTicketDetail({
      user: helpdeskActor,
      ticketId: installationTicketId,
    });
    assert.equal(detail.installation?.snModem || null, null);
    assert.equal(await storedSnModem(installationTicketId), null);
  });
});
