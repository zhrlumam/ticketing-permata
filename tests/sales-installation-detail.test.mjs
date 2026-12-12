import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { createTicket, getTicketDetail } from "@/lib/ticket-service";
import { createTicketSchema } from "@/lib/validations/ticket";
import { PERMISSIONS } from "@/lib/rbac-constants";

const RUN_ID = `TEST-SALES-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  packageIds: [],
};

test.after(async () => {
  await prisma.notification.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
  });
  await prisma.ticket.deleteMany({
    where: { id: { in: cleanup.ticketIds } },
  });
  await prisma.servicePackage.deleteMany({
    where: { id: { in: cleanup.packageIds } },
  });
  await prisma.$disconnect();
});

function installationPayload(overrides = {}) {
  return {
    type: "INSTALASI",
    layanan: "Instalasi Baru",
    customerName: "Test Pelanggan Sales",
    customerPhone: "081200000000",
    customerAddress: "Jl. Test Sales",
    packageId: randomUUID(),
    ...overrides,
  };
}

test("SALES wajib diisi untuk Instalasi Baru", () => {
  const withoutSales = createTicketSchema.safeParse(
    installationPayload({ salesName: "" })
  );
  assert.equal(withoutSales.success, false);
  assert.ok(
    withoutSales.error.issues.some(
      (issue) =>
        issue.path.join(".") === "salesName" &&
        /SALES wajib diisi untuk Instalasi Baru/.test(issue.message)
    ),
    `Issue SALES tidak ditemukan: ${JSON.stringify(withoutSales.error.issues)}`
  );

  const withSales = createTicketSchema.safeParse(
    installationPayload({ salesName: "Sales Test" })
  );
  assert.equal(withSales.success, true, JSON.stringify(withSales.error?.issues));
  assert.equal(withSales.data.salesName, "Sales Test");

  // Layanan instalasi lain (Migrasi/Free) tetap boleh tanpa SALES.
  for (const layanan of ["Migrasi", "Free"]) {
    const parsed = createTicketSchema.safeParse(
      installationPayload({ layanan, salesName: "" })
    );
    assert.equal(
      parsed.success,
      true,
      `${layanan} tanpa SALES harus valid: ${JSON.stringify(parsed.error?.issues)}`
    );
  }
});

test("data SALES tampil di detail tiket instalasi baru", async () => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

  let servicePackage = await prisma.servicePackage.findFirst({
    where: { isActive: true },
    select: { id: true },
  });
  if (!servicePackage) {
    servicePackage = await prisma.servicePackage.create({
      data: { name: `${RUN_ID} Paket`, speedMbps: 50, isActive: true },
      select: { id: true },
    });
    cleanup.packageIds.push(servicePackage.id);
  }

  const actor = {
    id: creator.id,
    name: "Test Actor",
    roleName: "HELPDESK",
    permissions: [PERMISSIONS.TICKETS_CREATE, PERMISSIONS.TICKETS_VIEW],
  };

  const parsed = createTicketSchema.parse(
    installationPayload({
      layanan: "Instalasi Baru",
      packageId: servicePackage.id,
      salesName: "Sales Test",
    })
  );

  const created = await createTicket({ actor, data: parsed, meta: {} });
  cleanup.ticketIds.push(created.id);

  const detail = await getTicketDetail({ user: actor, ticketId: created.id });
  assert.equal(detail.type, "INSTALASI");
  assert.equal(detail.installation?.layanan, "Instalasi Baru");
  assert.equal(
    detail.salesName || detail.salesPartner?.name,
    "Sales Test",
    "SALES dari form wajib tampil di detail tiket instalasi baru."
  );
});
