import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  completeTicket,
  createTicket,
  getTicketDetail,
  updateTicket,
  verifyTicket,
} from "@/lib/ticket-service";
import { createTicketSchema } from "@/lib/validations/ticket";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ensureCompletionPrerequisites } from "./helpers/complete-ticket-fixtures.mjs";

const RUN_ID = `TEST-PKGCHG-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  customerIds: [],
  packageIds: [],
};

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityId: { in: cleanup.ticketIds } },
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
  await prisma.$disconnect();
});

test("perubahan paket otomatis untuk Upgrade/Downgrade saat tiket DONE", async (t) => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

  const packageLow = await prisma.servicePackage.create({
    data: { name: `${RUN_ID} PAKET 10 MBPS`, speedMbps: 10, isActive: true },
    select: { id: true, name: true },
  });
  cleanup.packageIds.push(packageLow.id);

  const packageHigh = await prisma.servicePackage.create({
    data: { name: `${RUN_ID} PAKET 50 MBPS`, speedMbps: 50, isActive: true },
    select: { id: true, name: true },
  });
  cleanup.packageIds.push(packageHigh.id);

  async function createCustomer(name, pkg) {
    const customer = await prisma.customer.create({
      data: {
        name: `${RUN_ID} ${name}`,
        packageId: pkg.id,
        packageName: pkg.name,
      },
      select: { id: true, name: true },
    });
    cleanup.customerIds.push(customer.id);
    return customer;
  }

  const helpdeskActor = {
    id: creator.id,
    name: "Test Helpdesk",
    roleName: ROLES.HELPDESK,
    permissions: [
      PERMISSIONS.TICKETS_CREATE,
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_UPDATE_DONE,
      PERMISSIONS.TICKETS_VERIFY,
    ],
  };
  const technicianActor = {
    id: creator.id,
    name: "Test Technician",
    roleName: ROLES.TEKNISI,
    permissions: [PERMISSIONS.TICKETS_VIEW, PERMISSIONS.TICKETS_COMPLETE],
  };

  async function createSpecialTicket({ customer, layanan, toPackageId }) {
    const parsed = createTicketSchema.parse({
      type: "LAPORAN_KHUSUS",
      layanan,
      customerId: customer.id,
      ...(toPackageId ? { toPackageId } : {}),
    });
    const created = await createTicket({
      actor: helpdeskActor,
      data: parsed,
      meta: {},
    });
    cleanup.ticketIds.push(created.id);

    await prisma.ticket.update({
      where: { id: created.id },
      data: { status: "PROSES" },
    });
    await prisma.ticketAssignment.create({
      data: {
        ticketId: created.id,
        technicianId: creator.id,
        status: "DIAMBIL",
      },
    });

    return created;
  }

  async function completeAsTechnician(ticketId) {
    await ensureCompletionPrerequisites(ticketId, technicianActor.id);
    return completeTicket({
      actor: technicianActor,
      ticketId,
      confirmNoMaterial: true,
      generalNotes: "Selesai",
      latitude: -6.2,
      longitude: 106.8,
      meta: {},
    });
  }

  async function verifyAsHelpdesk(ticketId) {
    return verifyTicket({
      actor: helpdeskActor,
      ticketId,
      meta: {},
    });
  }

  await t.test("schema menolak Upgrade tanpa paket tujuan", () => {
    const customerId = cleanup.customerIds[0] || creator.id;
    const parsed = createTicketSchema.safeParse({
      type: "LAPORAN_KHUSUS",
      layanan: "Upgrade",
      customerId,
    });
    assert.equal(parsed.success, false);
    assert.ok(
      parsed.error.issues.some(
        (issue) => issue.path.join(".") === "toPackageId"
      )
    );
  });

  let upgradeTicketId = null;
  let upgradeCustomerId = null;

  await t.test("Upgrade menerapkan paket tujuan ke data pelanggan saat DONE", async () => {
    const customer = await createCustomer("Upgrade", packageLow);
    upgradeCustomerId = customer.id;

    const ticket = await createSpecialTicket({
      customer,
      layanan: "Upgrade",
      toPackageId: packageHigh.id,
    });
    upgradeTicketId = ticket.id;

    assert.equal(ticket.specialReport?.fromPackageName, packageLow.name);
    assert.equal(ticket.specialReport?.toPackageName, packageHigh.name);
    assert.equal(ticket.specialReport?.packageChangedAt || null, null);

    const beforeDone = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: { packageId: true, packageName: true },
    });
    assert.equal(beforeDone.packageId, packageLow.id);

    const submitted = await completeAsTechnician(ticket.id);
    assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
    assert.equal(submitted.specialReport?.packageChangedAt || null, null);

    const completed = await verifyAsHelpdesk(ticket.id);
    assert.equal(completed.status, "DONE");
    assert.equal(
      completed.specialReport?.toPackageName,
      packageHigh.name
    );
    assert.ok(completed.specialReport?.packageChangedAt);
    assert.equal(
      completed.specialReport?.packageChangedById,
      creator.id
    );

    const afterDone = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: { packageId: true, packageName: true },
    });
    assert.equal(afterDone.packageId, packageHigh.id);
    assert.equal(afterDone.packageName, packageHigh.name);

    const activity = await prisma.ticketActivity.findFirst({
      where: { ticketId: ticket.id, action: "PAKET_PELANGGAN_DIUBAH" },
      select: { id: true },
    });
    assert.ok(activity, "Aktivitas perubahan paket tidak ditemukan.");
  });

  await t.test("Downgrade menerapkan paket tujuan yang lebih rendah saat DONE", async () => {
    const customer = await createCustomer("Downgrade", packageHigh);
    const ticket = await createSpecialTicket({
      customer,
      layanan: "Downgrade",
      toPackageId: packageLow.id,
    });

    await completeAsTechnician(ticket.id);
    await verifyAsHelpdesk(ticket.id);

    const afterDone = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: { packageId: true, packageName: true },
    });
    assert.equal(afterDone.packageId, packageLow.id);
    assert.equal(afterDone.packageName, packageLow.name);
  });

  await t.test("layanan lain tidak mengubah paket pelanggan", async () => {
    const customer = await createCustomer("Update Data", packageLow);
    const ticket = await createSpecialTicket({
      customer,
      layanan: "Update Data",
    });

    const submitted = await completeAsTechnician(ticket.id);
    assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
    assert.equal(submitted.specialReport?.toPackageId || null, null);
    assert.equal(submitted.specialReport?.packageChangedAt || null, null);

    const completed = await verifyAsHelpdesk(ticket.id);
    assert.equal(completed.status, "DONE");
    assert.equal(completed.specialReport?.toPackageId || null, null);
    assert.equal(completed.specialReport?.packageChangedAt || null, null);

    const afterDone = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: { packageId: true },
    });
    assert.equal(afterDone.packageId, packageLow.id);
  });

  await t.test("koreksi setelah paket diterapkan tidak mengubah paket tujuan", async () => {
    const parsed = createTicketSchema.parse({
      type: "LAPORAN_KHUSUS",
      layanan: "Upgrade",
      customerId: upgradeCustomerId,
      toPackageId: packageLow.id,
      correctionReason: "Koreksi data tiket setelah DONE",
    });

    const updated = await updateTicket({
      actor: helpdeskActor,
      ticketId: upgradeTicketId,
      data: parsed,
      meta: {},
    });
    assert.equal(updated.specialReport?.toPackageName, packageHigh.name);

    const customer = await prisma.customer.findUnique({
      where: { id: upgradeCustomerId },
      select: { packageId: true },
    });
    assert.equal(customer.packageId, packageHigh.id);

    const detail = await getTicketDetail({
      user: helpdeskActor,
      ticketId: upgradeTicketId,
    });
    assert.equal(detail.specialReport?.toPackage?.name, packageHigh.name);
  });
});
