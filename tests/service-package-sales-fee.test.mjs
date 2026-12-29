import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  completeTicket,
  createTicket,
  getTicketDetail,
  verifyTicket,
} from "@/lib/ticket-service";
import {
  listServicePackages,
  updateServicePackageWithAudit,
} from "@/lib/service-catalog";
import { getOperationalReport } from "@/lib/operational-report-service";
import { createTicketSchema } from "@/lib/validations/ticket";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ensureCompletionPrerequisites } from "./helpers/complete-ticket-fixtures.mjs";

const RUN_ID = `TEST-FEE-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  packageIds: [],
  customerIds: [],
  userIds: [],
};

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityId: { in: cleanup.ticketIds } },
        { entityId: { in: cleanup.packageIds } },
        { entityId: { in: cleanup.customerIds } },
      ],
    },
  });
  await prisma.notification.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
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

test("fee sales paket tersimpan dan tiket instalasi memakai snapshot saat dibuat dan DONE", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";

  try {
    const creator = await prisma.user.findFirst({ select: { id: true } });
    assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

    const technicianRole = await prisma.role.findUnique({
      where: { name: ROLES.TEKNISI },
      select: { id: true },
    });
    assert.ok(technicianRole, "Role TEKNISI harus tersedia.");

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

    const pkg = await prisma.servicePackage.create({
      data: {
        name: `${RUN_ID}-PAKET-FEE`,
        speedMbps: 50,
        salesFee: 35000,
        isActive: true,
      },
      select: { id: true, name: true },
    });
    cleanup.packageIds.push(pkg.id);

    const listed = await listServicePackages({ search: pkg.name });
    assert.equal(listed.length, 1);
    assert.equal(listed[0].salesFee, 35000);

    const helpdeskActor = {
      id: creator.id,
      name: "Test Helpdesk",
      roleName: ROLES.HELPDESK,
      permissions: [
        PERMISSIONS.TICKETS_CREATE,
        PERMISSIONS.TICKETS_VIEW,
        PERMISSIONS.TICKETS_UPDATE_DONE,
        PERMISSIONS.TICKETS_VERIFY,
      ],
    };
    const technicianActor = {
      id: technician.id,
      name: technician.name,
      roleName: ROLES.TEKNISI,
      permissions: [
        PERMISSIONS.TICKETS_VIEW,
        PERMISSIONS.TICKETS_COMPLETE,
      ],
    };

    const created = await createTicket({
      actor: helpdeskActor,
      data: createTicketSchema.parse({
        type: "INSTALASI",
        layanan: "Migrasi",
        customerName: `${RUN_ID}-PELANGGAN`,
        packageId: pkg.id,
        salesName: "Sales Fee Test",
        assigneeId: technician.id,
      }),
      meta: {},
    });
    cleanup.ticketIds.push(created.id);

    assert.equal(created.status, "PROSES");
    assert.equal(created.salesFeeSnapshot, 35000);

    const updatedPackage = await updateServicePackageWithAudit({
      actor: { id: creator.id },
      packageId: pkg.id,
      data: {
        name: pkg.name,
        speedMbps: 50,
        salesFee: 50000,
        description: null,
        isActive: true,
      },
      meta: {},
    });
    assert.equal(updatedPackage.salesFee, 50000);

    await ensureCompletionPrerequisites(created.id, technician.id);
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
    assert.equal(submitted.salesFeeSnapshot, 50000);
    assert.equal(submitted.customerId, null);

    const completed = await verifyTicket({
      actor: helpdeskActor,
      ticketId: created.id,
      meta: {},
    });
    assert.equal(completed.status, "DONE");
    assert.equal(completed.salesFeeSnapshot, 50000);
    if (completed.customerId) cleanup.customerIds.push(completed.customerId);

    await updateServicePackageWithAudit({
      actor: { id: creator.id },
      packageId: pkg.id,
      data: {
        name: pkg.name,
        speedMbps: 50,
        salesFee: 75000,
        description: null,
        isActive: true,
      },
      meta: {},
    });
    assert.equal(
      (
        await getTicketDetail({
          user: helpdeskActor,
          ticketId: created.id,
        })
      ).salesFeeSnapshot,
      75000,
      "Perubahan fee master harus menyinkronkan snapshot tiket instalasi terkait."
    );

    const report = await getOperationalReport({});
    const packageRow = report.instalasi.packages.find(
      (row) => row.name === pkg.name
    );
    assert.ok(packageRow, "Paket tiket instalasi harus tampil di laporan.");
    assert.equal(packageRow.count, 1);
    assert.equal(packageRow.fee, 75000);
    assert.equal(packageRow.totalFee, 75000);
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});
