import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { getGlobalTicketPerformance } from "@/lib/global-ticket-performance-data";
import { isPersonalPerformanceRole } from "@/lib/performance-scope";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";
import { getTechnicianPerformance } from "@/lib/technician-performance-data";

const RUN_ID = `TEST-PERFROLE-${Date.now()}`;
const cleanup = { ticketIds: [], userIds: [] };

test.after(async () => {
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  await prisma.$disconnect();
});

async function requiredRole(name) {
  const role = await prisma.role.findUnique({
    where: { name },
    select: { id: true },
  });
  assert.ok(role, `Role ${name} harus tersedia.`);
  return role;
}

async function createUser({ roleId, suffix }) {
  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID}-${suffix}`,
      email: `${RUN_ID.toLowerCase()}-${suffix.toLowerCase()}@test.local`,
      password: "not-used-in-test",
      isActive: true,
      roleId,
    },
    select: { id: true, name: true },
  });
  cleanup.userIds.push(user.id);
  return user;
}

test("performa per akun hanya untuk TEKNISI dan NOC, role lain memakai ringkasan seluruh tiket", () => {
  assert.equal(isPersonalPerformanceRole(ROLES.TEKNISI), true);
  assert.equal(isPersonalPerformanceRole(ROLES.NOC), true);
  for (const role of [
    ROLES.DIREKTUR_KEUANGAN,
    ROLES.DIREKTUR_OPERASIONAL,
    ROLES.HELPDESK,
    ROLES.KEPALA_TEKNISI,
    ROLES.SUPER_ADMIN,
  ]) {
    assert.equal(isPersonalPerformanceRole(role), false, role);
    assert.ok(
      ROLE_PERMISSIONS_MAP[role].includes(
        PERMISSIONS.TICKETS_PERFORMANCE_VIEW
      ),
      `${role} harus memiliki permission performa tiket`
    );
  }
  for (const role of [ROLES.TEKNISI, ROLES.NOC]) {
    assert.ok(
      ROLE_PERMISSIONS_MAP[role].includes(
        PERMISSIONS.TICKETS_PERFORMANCE_VIEW
      ),
      `${role} harus memiliki permission performa tiket`
    );
  }
});

test("ringkasan global menghitung seluruh tiket lintas akun dan NOC memakai performa pribadi", async () => {
  const [technicianRole, nocRole] = await Promise.all([
    requiredRole(ROLES.TEKNISI),
    requiredRole(ROLES.NOC),
  ]);
  const creator = await createUser({ roleId: technicianRole.id, suffix: "CREATOR" });
  const other = await createUser({ roleId: technicianRole.id, suffix: "OTHER" });
  const noc = await createUser({ roleId: nocRole.id, suffix: "NOC" });

  const before = await getGlobalTicketPerformance("30d");

  const periodKey = `${RUN_ID}-PERIOD`;
  const now = new Date();
  const ticketA = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-A`,
      periodKey,
      type: "MAINTENANCE",
      status: "BARU",
      customerName: `${RUN_ID} Pelanggan A`,
      createdById: creator.id,
      createdAt: now,
    },
    select: { id: true },
  });
  const ticketB = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-B`,
      periodKey,
      type: "INSTALASI",
      status: "DONE",
      customerName: `${RUN_ID} Pelanggan B`,
      createdById: other.id,
      createdAt: now,
      completedAt: now,
      assignments: {
        create: {
          technicianId: noc.id,
          status: "SELESAI",
          acceptedAt: now,
          completedAt: now,
        },
      },
    },
    select: { id: true },
  });
  const ticketC = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-C`,
      periodKey,
      type: "LAPORAN_KHUSUS",
      status: "PROSES",
      customerName: `${RUN_ID} Pelanggan C`,
      createdById: creator.id,
      createdAt: now,
      assignments: {
        create: {
          technicianId: noc.id,
          status: "DIAMBIL",
          acceptedAt: now,
        },
      },
    },
    select: { id: true },
  });
  cleanup.ticketIds.push(ticketA.id, ticketB.id, ticketC.id);

  const after = await getGlobalTicketPerformance("30d");

  // Ringkasan global tidak boleh memfilter berdasarkan akun pembuat.
  assert.equal(after.summary.total - before.summary.total, 3);
  assert.equal(after.summary.completed - before.summary.completed, 1);
  assert.equal(
    after.recentTickets.some((ticket) => ticket.ticketNumber === `${RUN_ID}-B`),
    true
  );
  assert.deepEqual(
    after.recentTickets.find(
      (ticket) => ticket.ticketNumber === `${RUN_ID}-B`
    ).technicians,
    [noc.name]
  );
  const typeCount = (result, type) =>
    result.typeDistribution.find((item) => item.type === type)?.count || 0;
  assert.equal(typeCount(after, "MAINTENANCE") - typeCount(before, "MAINTENANCE"), 1);
  assert.equal(typeCount(after, "INSTALASI") - typeCount(before, "INSTALASI"), 1);
  assert.equal(
    typeCount(after, "LAPORAN_KHUSUS") - typeCount(before, "LAPORAN_KHUSUS"),
    1
  );

  // NOC memakai performa pribadi berdasarkan penugasan (bukan tiket dibuat).
  const nocPerformance = await getTechnicianPerformance(noc, "30d");
  assert.equal(nocPerformance.summary.taken, 2);
  assert.equal(nocPerformance.summary.completed, 1);
  assert.equal(nocPerformance.summary.active, 1);
  assert.deepEqual(
    nocPerformance.recentCompleted.map((ticket) => ticket.ticketNumber),
    [`${RUN_ID}-B`]
  );
});
