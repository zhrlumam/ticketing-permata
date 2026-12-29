import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, ROLES, ROLE_PERMISSIONS_MAP } from "@/lib/rbac-constants";
import { getPeriodKey } from "@/lib/ticket-period";
import {
  calculateEffectiveDurationMs,
  validatePendingInput,
} from "@/lib/ticket-pending";
import {
  resumeTicket,
  setTicketPending,
} from "@/lib/ticket-pending-service";
import { saveTicketWorkActivity } from "@/lib/ticket-work-activity-service";
import { cancelTicketWithAudit } from "@/lib/ticket-cancel-service";
import { getTechnicianPerformance } from "@/lib/technician-performance-data";

const RUN_ID = `TEST-PENDING-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  userIds: [],
};

async function requiredRole(name) {
  const role = await prisma.role.findUnique({
    where: { name },
    select: { id: true },
  });
  assert.ok(role, `Role ${name} harus tersedia di database.`);
  return role;
}

async function createUser(roleName, suffix) {
  const role = await requiredRole(roleName);
  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID}-${suffix}`,
      email: `${RUN_ID.toLowerCase()}-${suffix}@test.local`,
      password: "not-used-in-test",
      isActive: true,
      roleId: role.id,
    },
    select: { id: true, name: true },
  });
  cleanup.userIds.push(user.id);
  return user;
}

async function getAnyUser() {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user di database.");
  return user;
}

function technicianActor(user) {
  return {
    id: user.id,
    name: user.name,
    roleName: ROLES.TEKNISI,
    permissions: [...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI]],
  };
}

async function createTicketFixture({
  type = "MAINTENANCE",
  status = "PROSES",
  technicianId = null,
  secondTechnicianId = null,
  acceptedAt = new Date(Date.now() - 60 * 60 * 1000),
  suffix = randomUUID().slice(0, 8),
} = {}) {
  const creator = await getAnyUser();
  const ticketId = randomUUID();
  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-${suffix}`,
      periodKey: getPeriodKey(new Date()),
      type,
      status,
      customerName: `${RUN_ID} Pelanggan`,
      createdById: creator.id,
      ...(technicianId
        ? {
            assignments: {
              create: [
                {
                  technicianId,
                  status: "DIAMBIL",
                  acceptedAt,
                },
                ...(secondTechnicianId
                  ? [
                      {
                        technicianId: secondTechnicianId,
                        status: "DIAMBIL",
                        acceptedAt,
                      },
                    ]
                  : []),
              ],
            },
          }
        : {}),
    },
  });
  cleanup.ticketIds.push(ticketId);
  return ticketId;
}

test.after(async () => {
  await prisma.notification.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityId: { in: cleanup.ticketIds } },
        { entityId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  await prisma.$disconnect();
});

test("validasi pending dan durasi efektif tidak menghitung waktu pending", () => {
  const now = new Date("2026-12-29T10:00:00.000Z");
  assert.equal(validatePendingInput({ reason: "  " }).valid, false);
  assert.equal(validatePendingInput({ reason: "ab" }).valid, false);
  assert.equal(
    validatePendingInput({ reason: "x".repeat(501) }).valid,
    false
  );
  const valid = validatePendingInput({
    reason: "  Pelanggan minta jadwal ulang  ",
    pendingUntil: "2026-12-30T03:00:00.000Z",
    now,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.value.reason, "Pelanggan minta jadwal ulang");
  assert.equal(
    valid.value.pendingUntil.toISOString(),
    "2026-12-30T03:00:00.000Z"
  );
  assert.equal(
    validatePendingInput({
      reason: "Pelanggan minta jadwal ulang",
      pendingUntil: "2026-12-28T03:00:00.000Z",
      now,
    }).valid,
    false
  );
  assert.equal(
    validatePendingInput({
      reason: "Pelanggan minta jadwal ulang",
      pendingUntil: "bukan-tanggal",
      now,
    }).valid,
    false
  );

  assert.equal(
    calculateEffectiveDurationMs({
      acceptedAt: new Date("2026-12-29T01:00:00.000Z"),
      completedAt: new Date("2026-12-29T03:00:00.000Z"),
      pendingTotalSeconds: 1800,
    }),
    90 * 60 * 1000
  );
  assert.equal(
    calculateEffectiveDurationMs({
      acceptedAt: new Date("2026-12-29T01:00:00.000Z"),
      completedAt: new Date("2026-12-29T02:00:00.000Z"),
      pendingTotalSeconds: 7200,
    }),
    0
  );
});

test("teknisi terkait men-pending dan melanjutkan tiket, aksi kerja diblokir saat pending", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";
  try {
    const technician = await createUser(ROLES.TEKNISI, "tech-1");
    const otherTech = await createUser(ROLES.TEKNISI, "tech-2");
    const noc = await createUser(ROLES.NOC, "noc-unassigned");
    const actor = technicianActor(technician);
    const ticketId = await createTicketFixture({
      technicianId: technician.id,
      suffix: "FLOW",
    });

    const pending = await setTicketPending({
      actor,
      ticketId,
      reason: "Pelanggan minta re-schedule ke Sabtu",
      pendingUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      meta: {},
    });
    assert.equal(pending.status, "PENDING");
    assert.equal(pending.pendingReason, "Pelanggan minta re-schedule ke Sabtu");
    assert.ok(pending.pendingAt);
    assert.ok(pending.pendingUntil);
    assert.equal(pending.pendingFromStatus, "PROSES");

    const stored = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { assignments: true },
    });
    assert.equal(stored.status, "PENDING");
    assert.ok(stored.assignments.every((assignment) => assignment.status === "PENDING"));
    assert.ok(stored.assignments.every((assignment) => assignment.pendingAt));

    const pendingActivity = await prisma.ticketActivity.findFirst({
      where: { ticketId, action: "TIKET_DIPENDING" },
    });
    assert.ok(pendingActivity);
    const pendingAudit = await prisma.auditLog.findFirst({
      where: { entityId: ticketId, action: "TICKET_PENDING" },
    });
    assert.ok(pendingAudit);

    // Aksi kerja diblokir saat pending.
    await assert.rejects(
      saveTicketWorkActivity({
        actor,
        ticketId,
        description: "Coba tambah aktivitas saat pending",
        files: [],
        meta: {},
      }),
      (error) => error.statusCode === 409
    );

    // Teknisi lain / NOC yang tidak ditugaskan tidak boleh resume.
    await assert.rejects(
      resumeTicket({
        actor: technicianActor(otherTech),
        ticketId,
        meta: {},
      }),
      (error) => error.statusCode === 403
    );
    await assert.rejects(
      resumeTicket({
        actor: {
          id: noc.id,
          name: noc.name,
          roleName: ROLES.NOC,
          permissions: [...ROLE_PERMISSIONS_MAP[ROLES.NOC]],
        },
        ticketId,
        meta: {},
      }),
      (error) => error.statusCode === 403
    );

    // Mundurkan pendingAt agar akumulasi durasi pending teruji.
    const assignment = stored.assignments[0];
    await prisma.ticketAssignment.update({
      where: { id: assignment.id },
      data: { pendingAt: new Date(Date.now() - 3600 * 1000) },
    });

    const resumed = await resumeTicket({ actor, ticketId, meta: {} });
    assert.equal(resumed.status, "PROSES");
    assert.equal(resumed.pendingAt, null);
    assert.equal(resumed.pendingReason, null);
    assert.equal(resumed.pendingFromStatus, null);

    const afterResume = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { assignments: true },
    });
    assert.equal(afterResume.status, "PROSES");
    assert.equal(afterResume.assignments[0].status, "DIAMBIL");
    assert.equal(afterResume.assignments[0].pendingAt, null);
    assert.ok(afterResume.assignments[0].pendingTotalSeconds >= 3590);

    const resumeActivity = await prisma.ticketActivity.findFirst({
      where: { ticketId, action: "TIKET_DILANJUTKAN" },
    });
    assert.ok(resumeActivity);
    const resumeAudit = await prisma.auditLog.findFirst({
      where: { entityId: ticketId, action: "TICKET_RESUMED" },
    });
    assert.ok(resumeAudit);

    // Men-pending lagi menambah akumulasi pada resume berikutnya.
    await setTicketPending({
      actor,
      ticketId,
      reason: "Pelanggan belum siap lagi",
      meta: {},
    });
    const pendingAgain = await prisma.ticketAssignment.findUnique({
      where: { id: assignment.id },
    });
    await prisma.ticketAssignment.update({
      where: { id: assignment.id },
      data: { pendingAt: new Date(Date.now() - 1200 * 1000) },
    });
    await resumeTicket({ actor, ticketId, meta: {} });
    const afterSecond = await prisma.ticketAssignment.findUnique({
      where: { id: pendingAgain.id },
    });
    assert.ok(afterSecond.pendingTotalSeconds >= 4790);
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});

test("helpdesk dan NOC yang ditugaskan dapat men-pending dan melanjutkan tiket", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";
  try {
    const technician = await createUser(ROLES.TEKNISI, "hd-tech");
    const helpdeskUser = await createUser(ROLES.HELPDESK, "hd-manager");
    const nocUser = await createUser(ROLES.NOC, "noc-assigned");
    const otherNoc = await createUser(ROLES.NOC, "noc-other");
    const helpdeskActor = {
      id: helpdeskUser.id,
      name: helpdeskUser.name,
      roleName: ROLES.HELPDESK,
      permissions: [...ROLE_PERMISSIONS_MAP[ROLES.HELPDESK]],
    };
    const nocActor = {
      id: nocUser.id,
      name: nocUser.name,
      roleName: ROLES.NOC,
      permissions: [...ROLE_PERMISSIONS_MAP[ROLES.NOC]],
    };

    // Helpdesk boleh men-pending tiket yang ditangani teknisi lalu resume.
    const techTicketId = await createTicketFixture({
      technicianId: technician.id,
      suffix: "HD-TECH",
    });
    const pendingByHelpdesk = await setTicketPending({
      actor: helpdeskActor,
      ticketId: techTicketId,
      reason: "Pelanggan minta jadwal ulang via Helpdesk",
      meta: {},
    });
    assert.equal(pendingByHelpdesk.status, "PENDING");
    const resumedByHelpdesk = await resumeTicket({
      actor: helpdeskActor,
      ticketId: techTicketId,
      meta: {},
    });
    assert.equal(resumedByHelpdesk.status, "PROSES");

    // NOC yang menerima tiket dari Helpdesk (assignment DIAMBIL) boleh pending/resume.
    const nocTicketId = await createTicketFixture({
      technicianId: nocUser.id,
      suffix: "NOC-ASSIGNED",
    });
    const pendingByNoc = await setTicketPending({
      actor: nocActor,
      ticketId: nocTicketId,
      reason: "Pelanggan minta re-schedule",
      meta: {},
    });
    assert.equal(pendingByNoc.status, "PENDING");
    const nocAssignments = await prisma.ticketAssignment.findMany({
      where: { ticketId: nocTicketId },
    });
    assert.ok(
      nocAssignments.every((assignment) => assignment.status === "PENDING")
    );
    const resumedByNoc = await resumeTicket({
      actor: nocActor,
      ticketId: nocTicketId,
      meta: {},
    });
    assert.equal(resumedByNoc.status, "PROSES");

    // NOC lain yang tidak ditugaskan tetap ditolak.
    await assert.rejects(
      setTicketPending({
        actor: {
          id: otherNoc.id,
          name: otherNoc.name,
          roleName: ROLES.NOC,
          permissions: [...ROLE_PERMISSIONS_MAP[ROLES.NOC]],
        },
        ticketId: techTicketId,
        reason: "Bukan petugas tiket",
        meta: {},
      }),
      (error) => error.statusCode === 403
    );
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});

test("pending pada tiket DITOLAK kembali ke DITOLAK dan multi-teknisi ikut dijeda", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";
  try {
    const techA = await createUser(ROLES.TEKNISI, "multi-a");
    const techB = await createUser(ROLES.TEKNISI, "multi-b");
    const actor = technicianActor(techA);
    const ticketId = await createTicketFixture({
      status: "DITOLAK",
      technicianId: techA.id,
      secondTechnicianId: techB.id,
      suffix: "MULTI",
    });

    await setTicketPending({
      actor,
      ticketId,
      reason: "Menunggu perbaikan pelanggan",
      meta: {},
    });
    const paused = await prisma.ticketAssignment.findMany({
      where: { ticketId },
    });
    assert.equal(paused.length, 2);
    assert.ok(paused.every((assignment) => assignment.status === "PENDING"));

    const resumed = await resumeTicket({ actor, ticketId, meta: {} });
    assert.equal(resumed.status, "DITOLAK");
    const active = await prisma.ticketAssignment.findMany({
      where: { ticketId },
    });
    assert.ok(active.every((assignment) => assignment.status === "DIAMBIL"));
    assert.ok(active.every((assignment) => assignment.pendingAt === null));
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});

test("cancel tiket pending membatalkan assignment PENDING dan membersihkan metadata", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";
  try {
    const technician = await createUser(ROLES.TEKNISI, "cancel-tech");
    const actor = technicianActor(technician);
    const ticketId = await createTicketFixture({
      technicianId: technician.id,
      suffix: "CANCEL",
    });
    await setTicketPending({
      actor,
      ticketId,
      reason: "Pelanggan minta jadwal ulang",
      meta: {},
    });

    const helpdeskActor = {
      id: technician.id,
      name: "Helpdesk Uji",
      roleName: ROLES.HELPDESK,
      permissions: [PERMISSIONS.TICKETS_VERIFY],
    };
    const cancelled = await cancelTicketWithAudit({
      actor: helpdeskActor,
      ticketId,
      reason: "Pelanggan membatalkan layanan",
      meta: {},
    });
    assert.equal(cancelled.status, "DIBATALKAN");

    const stored = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { assignments: true },
    });
    assert.equal(stored.pendingAt, null);
    assert.equal(stored.pendingReason, null);
    assert.ok(stored.assignments.every((assignment) => assignment.status === "DIBATALKAN"));
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});

test("performa teknisi mengurangi durasi pending dan mengecualikan pending dari active/completion rate", async () => {
  const technician = await createUser(ROLES.TEKNISI, "performance");
  const creator = await getAnyUser();
  const now = new Date();
  const completedTicketId = randomUUID();
  const pendingTicketId = randomUUID();
  await prisma.ticket.createMany({
    data: [
      {
        id: completedTicketId,
        ticketNumber: `${RUN_ID}-PERF1`,
        periodKey: getPeriodKey(now),
        type: "MAINTENANCE",
        status: "DONE",
        customerName: `${RUN_ID} Selesai`,
        createdById: creator.id,
      },
      {
        id: pendingTicketId,
        ticketNumber: `${RUN_ID}-PERF2`,
        periodKey: getPeriodKey(now),
        type: "MAINTENANCE",
        status: "PENDING",
        customerName: `${RUN_ID} Pending`,
        createdById: creator.id,
      },
    ],
  });
  cleanup.ticketIds.push(completedTicketId, pendingTicketId);

  await prisma.ticketAssignment.createMany({
    data: [
      {
        ticketId: completedTicketId,
        technicianId: technician.id,
        status: "SELESAI",
        acceptedAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
        completedAt: new Date(now.getTime() - 1 * 60 * 60 * 1000),
        pendingTotalSeconds: 3600,
      },
      {
        ticketId: pendingTicketId,
        technicianId: technician.id,
        status: "PENDING",
        acceptedAt: new Date(now.getTime() - 30 * 60 * 1000),
        pendingAt: new Date(now.getTime() - 10 * 60 * 1000),
      },
    ],
  });

  const performance = await getTechnicianPerformance(technician, "30d");
  assert.equal(performance.summary.completed, 1);
  assert.equal(performance.summary.pending, 1);
  assert.equal(performance.summary.active, 0);
  assert.equal(performance.summary.taken, 2);
  assert.equal(performance.summary.averageDurationMinutes, 60);
  assert.equal(performance.summary.completionRate, 100);
  assert.equal(performance.recentCompleted[0].durationMinutes, 60);
});
