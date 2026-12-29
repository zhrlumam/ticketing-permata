import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { buildAttentionItems } from "@/lib/head-technician-attention";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import {
  addTicketTechnician,
  canEditTicket,
  carryOverUnfinishedTickets,
  createTicket,
  forceDeleteTicket,
  updateTicket,
  updateTicketLocation,
  updateTicketNotes,
} from "@/lib/ticket-service";
import { createTicketSchema } from "@/lib/validations/ticket";
import { updateMaintenanceObjectSchema } from "@/lib/validations/maintenance-object";
import { deleteUserWithAudit } from "@/lib/user-service";

const RUN_ID = `TEST-PRIORITY-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  activityIds: [],
  routeIds: [],
  userIds: [],
  maintenanceObjectIds: [],
};

test.after(async () => {
  await prisma.notification.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityId: { in: cleanup.ticketIds } },
        { entityId: { in: cleanup.activityIds } },
        { entityId: { in: cleanup.routeIds } },
        { entityId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await prisma.nocActivity.deleteMany({
    where: { id: { in: cleanup.activityIds } },
  });
  await prisma.networkRoute.deleteMany({
    where: { id: { in: cleanup.routeIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  await prisma.maintenanceObject.deleteMany({
    where: { id: { in: cleanup.maintenanceObjectIds } },
  });
  await prisma.$disconnect();
});

test("tiket DIBATALKAN bersifat terminal dan tidak ikut menggantung", async () => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database.");

  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-CANCEL`,
      periodKey: "2000-01",
      type: "TERMINASI",
      status: "DIBATALKAN",
      customerName: `${RUN_ID} Dibatalkan`,
      createdById: creator.id,
      cancelledReason: "Uji terminal",
    },
    select: { id: true, periodKey: true, status: true },
  });
  cleanup.ticketIds.push(ticket.id);

  await carryOverUnfinishedTickets();
  const afterCarry = await prisma.ticket.findUnique({
    where: { id: ticket.id },
    select: { periodKey: true, status: true },
  });
  assert.equal(afterCarry.periodKey, "2000-01");
  assert.equal(afterCarry.status, "DIBATALKAN");

  const superAdminActor = {
    id: creator.id,
    name: "Test Super Admin",
    roleName: ROLES.SUPER_ADMIN,
    permissions: [],
  };
  const helpdeskActor = {
    id: creator.id,
    name: "Test Helpdesk",
    roleName: ROLES.HELPDESK,
    permissions: [
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_VERIFY,
      PERMISSIONS.TICKETS_TAKE,
    ],
  };
  const detailLike = {
    status: "DIBATALKAN",
    assignments: [],
  };

  assert.equal(canEditTicket(helpdeskActor, detailLike), false);

  await assert.rejects(
    updateTicket({
      actor: helpdeskActor,
      ticketId: ticket.id,
      data: { type: "TERMINASI" },
      meta: {},
    }),
    (error) => error.statusCode === 409
  );
  await assert.rejects(
    updateTicketNotes({
      actor: helpdeskActor,
      ticketId: ticket.id,
      generalNotes: "Tidak boleh berubah",
      meta: {},
    }),
    (error) => error.statusCode === 409
  );
  await assert.rejects(
    updateTicketLocation({
      actor: helpdeskActor,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      meta: {},
    }),
    (error) => error.statusCode === 409
  );
  await assert.rejects(
    addTicketTechnician({
      actor: superAdminActor,
      ticketId: ticket.id,
      technicianId: creator.id,
      meta: {},
    }),
    (error) => error.statusCode === 409
  );
  await assert.rejects(
    forceDeleteTicket({
      actor: superAdminActor,
      ticketId: ticket.id,
      meta: {},
    }),
    (error) => error.statusCode === 409
  );
});

test("hapus pengguna ditolak bila memiliki data operasional NOC/peta", async () => {
  const actorUser = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(actorUser, "Butuh minimal satu user di database.");
  const nocRole = await prisma.role.findUnique({
    where: { name: ROLES.NOC },
    select: { id: true },
  });
  assert.ok(nocRole, "Role NOC harus tersedia.");

  const target = await prisma.user.create({
    data: {
      name: `${RUN_ID}-NOC`,
      email: `${RUN_ID.toLowerCase()}-noc@test.local`,
      password: "not-used-in-test",
      isActive: true,
      roleId: nocRole.id,
    },
    select: { id: true },
  });
  cleanup.userIds.push(target.id);

  const activity = await prisma.nocActivity.create({
    data: {
      activityDate: "2026-12-29",
      title: `${RUN_ID} Kegiatan NOC`,
      status: "BERLANGSUNG",
      createdById: target.id,
    },
    select: { id: true },
  });
  cleanup.activityIds.push(activity.id);

  const route = await prisma.networkRoute.create({
    data: {
      name: `${RUN_ID} Jalur Peta`,
      points: [],
      createdById: target.id,
    },
    select: { id: true },
  });
  cleanup.routeIds.push(route.id);

  await assert.rejects(
    deleteUserWithAudit({
      actor: {
        id: actorUser.id,
        name: "Test Super Admin",
        roleName: ROLES.SUPER_ADMIN,
        permissions: [],
      },
      userId: target.id,
      meta: {},
    }),
    (error) => error.statusCode === 409
  );

  const stillExists = await prisma.user.findUnique({
    where: { id: target.id },
    select: { id: true },
  });
  assert.ok(stillExists, "User harus tetap ada setelah penghapusan ditolak.");
  assert.equal(await prisma.nocActivity.count({ where: { id: activity.id } }), 1);
  assert.equal(await prisma.networkRoute.count({ where: { id: route.id } }), 1);
});

test("objek PEMELIHARAAN mengikuti master MaintenanceObject", async () => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database.");

  const customObject = await prisma.maintenanceObject.create({
    data: {
      code: `${RUN_ID}_CUSTOM`,
      name: `${RUN_ID} Objek Custom`,
      isActive: true,
    },
    select: { id: true, code: true, name: true, isActive: true },
  });
  cleanup.maintenanceObjectIds.push(customObject.id);

  const actor = {
    id: creator.id,
    name: "Test Helpdesk",
    roleName: ROLES.HELPDESK,
    permissions: [
      PERMISSIONS.TICKETS_CREATE,
      PERMISSIONS.TICKETS_VIEW,
    ],
  };
  const created = await createTicket({
    actor,
    data: createTicketSchema.parse({
      type: "PEMELIHARAAN",
      lokasi: `${RUN_ID} Lokasi`,
      alamatLengkap: `${RUN_ID} Alamat`,
      objek: customObject.code,
      namaObjek: `${RUN_ID} Nama Objek`,
      jenisPemeliharaan: "Preventive Maintenance",
      uraianPekerjaan: "Pengecekan objek custom",
      broadcastEnabled: false,
    }),
    meta: {},
  });
  cleanup.ticketIds.push(created.id);
  assert.equal(created.pemeliharaan.objek, customObject.code);

  const parsedUpdate = updateMaintenanceObjectSchema.parse({
    name: customObject.name,
    code: customObject.code,
  });
  assert.equal(parsedUpdate.isActive, undefined);
});

test("attention items tanpa limit mengembalikan seluruh tiket terlambat", () => {
  const now = new Date("2026-12-29T12:00:00.000Z");
  const oldDate = new Date(now.getTime() - 100 * 60 * 60 * 1000);
  const tickets = Array.from({ length: 7 }, (_, index) => ({
    id: `t-${index}`,
    ticketNumber: `T-${index}`,
    type: "MAINTENANCE",
    status: "PROSES",
    customerName: `Pelanggan ${index}`,
    ticketDate: oldDate,
    createdAt: oldDate,
    assignments: [],
  }));

  assert.equal(
    buildAttentionItems({ tickets, now }).staleInProgress.length,
    5
  );
  assert.equal(
    buildAttentionItems({ tickets, now, limit: null }).staleInProgress.length,
    7
  );
});
