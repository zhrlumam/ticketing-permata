import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  createTicket,
  getTicketDetail,
  getTicketFormOptions,
  getTicketHandoverOptions,
  handoverTicket,
  listTickets,
  takeTicket,
} from "@/lib/ticket-service";
import { createTicketSchema } from "@/lib/validations/ticket";
import {
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";

const RUN_ID = `TEST-ASSIGN-${Date.now()}`;
const cleanup = {
  userIds: [],
  ticketIds: [],
  customerIds: [],
};

test.after(async () => {
  await prisma.notification.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityId: { in: cleanup.ticketIds } },
        { entityId: { in: cleanup.customerIds } },
        { entityId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.ticket.deleteMany({
    where: { id: { in: cleanup.ticketIds } },
  });
  await prisma.customer.deleteMany({
    where: { id: { in: cleanup.customerIds } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: cleanup.userIds } },
  });
  await prisma.$disconnect();
});

async function requiredRole(name) {
  const role = await prisma.role.findUnique({
    where: { name },
    select: { id: true },
  });
  assert.ok(role, `Role ${name} harus tersedia di database.`);
  return role;
}

async function createTempUser(roleId, suffix) {
  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID}-${suffix}`,
      email: `${RUN_ID.toLowerCase()}-${suffix.toLowerCase()}@test.local`,
      password: "not-used-in-test",
      isActive: true,
      roleId,
    },
    select: { id: true, name: true, email: true },
  });
  cleanup.userIds.push(user.id);
  return user;
}

function actorFromUser(user, roleName) {
  return {
    id: user.id,
    name: user.name,
    roleName,
    permissions: [...(ROLE_PERMISSIONS_MAP[roleName] || [])],
  };
}

test("Helpdesk menugaskan Teknisi/NOC/Helpdesk saat create dan tiket tidak bisa diambil mandiri", async (t) => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";

  try {
    const [helpdeskRole, technicianRole, nocRole, otherRole] =
      await Promise.all([
        requiredRole(ROLES.HELPDESK),
        requiredRole(ROLES.TEKNISI),
        requiredRole(ROLES.NOC),
        requiredRole(ROLES.KEPALA_TEKNISI),
      ]);

    const helpdeskUser = await createTempUser(helpdeskRole.id, "HELPDESK");
    const technicianUser = await createTempUser(technicianRole.id, "TEKNISI");
    const nocUser = await createTempUser(nocRole.id, "NOC");
    const otherRoleUser = await createTempUser(otherRole.id, "OTHER");
    const helpdeskActor = actorFromUser(helpdeskUser, ROLES.HELPDESK);
    const technicianActor = actorFromUser(technicianUser, ROLES.TEKNISI);
    const nocActor = actorFromUser(nocUser, ROLES.NOC);

    await t.test(
      "opsi Ditugaskan ke berisi Teknisi, NOC, dan Helpdesk aktif",
      async () => {
        const options = await getTicketFormOptions();
        assert.ok(Array.isArray(options.assignees));
        assert.ok(options.assignees.some((user) => user.id === technicianUser.id));
        assert.ok(options.assignees.some((user) => user.id === nocUser.id));
        assert.ok(options.assignees.some((user) => user.id === helpdeskUser.id));
        assert.equal(
          options.assignees.some((user) => user.id === otherRoleUser.id),
          false
        );
        for (const assignee of options.assignees) {
          assert.ok(
            [ROLES.TEKNISI, ROLES.NOC, ROLES.HELPDESK].includes(
              assignee.roleName
            ),
            `Role ${assignee.roleName} tidak boleh menjadi assignee`
          );
        }
      }
    );

    await t.test(
      "assignee role lain di luar Teknisi/NOC/Helpdesk ditolak",
      async () => {
        const payload = createTicketSchema.parse({
          type: "TERMINASI",
          aktivitas: `${RUN_ID} Invalid`,
          assigneeId: otherRoleUser.id,
        });
        await assert.rejects(
          createTicket({ actor: helpdeskActor, data: payload, meta: {} }),
          (error) => error.statusCode === 400
        );
      }
    );

    await t.test("create TERMINASI langsung ditugaskan ke Teknisi", async () => {
      const payload = createTicketSchema.parse({
        type: "TERMINASI",
        aktivitas: `${RUN_ID} Assign Teknisi`,
        assigneeId: technicianUser.id,
      });
      const created = await createTicket({
        actor: helpdeskActor,
        data: payload,
        meta: {},
      });
      cleanup.ticketIds.push(created.id);

      assert.equal(created.status, "PROSES");
      assert.equal(created.createdBy.id, helpdeskUser.id);
      assert.equal(created.assignments.length, 1);
      assert.equal(created.assignments[0].technicianId, technicianUser.id);
      assert.equal(created.assignments[0].status, "DIAMBIL");
      assert.ok(created.assignments[0].acceptedAt);
      assert.equal(created.assignments[0].assignedBy?.id, helpdeskUser.id);
      assert.equal(
        created.activities.some(
          (activity) =>
            activity.action === "TIKET_DIBUAT" &&
            activity.toStatus === "PROSES"
        ),
        true
      );

      const notifications = await prisma.notification.findMany({
        where: { ticketId: created.id, userId: technicianUser.id },
        select: { title: true },
      });
      assert.ok(
        notifications.some(
          (notification) => notification.title === "Ditugaskan ke Tiket"
        )
      );

      const mine = await listTickets({
        user: technicianActor,
        scope: "mine",
        limit: 20,
      });
      assert.ok(mine.items.some((item) => item.id === created.id));

      const detail = await getTicketDetail({
        user: technicianActor,
        ticketId: created.id,
      });
      assert.equal(detail.id, created.id);
      assert.equal(detail.status, "PROSES");
    });

    await t.test("create TERMINASI langsung ditugaskan ke Helpdesk", async () => {
      const payload = createTicketSchema.parse({
        type: "TERMINASI",
        aktivitas: `${RUN_ID} Assign Helpdesk`,
        assigneeId: helpdeskUser.id,
      });
      const created = await createTicket({
        actor: helpdeskActor,
        data: payload,
        meta: {},
      });
      cleanup.ticketIds.push(created.id);

      assert.equal(created.status, "PROSES");
      assert.equal(created.assignments.length, 1);
      assert.equal(created.assignments[0].technicianId, helpdeskUser.id);
      assert.equal(created.assignments[0].status, "DIAMBIL");
      assert.ok(created.assignments[0].acceptedAt);

      const notifications = await prisma.notification.findMany({
        where: { ticketId: created.id, userId: helpdeskUser.id },
        select: { title: true },
      });
      assert.ok(
        notifications.some(
          (notification) => notification.title === "Ditugaskan ke Tiket"
        )
      );
    });

    await t.test("create MAINTENANCE langsung ditugaskan ke NOC dan mengisi NOC tiket", async () => {
      const customer = await prisma.customer.create({
        data: { name: `${RUN_ID} Customer` },
        select: { id: true, name: true },
      });
      cleanup.customerIds.push(customer.id);

      const payload = createTicketSchema.parse({
        type: "MAINTENANCE",
        customerId: customer.id,
        kendala: "Gangguan uji",
        assigneeId: nocUser.id,
      });
      const created = await createTicket({
        actor: helpdeskActor,
        data: payload,
        meta: {},
      });
      cleanup.ticketIds.push(created.id);

      assert.equal(created.status, "PROSES");
      assert.equal(created.assignments.length, 1);
      assert.equal(created.assignments[0].technicianId, nocUser.id);
      assert.equal(created.assignments[0].status, "DIAMBIL");
      assert.equal(created.maintenance?.noc, nocUser.name);

      const mine = await listTickets({
        user: nocActor,
        scope: "mine",
        limit: 20,
      });
      assert.ok(mine.items.some((item) => item.id === created.id));
    });

    await t.test("pengambilan tiket mandiri ditolak untuk semua role", async () => {
      for (const actor of [technicianActor, nocActor, helpdeskActor]) {
        await assert.rejects(
          takeTicket({
            actor,
            ticketId: cleanup.ticketIds[0],
            meta: {},
          }),
          (error) => error.statusCode === 403
        );
      }
    });

    await t.test("NOC hanya bisa handover ke Teknisi; Teknisi hanya ke Teknisi", async () => {
      const nocPayload = createTicketSchema.parse({
        type: "TERMINASI",
        aktivitas: `${RUN_ID} Handover NOC`,
        assigneeId: nocUser.id,
      });
      const nocTicket = await createTicket({
        actor: helpdeskActor,
        data: nocPayload,
        meta: {},
      });
      cleanup.ticketIds.push(nocTicket.id);

      const nocOptions = await getTicketHandoverOptions({
        search: RUN_ID,
        actorRoleName: ROLES.NOC,
      });
      const nocTargetIds = nocOptions.map((user) => user.id);
      assert.ok(nocTargetIds.includes(technicianUser.id));
      assert.equal(nocTargetIds.includes(helpdeskUser.id), false);
      assert.equal(nocTargetIds.includes(nocUser.id), false);

      const techOptions = await getTicketHandoverOptions({
        search: RUN_ID,
        actorRoleName: ROLES.TEKNISI,
      });
      const techTargetIds = techOptions.map((user) => user.id);
      assert.ok(techTargetIds.includes(technicianUser.id));
      assert.equal(techTargetIds.includes(helpdeskUser.id), false);
      assert.equal(techTargetIds.includes(nocUser.id), false);

      await assert.rejects(
        handoverTicket({
          actor: nocActor,
          ticketId: nocTicket.id,
          targetUserId: helpdeskUser.id,
          notes: "tidak boleh",
          meta: {},
        }),
        (error) => error.statusCode === 400
      );

      const handed = await handoverTicket({
        actor: nocActor,
        ticketId: nocTicket.id,
        targetUserId: technicianUser.id,
        notes: "lanjut teknisi",
        meta: {},
      });
      assert.equal(handed.toUserId, technicianUser.id);
      assert.equal(handed.toRoleName, ROLES.TEKNISI);

      const assignments = await prisma.ticketAssignment.findMany({
        where: { ticketId: nocTicket.id },
        select: { technicianId: true, status: true },
      });
      assert.equal(
        assignments.find((a) => a.technicianId === nocUser.id)?.status,
        "DIBATALKAN"
      );
      assert.equal(
        assignments.find((a) => a.technicianId === technicianUser.id)?.status,
        "DIAMBIL"
      );
    });
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});
