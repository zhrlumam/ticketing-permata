import "dotenv/config";
import assert from "node:assert/strict";
import { access, unlink } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  completeTicket,
  createTicket,
  getTicketDetail,
  verifyTicket,
} from "@/lib/ticket-service";
import {
  deleteTicketInstallationActivity,
  getTicketInstallationActivityFile,
  saveTicketInstallationActivity,
} from "@/lib/ticket-installation-activity-service";
import { createTicketSchema } from "@/lib/validations/ticket";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";

const RUN_ID = `TEST-INSTACT-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  userIds: [],
  packageIds: [],
  customerIds: [],
};

test.after(async () => {
  const activities = await prisma.ticketInstallationActivity.findMany({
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
        { entityId: { in: cleanup.customerIds } },
      ],
    },
  });
  await prisma.ticket.deleteMany({
    where: { id: { in: cleanup.ticketIds } },
  });
  await prisma.customer.deleteMany({
    where: { id: { in: cleanup.customerIds } },
  });
  await prisma.servicePackage.deleteMany({
    where: { id: { in: cleanup.packageIds } },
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

test("Aktivitas Instalasi: timeline, foto opsional, hapus saat PROSES, wajib sebelum DONE", async (t) => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";

  try {
    const serpoUser = await createSerpoTechnician();
    const actor = serpoActor(serpoUser);

    let servicePackage = await prisma.servicePackage.findFirst({
      where: { isActive: true },
      select: { id: true },
    });
    if (!servicePackage) {
      servicePackage = await prisma.servicePackage.create({
        data: { name: `${RUN_ID}-PAKET`, speedMbps: 50, isActive: true },
        select: { id: true },
      });
      cleanup.packageIds.push(servicePackage.id);
    }

    const ticket = await createTicket({
      actor,
      data: createTicketSchema.parse({
        type: "INSTALASI",
        layanan: "Migrasi",
        customerName: `${RUN_ID} Lembaga`,
        packageId: servicePackage.id,
      }),
      meta: {},
    });
    cleanup.ticketIds.push(ticket.id);

    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

    await t.test("keterangan aktivitas Instalasi wajib diisi", async () => {
      await assert.rejects(
        saveTicketInstallationActivity({
          actor,
          ticketId: ticket.id,
          description: "   ",
          meta: {},
        }),
        (error) => error.statusCode === 400
      );
    });

    await t.test("tiket INSTALASI tidak bisa DONE tanpa Aktivitas Instalasi", async () => {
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
          error.statusCode === 409 &&
          /Aktivitas Instalasi/.test(error.message)
      );
    });

    let firstActivity = null;
    let removable = null;

    await t.test("simpan aktivitas dengan foto opsional dan ambil file", async () => {
      firstActivity = await saveTicketInstallationActivity({
        actor,
        ticketId: ticket.id,
        description: "Pemasangan kabel dari ODP ke rumah customer",
        file: {
          buffer: fakeJpeg,
          mimeType: "image/jpeg",
          name: "aktivitas-instalasi.jpg",
        },
        meta: {},
      });
      assert.ok(firstActivity.id);
      assert.equal(firstActivity.hasPhoto, true);
      assert.match(
        firstActivity.photoUrl,
        new RegExp(`/api/tickets/${ticket.id}/installation-activities/${firstActivity.id}/file$`)
      );

      const detail = await getTicketDetail({ user: actor, ticketId: ticket.id });
      assert.equal(detail.type, "INSTALASI");
      assert.equal(detail.installation?.activities?.length, 1);
      assert.equal(
        detail.installation.activities[0].description,
        "Pemasangan kabel dari ODP ke rumah customer"
      );
      assert.equal(detail.installation.activities[0].createdBy.id, serpoUser.id);

      const file = await getTicketInstallationActivityFile({
        user: actor,
        ticketId: ticket.id,
        activityId: firstActivity.id,
      });
      assert.equal(file.mimeType, "image/jpeg");
      assert.equal(file.fileName, "aktivitas-instalasi.jpg");
      assert.deepEqual(Buffer.from(file.buffer), fakeJpeg);

      const detailRow = await prisma.ticketInstallationActivity.findUnique({
        where: { id: firstActivity.id },
        select: { photoPath: true },
      });
      assert.ok(detailRow?.photoPath);
      await access(path.join(process.cwd(), "storage", detailRow.photoPath));

      const ticketActivity = await prisma.ticketActivity.findFirst({
        where: {
          ticketId: ticket.id,
          action: "AKTIVITAS_INSTALASI_DITAMBAHKAN",
        },
        select: { id: true },
      });
      assert.ok(ticketActivity);
    });

    await t.test("simpan aktivitas kedua tanpa foto dan hapus saat PROSES", async () => {
      removable = await saveTicketInstallationActivity({
        actor,
        ticketId: ticket.id,
        description: "Pengujian koneksi selesai",
        meta: {},
      });
      assert.equal(removable.hasPhoto, false);

      const detailBeforeDelete = await getTicketDetail({
        user: actor,
        ticketId: ticket.id,
      });
      assert.equal(detailBeforeDelete.installation?.activities?.length, 2);

      const deleted = await deleteTicketInstallationActivity({
        actor,
        ticketId: ticket.id,
        activityId: removable.id,
        meta: {},
      });
      assert.equal(deleted.id, removable.id);

      const detailAfterDelete = await getTicketDetail({
        user: actor,
        ticketId: ticket.id,
      });
      assert.equal(detailAfterDelete.installation?.activities?.length, 1);
      assert.equal(
        detailAfterDelete.installation.activities[0].id,
        firstActivity.id
      );
    });

    await t.test("tiket INSTALASI dapat DONE setelah minimal 1 aktivitas; setelah DONE read-only", async () => {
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
      assert.equal(submitted.installation?.activities?.length, 1);
      assert.equal(submitted.installationActivityEnabled, true);

      const helpdeskRole = await requiredRole(ROLES.HELPDESK);
      const helpdeskUser = await prisma.user.create({
        data: {
          name: `${RUN_ID}-VERIFIER`,
          email: `${RUN_ID.toLowerCase()}-verifier@test.local`,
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
      const completed = await verifyTicket({
        actor: verifier,
        ticketId: ticket.id,
        meta: {},
      });
      assert.equal(completed.status, "DONE");
      assert.equal(completed.installation?.activities?.length, 1);
      if (completed.customerId) cleanup.customerIds.push(completed.customerId);

      await assert.rejects(
        saveTicketInstallationActivity({
          actor,
          ticketId: ticket.id,
          description: "Tidak boleh setelah DONE",
          meta: {},
        }),
        (error) => error.statusCode === 409
      );

      await assert.rejects(
        deleteTicketInstallationActivity({
          actor,
          ticketId: ticket.id,
          activityId: firstActivity.id,
          meta: {},
        }),
        (error) => error.statusCode === 409
      );

      const stillThere = await prisma.ticketInstallationActivity.count({
        where: { ticketId: ticket.id },
      });
      assert.equal(stillThere, 1);
    });
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});

test("tiket INSTALASI non-SERPO tidak memiliki Aktivitas Instalasi dan tidak mewajibkannya", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";

  try {
    const [technicianRole, helpdeskRole] = await Promise.all([
      requiredRole(ROLES.TEKNISI),
      requiredRole(ROLES.HELPDESK),
    ]);
    const technician = await prisma.user.create({
      data: {
        name: `${RUN_ID}-TEKNISI`,
        email: `${RUN_ID.toLowerCase()}-teknisi@test.local`,
        password: "not-used-in-test",
        isActive: true,
        roleId: technicianRole.id,
      },
      select: { id: true, name: true },
    });
    cleanup.userIds.push(technician.id);
    const helpdesk = await prisma.user.create({
      data: {
        name: `${RUN_ID}-HELPDESK`,
        email: `${RUN_ID.toLowerCase()}-helpdesk@test.local`,
        password: "not-used-in-test",
        isActive: true,
        roleId: helpdeskRole.id,
      },
      select: { id: true, name: true },
    });
    cleanup.userIds.push(helpdesk.id);

    let servicePackage = await prisma.servicePackage.findFirst({
      where: { isActive: true },
      select: { id: true },
    });
    if (!servicePackage) {
      servicePackage = await prisma.servicePackage.create({
        data: { name: `${RUN_ID}-PAKET-NON-SERPO`, speedMbps: 50, isActive: true },
        select: { id: true },
      });
      cleanup.packageIds.push(servicePackage.id);
    }

    const helpdeskActor = {
      id: helpdesk.id,
      name: helpdesk.name,
      roleName: ROLES.HELPDESK,
      permissions: [
        ...ROLE_PERMISSIONS_MAP[ROLES.HELPDESK],
        PERMISSIONS.TICKETS_VIEW,
      ],
    };
    const technicianActor = {
      id: technician.id,
      name: technician.name,
      roleName: ROLES.TEKNISI,
      permissions: [...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI]],
      additionalRoles: [],
    };

    const created = await createTicket({
      actor: helpdeskActor,
      data: createTicketSchema.parse({
        type: "INSTALASI",
        layanan: "Migrasi",
        customerName: `${RUN_ID} Pelanggan Non SERPO`,
        packageId: servicePackage.id,
        assigneeId: technician.id,
      }),
      meta: {},
    });
    cleanup.ticketIds.push(created.id);

    assert.equal(created.status, "PROSES");
    assert.equal(created.installationActivityEnabled, false);
    assert.equal(created.assignments[0].technicianId, technician.id);

    await assert.rejects(
      saveTicketInstallationActivity({
        actor: technicianActor,
        ticketId: created.id,
        description: "Tidak boleh untuk tiket non-SERPO",
        meta: {},
      }),
      (error) =>
        error.statusCode === 409 && /role tambahan SERPO/.test(error.message)
    );

    const submitted = await completeTicket({
      actor: technicianActor,
      ticketId: created.id,
      confirmNoMaterial: true,
      generalNotes: "Selesai",
      latitude: -6.2,
      longitude: 106.8,
      meta: {},
    });
    assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
    assert.equal(submitted.installationActivityEnabled, false);

    const completed = await verifyTicket({
      actor: helpdeskActor,
      ticketId: created.id,
      meta: {},
    });
    assert.equal(completed.status, "DONE");
    assert.equal(completed.installationActivityEnabled, false);
    if (completed.customerId) cleanup.customerIds.push(completed.customerId);
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});
