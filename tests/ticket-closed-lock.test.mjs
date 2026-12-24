import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { getPeriodKey } from "@/lib/ticket-period";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import {
  deleteTicketEvidence,
  saveTicketEvidence,
} from "@/lib/ticket-evidence-service";
import {
  addTicketMaterial,
  addTicketMaterialReturn,
  addTicketTechnician,
  completeTicket,
  forceDeleteTicket,
  handoverTicket,
  removeTicketMaterial,
  removeTicketMaterialReturn,
  updateTicket,
  updateTicketLocation,
  updateTicketMaterial,
  updateTicketNoMaterialNote,
  updateTicketNotes,
} from "@/lib/ticket-service";

const RUN_ID = `TEST-CLOSED-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  auditEntityIds: [],
};

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: { entityId: { in: cleanup.auditEntityIds } },
  });
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await Promise.all(
    cleanup.ticketIds.map((ticketId) =>
      rm(
        path.join(process.cwd(), "storage", "ticket-evidence", ticketId),
        { recursive: true, force: true }
      )
    )
  );
  await prisma.$disconnect();
});

test("tiket DONE ditutup buku: seluruh perubahan ditolak di server", async () => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user untuk pengujian tiket tutup buku.");

  const ticketId = randomUUID();
  const evidenceId = randomUUID();
  const periodKey = getPeriodKey(new Date());

  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-DONE`,
      periodKey,
      type: "LAPORAN_KHUSUS",
      status: "DONE",
      customerName: `${RUN_ID} Customer`,
      generalNotes: "Catatan awal",
      createdById: user.id,
      completedAt: new Date(),
      evidences: {
        create: {
          id: evidenceId,
          category: "BUKTI",
          fileName: "bukti.jpg",
          mimeType: "image/jpeg",
          fileSize: 8,
          storagePath: path.join("ticket-evidence", ticketId, `${evidenceId}.jpg`),
          uploadedById: user.id,
        },
      },
    },
  });
  cleanup.ticketIds.push(ticketId);
  cleanup.auditEntityIds.push(ticketId, evidenceId);

  const superAdmin = {
    id: user.id,
    name: "Test Super Admin",
    roleName: ROLES.SUPER_ADMIN,
    permissions: Object.values(PERMISSIONS),
  };
  const technician = {
    id: user.id,
    name: "Test Technician",
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_COMPLETE,
      PERMISSIONS.TICKETS_TAKE,
      PERMISSIONS.INVENTORY_USE_TICKET,
    ],
  };

  const expectClosed = async (promise) => {
    await assert.rejects(promise, (error) => error.statusCode === 409);
  };

  await expectClosed(
    updateTicket({
      actor: technician,
      ticketId,
      data: {},
      meta: {},
    })
  );
  await expectClosed(
    updateTicketNotes({
      actor: technician,
      ticketId,
      generalNotes: "Ubah catatan",
      meta: {},
    })
  );
  await expectClosed(
    updateTicketLocation({
      actor: superAdmin,
      ticketId,
      latitude: -6.2,
      longitude: 106.8,
      meta: {},
    })
  );
  await expectClosed(
    addTicketTechnician({
      actor: superAdmin,
      ticketId,
      technicianId: user.id,
      meta: {},
    })
  );
  await expectClosed(
    handoverTicket({
      actor: technician,
      ticketId,
      targetUserId: user.id,
      notes: "Pindah",
      meta: {},
    })
  );
  await expectClosed(
    completeTicket({
      actor: superAdmin,
      ticketId,
      confirmNoMaterial: true,
      generalNotes: "Ulangi selesai",
      latitude: -6.2,
      longitude: 106.8,
      meta: {},
    })
  );
  await expectClosed(
    addTicketMaterial({
      actor: superAdmin,
      ticketId,
      items: [
        {
          source: "GUDANG_KANTOR",
          itemId: randomUUID(),
          locationId: randomUUID(),
          quantity: "1",
        },
      ],
      reason: "Koreksi",
      meta: {},
    })
  );
  await expectClosed(
    updateTicketMaterial({
      actor: superAdmin,
      ticketId,
      usageId: randomUUID(),
      data: {
        source: "GUDANG_KANTOR",
        itemId: randomUUID(),
        locationId: randomUUID(),
        quantity: "1",
      },
      reason: "Koreksi",
      meta: {},
    })
  );
  await expectClosed(
    removeTicketMaterial({
      actor: superAdmin,
      ticketId,
      usageId: randomUUID(),
      reason: "Koreksi",
      meta: {},
    })
  );
  await expectClosed(
    addTicketMaterialReturn({
      actor: superAdmin,
      ticketId,
      itemId: randomUUID(),
      locationId: randomUUID(),
      quantity: 1,
      meta: {},
    })
  );
  await expectClosed(
    removeTicketMaterialReturn({
      actor: superAdmin,
      ticketId,
      returnId: randomUUID(),
      meta: {},
    })
  );
  await expectClosed(
    updateTicketNoMaterialNote({
      actor: superAdmin,
      ticketId,
      note: "Catatan baru",
      reason: "Koreksi",
      meta: {},
    })
  );
  await expectClosed(
    saveTicketEvidence({
      actor: superAdmin,
      ticketId,
      file: {
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        mimeType: "image/jpeg",
        name: "setelah-done.jpg",
      },
      category: "BUKTI",
      meta: {},
    })
  );
  await expectClosed(
    deleteTicketEvidence({
      actor: superAdmin,
      ticketId,
      evidenceId,
      meta: {},
    })
  );
  await expectClosed(
    forceDeleteTicket({
      actor: superAdmin,
      ticketId,
      meta: {},
    })
  );

  const stored = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: {
      status: true,
      periodKey: true,
      ticketNumber: true,
      generalNotes: true,
      _count: { select: { evidences: true, activities: true } },
    },
  });
  assert.ok(stored, "Tiket DONE tidak boleh terhapus.");
  assert.equal(stored.status, "DONE");
  assert.equal(stored.periodKey, periodKey);
  assert.equal(stored.ticketNumber, `${RUN_ID}-DONE`);
  assert.equal(stored.generalNotes, "Catatan awal");
  assert.equal(stored._count.evidences, 1);
});
