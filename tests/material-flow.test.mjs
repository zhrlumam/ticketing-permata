import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  addTicketMaterial,
  completeTicket,
  removeTicketMaterial,
  updateTicketMaterial,
  verifyTicket,
} from "@/lib/ticket-service";
import { getPeriodKey } from "@/lib/ticket-period";
import {
  PERMISSIONS,
  ROLES,
} from "@/lib/rbac-constants";
import { ensureCompletionPrerequisites } from "./helpers/complete-ticket-fixtures.mjs";

const RUN_ID = `TEST-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  itemIds: [],
  categoryIds: [],
  locationIds: [],
  partnerIds: [],
  resellerIds: [],
  userIds: [],
};

function technicianActor(userId) {
  return {
    id: userId,
    name: "Test Technician",
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_COMPLETE,
      PERMISSIONS.INVENTORY_USE_TICKET,
    ],
  };
}

function superAdminActor(userId) {
  return {
    id: userId,
    name: "Test Super Admin",
    roleName: ROLES.SUPER_ADMIN,
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.INVENTORY_USE_TICKET,
    ],
  };
}

async function createTicketFixture({ withAssignment }) {
  const periodKey = getPeriodKey(new Date());
  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-${Math.random().toString(36).slice(2, 8)}`,
      periodKey,
      type: "LAPORAN_KHUSUS",
      status: "PROSES",
      customerName: "Test Customer",
      createdById: cleanup.userIds[0],
    },
    select: { id: true, ticketNumber: true },
  });
  cleanup.ticketIds.push(ticket.id);
  await ensureCompletionPrerequisites(ticket.id, cleanup.userIds[0]);

  if (withAssignment) {
    await prisma.ticketAssignment.create({
      data: {
        ticketId: ticket.id,
        technicianId: cleanup.userIds[0],
        status: "DIAMBIL",
        acceptedAt: new Date(),
      },
    });
  }

  return ticket;
}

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
  await prisma.partner.deleteMany({
    where: { id: { in: cleanup.partnerIds } },
  });
  await prisma.reseller.deleteMany({
    where: { id: { in: cleanup.resellerIds } },
  });
  await prisma.$disconnect();
});

test("material source, stock deduction, correction, and no-material flow", async (t) => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user di database untuk pengujian.");
  cleanup.userIds.push(user.id);

  const category = await prisma.inventoryCategory.create({
    data: { name: `${RUN_ID}-CATEGORY` },
    select: { id: true },
  });
  cleanup.categoryIds.push(category.id);

  const location = await prisma.stockLocation.create({
    data: { name: `${RUN_ID}-LOCATION`, code: `${RUN_ID}-LOC` },
    select: { id: true },
  });
  cleanup.locationIds.push(location.id);

  const item = await prisma.inventoryItem.create({
    data: {
      name: `${RUN_ID}-ITEM`,
      code: `${RUN_ID}-ITEM`,
      unit: "pcs",
      categoryId: category.id,
    },
    select: { id: true },
  });
  cleanup.itemIds.push(item.id);

  const reseller = await prisma.reseller.create({
    data: { name: `${RUN_ID}-RESELLER` },
    select: { id: true, name: true },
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

  await prisma.inventoryBalance.create({
    data: { itemId: item.id, locationId: location.id, quantity: 100 },
  });

  const technician = technicianActor(user.id);
  const superAdmin = superAdminActor(user.id);

  await t.test("material di PROSES belum mengurangi stok", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });
    t.diagnostic(`ticket ${ticket.id}`);

    await addTicketMaterial({
      actor: technician,
      ticketId: ticket.id,
      items: [
        {
          source: "GUDANG_KANTOR",
          itemId: item.id,
          locationId: location.id,
          quantity: "5",
        },
      ],
    });

    assert.equal(await stockOf(item.id, location.id), 100);

    const usage = await prisma.ticketMaterialUsage.findFirst({
      where: { ticketId: ticket.id },
      select: { id: true, deductedAt: true, source: true },
    });
    assert.equal(usage.source, "GUDANG_KANTOR");
    assert.equal(usage.deductedAt, null);

    t.diagnostic(`WORK_TICKET_ID=${ticket.id}`);
    t.diagnostic(`WORK_USAGE_ID=${usage.id}`);
    globalThis.__workTicketId = ticket.id;
    globalThis.__workUsageId = usage.id;
  });

  await t.test("pengajuan tidak memotong stok; verifikasi gagal jika stok tidak mencukupi", async () => {
    const ticketId = globalThis.__workTicketId;
    await prisma.inventoryBalance.update({
      where: {
        itemId_locationId: { itemId: item.id, locationId: location.id },
      },
      data: { quantity: 2 },
    });

    const submitted = await completeTicket({
      actor: technician,
      ticketId,
      latitude: -6.2,
      longitude: 106.8,
    });
    assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
    assert.equal(await stockOf(item.id, location.id), 2);

    await assert.rejects(
      verifyTicket({
        actor: superAdmin,
        ticketId,
      }),
      (error) => error.statusCode === 409
    );

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { status: true },
    });
    assert.equal(ticket.status, "MENUNGGU_VERIFIKASI");
    assert.equal(await stockOf(item.id, location.id), 2);

    await prisma.inventoryBalance.update({
      where: {
        itemId_locationId: { itemId: item.id, locationId: location.id },
      },
      data: { quantity: 100 },
    });
  });

  await t.test("verifikasi DONE mengurangi stok tepat sekali dan idempoten", async () => {
    const ticketId = globalThis.__workTicketId;

    const verified = await verifyTicket({
      actor: superAdmin,
      ticketId,
    });
    assert.equal(verified.status, "DONE");

    assert.equal(await stockOf(item.id, location.id), 95);

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { status: true },
    });
    assert.equal(ticket.status, "DONE");

    const transactions = await prisma.inventoryTransaction.findMany({
      where: { ticketId, type: "PEMAKAIAN_TIKET" },
      select: { quantity: true },
    });
    assert.equal(transactions.length, 1);
    assert.equal(Number(transactions[0].quantity), 5);

    await assert.rejects(
      verifyTicket({
        actor: superAdmin,
        ticketId,
      }),
      (error) => error.statusCode === 409
    );

    assert.equal(await stockOf(item.id, location.id), 95);
  });

  await t.test("tiket DONE ditutup buku sehingga material tidak dapat diubah siapa pun", async () => {
    await assert.rejects(
      updateTicketMaterial({
        actor: technician,
        ticketId: globalThis.__workTicketId,
        usageId: globalThis.__workUsageId,
        data: {
          source: "GUDANG_KANTOR",
          itemId: item.id,
          locationId: location.id,
          quantity: "8",
        },
        reason: "test",
      }),
      (error) => error.statusCode === 409
    );

    await assert.rejects(
      updateTicketMaterial({
        actor: superAdmin,
        ticketId: globalThis.__workTicketId,
        usageId: globalThis.__workUsageId,
        data: {
          source: "GUDANG_KANTOR",
          itemId: item.id,
          locationId: location.id,
          quantity: "8",
          notes: "koreksi pengujian",
        },
        reason: "salah input jumlah",
      }),
      (error) => error.statusCode === 409
    );

    assert.equal(await stockOf(item.id, location.id), 95);
    const usage = await prisma.ticketMaterialUsage.findUnique({
      where: { id: globalThis.__workUsageId },
      select: { quantity: true },
    });
    assert.equal(Number(usage.quantity), 5);
  });

  await t.test("material tiket DONE tidak dapat dihapus meskipun oleh SUPER ADMIN", async () => {
    await assert.rejects(
      removeTicketMaterial({
        actor: superAdmin,
        ticketId: globalThis.__workTicketId,
        usageId: globalThis.__workUsageId,
        reason: "material tidak jadi dipakai",
      }),
      (error) => error.statusCode === 409
    );

    assert.equal(await stockOf(item.id, location.id), 95);
    const count = await prisma.ticketMaterialUsage.count({
      where: { ticketId: globalThis.__workTicketId },
    });
    assert.equal(count, 1);
  });

  await t.test("material reseller tidak mengurangi stok gudang kantor", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });

    await addTicketMaterial({
      actor: technician,
      ticketId: ticket.id,
      items: [
        {
          source: "RESELLER",
          itemId: item.id,
          locationId: resellerLocation.id,
          quantity: "12",
        },
      ],
    });

    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
    });
    await verifyTicket({ actor: superAdmin, ticketId: ticket.id });

    assert.equal(await stockOf(item.id, location.id), 95);
    assert.equal(
      await prisma.inventoryBalance.findUnique({
        where: {
          itemId_locationId: {
            itemId: item.id,
            locationId: resellerLocation.id,
          },
        },
        select: { id: true },
      }),
      null
    );

    const usage = await prisma.ticketMaterialUsage.findFirst({
      where: { ticketId: ticket.id },
      select: {
        source: true,
        itemId: true,
        resellerId: true,
        resellerName: true,
        deductedAt: true,
      },
    });
    assert.equal(usage.source, "RESELLER");
    assert.equal(usage.itemId, item.id);
    assert.equal(usage.resellerId, reseller.id);
    assert.equal(usage.resellerName, reseller.name);
    assert.equal(usage.deductedAt, null);

    const transactions = await prisma.inventoryTransaction.count({
      where: { ticketId: ticket.id },
    });
    assert.equal(transactions, 0);
  });

  await t.test("material modem wajib SN sejumlah unit", async () => {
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

    await prisma.inventoryBalance.create({
      data: { itemId: modemItem.id, locationId: location.id, quantity: 100 },
    });

    const ticket = await createTicketFixture({ withAssignment: true });

    await assert.rejects(
      addTicketMaterial({
        actor: technician,
        ticketId: ticket.id,
        items: [
          {
            source: "GUDANG_KANTOR",
            itemId: modemItem.id,
            locationId: location.id,
            quantity: "2",
          },
        ],
      }),
      (error) => error.statusCode === 400
    );

    await assert.rejects(
      addTicketMaterial({
        actor: technician,
        ticketId: ticket.id,
        items: [
          {
            source: "GUDANG_KANTOR",
            itemId: modemItem.id,
            locationId: location.id,
            quantity: "2",
            notes: "SN-HANYA-SATU",
          },
        ],
      }),
      (error) => error.statusCode === 400
    );

    await addTicketMaterial({
      actor: technician,
      ticketId: ticket.id,
      items: [
        {
          source: "GUDANG_KANTOR",
          itemId: modemItem.id,
          locationId: location.id,
          quantity: "2",
          notes: "SN-A111, SN-B222",
        },
      ],
    });

    const usage = await prisma.ticketMaterialUsage.findFirst({
      where: { ticketId: ticket.id },
      select: { notes: true, quantity: true },
    });
    assert.equal(usage.notes, "SN-A111, SN-B222");
    assert.equal(Number(usage.quantity), 2);
    assert.equal(await stockOf(modemItem.id, location.id), 100);
  });

  await t.test("tanpa material wajib konfirmasi dan catatan tindakan", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });

    await assert.rejects(
      completeTicket({
        actor: technician,
        ticketId: ticket.id,
        latitude: -6.2,
        longitude: 106.8,
      }),
      (error) => error.statusCode === 409
    );

    await assert.rejects(
      completeTicket({
        actor: technician,
        ticketId: ticket.id,
        confirmNoMaterial: true,
        latitude: -6.2,
        longitude: 106.8,
      }),
      (error) => error.statusCode === 400
    );

    await assert.rejects(
      completeTicket({
        actor: technician,
        ticketId: ticket.id,
        confirmNoMaterial: true,
        generalNotes: "   ",
        latitude: -6.2,
        longitude: 106.8,
      }),
      (error) => error.statusCode === 400
    );

    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      confirmNoMaterial: true,
      generalNotes: "SPLIS ULANG",
      latitude: -6.2,
      longitude: 106.8,
    });

    const saved = await prisma.ticket.findUnique({
      where: { id: ticket.id },
      select: {
        status: true,
        generalNotes: true,
        noMaterialNote: true,
        noMaterialNoteById: true,
      },
    });
    assert.equal(saved.status, "MENUNGGU_VERIFIKASI");
    assert.equal(saved.generalNotes, "SPLIS ULANG");
    assert.equal(saved.noMaterialNote, "SPLIS ULANG");
    assert.equal(saved.noMaterialNoteById, user.id);

    const verified = await verifyTicket({
      actor: superAdmin,
      ticketId: ticket.id,
    });
    assert.equal(verified.status, "DONE");
  });

  await t.test(
    "penambahan material setelah DONE ditolak karena tiket sudah ditutup buku",
    async () => {
      const ticket = await createTicketFixture({ withAssignment: true });

      await completeTicket({
        actor: technician,
        ticketId: ticket.id,
        confirmNoMaterial: true,
        noMaterialNote: "Pengecekan tanpa penggantian material.",
        latitude: -6.2,
        longitude: 106.8,
      });
      await verifyTicket({ actor: superAdmin, ticketId: ticket.id });

      await assert.rejects(
        addTicketMaterial({
          actor: superAdmin,
          ticketId: ticket.id,
          items: [
            {
              source: "GUDANG_KANTOR",
              itemId: item.id,
              locationId: location.id,
              quantity: "3",
            },
          ],
        }),
        (error) => error.statusCode === 409
      );

      await assert.rejects(
        addTicketMaterial({
          actor: superAdmin,
          ticketId: ticket.id,
          items: [
            {
              source: "GUDANG_KANTOR",
              itemId: item.id,
              locationId: location.id,
              quantity: "3",
            },
          ],
          reason: "material terlewat dicatat saat DONE",
        }),
        (error) => error.statusCode === 409
      );

      assert.equal(await stockOf(item.id, location.id), 95);
      const transactions = await prisma.inventoryTransaction.findMany({
        where: { ticketId: ticket.id },
        select: { id: true },
      });
      assert.equal(transactions.length, 0);
    }
  );
});
