import "dotenv/config";
import assert from "node:assert/strict";
import { unlink } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  createTicket,
  completeTicket,
  getTicketDetail,
  updateTicketLocation,
  verifyTicket,
} from "@/lib/ticket-service";
import {
  deleteTicketTerminationActivity,
  getTicketTerminationActivityFile,
  saveTicketTerminationActivity,
} from "@/lib/ticket-termination-activity-service";
import { createTicketSchema } from "@/lib/validations/ticket";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";

const RUN_ID = `TEST-TERMACT-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  userIds: [],
};

test.after(async () => {
  const activities = await prisma.ticketTerminationActivity.findMany({
    where: { ticketId: { in: cleanup.ticketIds } },
    select: { photoPath: true },
  });
  const storageRoot = path.join(process.cwd(), "storage");
  await Promise.all(
    activities
      .filter((activity) => activity.photoPath)
      .map((activity) =>
        unlink(path.join(storageRoot, activity.photoPath)).catch(() => {})
      )
  );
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
  await prisma.ticket.deleteMany({
    where: { id: { in: cleanup.ticketIds } },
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

async function createSerpoTechnician() {
  const [technicianRole, serpoRole] = await Promise.all([
    requiredRole(ROLES.TEKNISI),
    requiredRole(ROLES.SERPO),
  ]);
  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID}-SERPO`,
      email: `${RUN_ID.toLowerCase()}@test.local`,
      password: "not-used-in-test",
      isActive: true,
      roleId: technicianRole.id,
      additionalRoles: { create: { roleId: serpoRole.id } },
    },
    select: { id: true, name: true },
  });
  cleanup.userIds.push(user.id);
  return user;
}

function serpoActor(user) {
  return {
    id: user.id,
    name: user.name,
    roleName: ROLES.TEKNISI,
    permissions: [
      ...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI],
      ...ROLE_PERMISSIONS_MAP[ROLES.SERPO],
    ],
    additionalRoles: [{ name: ROLES.SERPO }],
  };
}

test("Aktivitas Terminasi: timeline, foto opsional, hapus saat PROSES, wajib sebelum DONE", async (t) => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";

  try {
    const serpoUser = await createSerpoTechnician();
    const actor = serpoActor(serpoUser);
    const helpdeskRole = await requiredRole(ROLES.HELPDESK);
    const helpdeskUser = await prisma.user.create({
      data: {
        name: `${RUN_ID}-HELPDESK`,
        email: `${RUN_ID.toLowerCase()}-helpdesk@test.local`,
        password: "not-used-in-test",
        isActive: true,
        roleId: helpdeskRole.id,
      },
      select: { id: true, name: true },
    });
    cleanup.userIds.push(helpdeskUser.id);
    const verifier = {
      id: helpdeskUser.id,
      name: helpdeskUser.name,
      roleName: ROLES.HELPDESK,
      permissions: [...ROLE_PERMISSIONS_MAP[ROLES.HELPDESK]],
    };
    const payload = createTicketSchema.parse({
      type: "TERMINASI",
      aktivitas: `${RUN_ID} Pembukaan Jalur`,
    });
    const ticket = await createTicket({ actor, data: payload, meta: {} });
    cleanup.ticketIds.push(ticket.id);

    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

    await t.test("keterangan wajib diisi", async () => {
      await assert.rejects(
        saveTicketTerminationActivity({
          actor,
          ticketId: ticket.id,
          description: "   ",
          meta: {},
        }),
        (error) => error.statusCode === 400
      );
    });

    await t.test("tiket TERMINASI tidak bisa DONE tanpa Aktivitas Terminasi", async () => {
      await assert.rejects(
        completeTicket({
          actor,
          ticketId: ticket.id,
          confirmNoMaterial: true,
          generalNotes: "Selesai",
          latitude: -6.2,
          longitude: 106.8,
          meta: {},
        }),
        (error) =>
          error.statusCode === 409 && /Aktivitas Terminasi/.test(error.message)
      );
    });

    let firstActivity = null;
    await t.test("simpan aktivitas dengan keterangan dan foto opsional", async () => {
      firstActivity = await saveTicketTerminationActivity({
        actor,
        ticketId: ticket.id,
        description: "Penarikan kabel dari ODP",
        file: {
          buffer: fakeJpeg,
          mimeType: "image/jpeg",
          name: "aktivitas-1.jpg",
        },
        meta: {},
      });
      assert.ok(firstActivity.id);
      assert.equal(firstActivity.description, "Penarikan kabel dari ODP");
      assert.ok(firstActivity.createdAt);
      assert.equal(firstActivity.createdBy.id, serpoUser.id);
      assert.equal(firstActivity.hasPhoto, true);
      assert.ok(firstActivity.photoUrl);

      const file = await getTicketTerminationActivityFile({
        user: actor,
        ticketId: ticket.id,
        activityId: firstActivity.id,
      });
      assert.equal(file.mimeType, "image/jpeg");
      assert.deepEqual(Buffer.from(file.buffer), fakeJpeg);

      const detail = await getTicketDetail({
        user: actor,
        ticketId: ticket.id,
      });
      assert.equal(detail.termination.activities.length, 1);
      assert.equal(detail.termination.activities[0].id, firstActivity.id);
      assert.equal(detail.evidences.length, 0, "Foto aktivitas tidak masuk kuota Foto Tiket");
    });

    let secondActivity = null;
    await t.test("simpan aktivitas kedua tanpa foto dan urutan timeline", async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      secondActivity = await saveTicketTerminationActivity({
        actor,
        ticketId: ticket.id,
        description: "Pemasangan konektor dan pengujian",
        meta: {},
      });
      assert.equal(secondActivity.hasPhoto, false);
      assert.equal(secondActivity.photoUrl, null);

      const detail = await getTicketDetail({
        user: actor,
        ticketId: ticket.id,
      });
      assert.deepEqual(
        detail.termination.activities.map((activity) => activity.description),
        [
          "Penarikan kabel dari ODP",
          "Pemasangan konektor dan pengujian",
        ]
      );
    });

    await t.test("hapus aktivitas hanya saat tiket PROSES", async () => {
      const removable = await saveTicketTerminationActivity({
        actor,
        ticketId: ticket.id,
        description: "Aktivitas sementara",
        meta: {},
      });

      await deleteTicketTerminationActivity({
        actor,
        ticketId: ticket.id,
        activityId: removable.id,
        meta: {},
      });

      const detail = await getTicketDetail({
        user: actor,
        ticketId: ticket.id,
      });
      assert.equal(
        detail.termination.activities.some(
          (activity) => activity.id === removable.id
        ),
        false
      );
      assert.equal(detail.termination.activities.length, 2);
    });

    await t.test("tiket bisa DONE setelah minimal 1 aktivitas; setelah DONE read-only", async () => {
      const submitted = await completeTicket({
        actor,
        ticketId: ticket.id,
        confirmNoMaterial: true,
        generalNotes: "Selesai",
        latitude: -6.2,
        longitude: 106.8,
        meta: {},
      });
      assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
      assert.equal(Number(submitted.termination.latitude), -6.2);
      assert.equal(Number(submitted.termination.longitude), 106.8);
      assert.match(
        submitted.termination.mapUrl,
        /^https:\/\/maps\.google\.com\/\?q=-6\.2,106\.8$/
      );

      await assert.rejects(
        saveTicketTerminationActivity({
          actor,
          ticketId: ticket.id,
          description: "Tidak boleh saat menunggu verifikasi",
          meta: {},
        }),
        (error) => error.statusCode === 409
      );

      const completed = await verifyTicket({
        actor: verifier,
        ticketId: ticket.id,
        meta: {},
      });
      assert.equal(completed.status, "DONE");

      await assert.rejects(
        updateTicketLocation({
          actor,
          ticketId: ticket.id,
          latitude: -6.3,
          longitude: 106.9,
          meta: {},
        }),
        (error) =>
          error.statusCode === 409 &&
          /sudah selesai \(DONE\)/.test(error.message)
      );

      await assert.rejects(
        saveTicketTerminationActivity({
          actor,
          ticketId: ticket.id,
          description: "Tidak boleh setelah DONE",
          meta: {},
        }),
        (error) => error.statusCode === 409
      );

      await assert.rejects(
        deleteTicketTerminationActivity({
          actor,
          ticketId: ticket.id,
          activityId: firstActivity.id,
          meta: {},
        }),
        (error) => error.statusCode === 409
      );
    });
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});
