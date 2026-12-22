import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  addTicketTechnician,
  takeTicket,
} from "@/lib/ticket-service";
import { getPeriodKey } from "@/lib/ticket-period";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

const RUN_ID = `TEST-ASG-${Date.now()}`;
const cleanup = { ticketIds: [], userIds: [] };

test.after(async () => {
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  await prisma.$disconnect();
});

test("tambah teknisi ke tiket: ditugaskan, diambil, dan multi-teknisi", async () => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

  const technicianRole = await prisma.role.findUnique({
    where: { name: ROLES.TEKNISI },
    select: { id: true },
  });
  assert.ok(technicianRole, "Role TEKNISI harus ada di database.");

  const techUsers = [];
  for (const suffix of ["A", "B"]) {
    const user = await prisma.user.create({
      data: {
        name: `${RUN_ID}-TECH${suffix}`,
        email: `${RUN_ID.toLowerCase()}-tech${suffix.toLowerCase()}@test.local`,
        password: "not-used-in-test",
        roleId: technicianRole.id,
      },
      select: { id: true, name: true, email: true },
    });
    cleanup.userIds.push(user.id);
    techUsers.push(user);
  }

  const [tech1, tech2] = techUsers;

  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-1`,
      periodKey: getPeriodKey(new Date()),
      type: "LAPORAN_KHUSUS",
      status: "BARU",
      customerName: "Test Customer",
      createdById: creator.id,
    },
    select: { id: true },
  });
  cleanup.ticketIds.push(ticket.id);

  const adminActor = {
    id: creator.id,
    name: "Test Admin",
    roleName: ROLES.SUPER_ADMIN,
    permissions: [PERMISSIONS.TICKETS_UPDATE],
  };

  // Tiket BARU yang ditugaskan langsung menjadi PROSES + DIAMBIL agar dapat
  // dikerjakan tanpa langkah Ambil Tiket mandiri.
  const firstAssignment = await addTicketTechnician({
    actor: adminActor,
    ticketId: ticket.id,
    technicianId: tech1.id,
    meta: {},
  });
  assert.equal(firstAssignment.status, "DIAMBIL");
  assert.equal(firstAssignment.technicianId, tech1.id);

  // Duplikat ditolak
  await assert.rejects(
    addTicketTechnician({
      actor: adminActor,
      ticketId: ticket.id,
      technicianId: tech1.id,
      meta: {},
    }),
    (error) => error.statusCode === 409
  );

  // Pengambilan tiket mandiri sudah tidak tersedia.
  const tech1Actor = {
    id: tech1.id,
    name: tech1.name,
    roleName: ROLES.TEKNISI,
    permissions: [PERMISSIONS.TICKETS_TAKE, PERMISSIONS.TICKETS_VIEW_ASSIGNED],
  };

  await assert.rejects(
    takeTicket({ actor: tech1Actor, ticketId: ticket.id, meta: {} }),
    (error) => error.statusCode === 403
  );

  let assignments = await prisma.ticketAssignment.findMany({
    where: { ticketId: ticket.id },
    select: { technicianId: true, status: true },
  });
  assert.equal(assignments.length, 1);
  assert.equal(assignments[0].status, "DIAMBIL");

  const savedTicket = await prisma.ticket.findUnique({
    where: { id: ticket.id },
    select: { status: true },
  });
  assert.equal(savedTicket.status, "PROSES");

  // Teknisi pelaksana menambahkan teknisi kedua saat PROSES -> langsung DIAMBIL
  // sehingga tiket dapat dieksekusi lebih dari satu teknisi.
  const secondAssignment = await addTicketTechnician({
    actor: tech1Actor,
    ticketId: ticket.id,
    technicianId: tech2.id,
    meta: {},
  });
  assert.equal(secondAssignment.status, "DIAMBIL");

  assignments = await prisma.ticketAssignment.findMany({
    where: { ticketId: ticket.id, status: "DIAMBIL" },
    select: { technicianId: true },
  });
  assert.equal(assignments.length, 2);
  assert.deepEqual(
    assignments.map((a) => a.technicianId).sort(),
    [tech1.id, tech2.id].sort()
  );
});
