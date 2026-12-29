import "dotenv/config";
import assert from "node:assert/strict";
import { unlink } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { serializeCustomer, getCustomerHousePhotoFile } from "@/lib/customer-service";
import {
  deleteTicketEvidence,
  saveTicketEvidence,
} from "@/lib/ticket-evidence-service";
import {
  completeTicket,
  getTicketDetail,
  verifyTicket,
} from "@/lib/ticket-service";
import {
  TICKET_EVIDENCE_CATEGORIES,
  getAllowedTicketEvidenceCategories,
  getRequiredTicketEvidenceCategories,
} from "@/lib/ticket-constants";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { getPeriodKey } from "@/lib/ticket-period";
import { ensureWorkActivity } from "./helpers/complete-ticket-fixtures.mjs";

const RUN_ID = `TEST-PHOTO-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  customerIds: [],
  userIds: [],
  areaIds: [],
};

test.after(async () => {
  const stored = await prisma.ticketEvidence.findMany({
    where: { ticketId: { in: cleanup.ticketIds } },
    select: { storagePath: true },
  });
  const storageRoot = path.join(process.cwd(), "storage");
  await Promise.all(
    stored.map((row) =>
      unlink(path.join(storageRoot, row.storagePath)).catch(() => {})
    )
  );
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
  await prisma.area.deleteMany({
    where: { id: { in: cleanup.areaIds } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: cleanup.userIds } },
  });
  await prisma.$disconnect();
});

test("semua tiket mewajibkan Foto Rumah Customer dan Foto Pendukung", () => {
  for (const type of [
    "LAPORAN_KHUSUS",
    "INSTALASI",
    "MAINTENANCE",
    "TERMINASI",
    "PEMELIHARAAN",
  ]) {
    assert.deepEqual(
      getRequiredTicketEvidenceCategories({ type }),
      [
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
      ],
      `Tiket ${type} wajib Foto Rumah Customer dan Foto Pendukung`
    );
    assert.deepEqual(
      getAllowedTicketEvidenceCategories({ type }),
      [
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
      ],
      `Tiket ${type} mengizinkan Foto Rumah Customer dan Foto Pendukung`
    );
  }
});

test("foto tiket: Foto Rumah Customer wajib, jumlah tidak dibatasi, foto rumah masuk data pelanggan", async (t) => {
  const technicianRole = await prisma.role.findUnique({
    where: { name: ROLES.TEKNISI },
    select: { id: true },
  });
  assert.ok(technicianRole, "Role TEKNISI harus tersedia di database.");

  const technician = await prisma.user.create({
    data: {
      name: `${RUN_ID}-TECH`,
      email: `${RUN_ID.toLowerCase()}@test.local`,
      password: "not-used-in-test",
      isActive: true,
      roleId: technicianRole.id,
    },
    select: { id: true, name: true },
  });
  cleanup.userIds.push(technician.id);

  const actor = {
    id: technician.id,
    name: technician.name,
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
      PERMISSIONS.TICKETS_TAKE,
      PERMISSIONS.TICKETS_COMPLETE,
    ],
  };
  const verifier = {
    id: technician.id,
    name: "Test Verifier",
    roleName: ROLES.SUPER_ADMIN,
    permissions: [],
  };

  const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

  let ticketCounter = 0;
  async function createProcessingTicket({
    type,
    customerId = null,
    customerName = `${RUN_ID} Pelanggan`,
    installation = null,
  }) {
    ticketCounter += 1;
    const ticket = await prisma.ticket.create({
      data: {
        ticketNumber: `${RUN_ID}-${ticketCounter}`,
        periodKey: getPeriodKey(new Date()),
        type,
        status: "PROSES",
        customerName,
        customerId,
        createdById: technician.id,
        ...(installation ? { installation: { create: installation } } : {}),
        assignments: {
          create: {
            technicianId: technician.id,
            status: "DIAMBIL",
            acceptedAt: new Date(),
          },
        },
      },
      select: { id: true, ticketNumber: true },
    });
    cleanup.ticketIds.push(ticket.id);
    return ticket;
  }

  async function savePhoto(ticketId, { category, name, latitude, longitude, mapUrl }) {
    return saveTicketEvidence({
      actor,
      ticketId,
      file: { buffer: fakeJpeg, mimeType: "image/jpeg", name },
      category,
      latitude,
      longitude,
      mapUrl,
      meta: {},
    });
  }

  await t.test("jumlah foto tidak dibatasi, Foto Pendukung diizinkan, kategori lama lain ditolak", async () => {
    const ticket = await createProcessingTicket({
      type: "LAPORAN_KHUSUS",
    });

    await assert.rejects(
      savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.BUKTI,
        name: "bukti-lama.jpg",
      }),
      (error) => error.statusCode === 400
    );
    await assert.rejects(
      savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.SEBELUM,
        name: "sebelum-lama.jpg",
      }),
      (error) => error.statusCode === 400
    );

    const pendukung = await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
      name: "pendukung-1.jpg",
    });
    assert.equal(pendukung.category, TICKET_EVIDENCE_CATEGORIES.PENDUKUNG);
    assert.equal(pendukung.categoryLabel, "Foto Pendukung");

    for (let index = 1; index <= 5; index += 1) {
      const saved = await savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        name: `rumah-${index}.jpg`,
      });
      assert.equal(saved.category, TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER);
    }

    const detail = await getTicketDetail({ user: actor, ticketId: ticket.id });
    assert.equal(detail.evidences.length, 6);
  });

  await t.test("Foto Rumah Customer tersimpan ke pelanggan dan wajib sebelum selesai", async () => {
    const customer = await prisma.customer.create({
      data: {
        name: `${RUN_ID} Customer Maintenance`,
        mapUrl: null,
        packageName: `${RUN_ID} Paket 50 Mbps`,
      },
      select: { id: true, name: true },
    });
    cleanup.customerIds.push(customer.id);

    const ticket = await createProcessingTicket({
      type: "MAINTENANCE",
      customerId: customer.id,
      customerName: customer.name,
    });
    await ensureWorkActivity(ticket.id, technician.id);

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
        /Foto Rumah Customer/.test(error.message) &&
        /Foto Pendukung/.test(error.message)
    );

    const housePhoto = await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
      name: "rumah.jpg",
      latitude: "-6.2000001",
      longitude: "106.8000001",
    });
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
        /Foto Pendukung/.test(error.message) &&
        !/Foto Rumah Customer/.test(error.message)
    );
    await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
      name: "pendukung.jpg",
    });
    assert.equal(housePhoto.category, TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER);
    assert.equal(
      housePhoto.mapUrl,
      "https://www.google.com/maps?q=-6.2000001,106.8000001"
    );

    const storedCustomer = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: {
        housePhotoPath: true,
        housePhotoMimeType: true,
        housePhotoUpdatedAt: true,
        latitude: true,
        longitude: true,
        mapUrl: true,
      },
    });
    assert.ok(storedCustomer.housePhotoPath);
    assert.equal(storedCustomer.housePhotoMimeType, "image/jpeg");
    assert.ok(storedCustomer.housePhotoUpdatedAt);
    assert.equal(Number(storedCustomer.latitude), -6.2000001);
    assert.equal(Number(storedCustomer.longitude), 106.8000001);
    assert.equal(
      storedCustomer.mapUrl,
      "https://www.google.com/maps?q=-6.2000001,106.8000001"
    );

    const customerForFile = await prisma.customer.findUnique({
      where: { id: customer.id },
    });
    const serialized = serializeCustomer({
      ...customerForFile,
      _count: { tickets: 1 },
    });
    assert.match(
      serialized.housePhotoUrl,
      new RegExp(`/api/customers/${customer.id}/house-photo/file`)
    );

    const file = await getCustomerHousePhotoFile(customer.id);
    assert.equal(file.mimeType, "image/jpeg");
    assert.deepEqual(Buffer.from(file.buffer), fakeJpeg);

    const detailWithCustomer = await getTicketDetail({
      user: actor,
      ticketId: ticket.id,
    });
    assert.match(
      detailWithCustomer.customer.housePhotoUrl,
      new RegExp(`/api/tickets/${ticket.id}/customer-house-photo/file`)
    );
    assert.equal(
      detailWithCustomer.customer.packageName,
      `${RUN_ID} Paket 50 Mbps`
    );
    assert.ok(detailWithCustomer.customer.mapUrl);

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
    assert.equal(submitted.evidences.length, 2);

    const customerBeforeLock = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: {
        housePhotoPath: true,
        housePhotoMimeType: true,
        housePhotoUpdatedAt: true,
      },
    });
    assert.ok(customerBeforeLock.housePhotoPath);

    await assert.rejects(
      savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        name: "setelah-menunggu.jpg",
      }),
      (error) => error.statusCode === 409
    );

    await assert.rejects(
      deleteTicketEvidence({
        actor,
        ticketId: ticket.id,
        evidenceId: housePhoto.id,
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
    assert.equal(completed.evidences.length, 2);

    const afterLockedDelete = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: {
        housePhotoPath: true,
        housePhotoMimeType: true,
        housePhotoUpdatedAt: true,
      },
    });
    assert.deepEqual(afterLockedDelete, customerBeforeLock);
    assert.equal(
      await prisma.ticketEvidence.count({ where: { ticketId: ticket.id } }),
      2
    );
  });

  await t.test("Instalasi Baru wajib Foto Rumah Customer; pelanggan baru membawa foto + koordinat", async () => {
    const ticket = await createProcessingTicket({
      type: "INSTALASI",
      customerName: `${RUN_ID} Pelanggan Instalasi Baru`,
      installation: { layanan: "Instalasi Baru" },
    });
    await ensureWorkActivity(ticket.id, technician.id);

    await assert.rejects(
      completeTicket({
        actor,
        ticketId: ticket.id,
        confirmNoMaterial: true,
        generalNotes: "Selesai",
        latitude: -6.3,
        longitude: 106.9,
        meta: {},
      }),
      (error) =>
        error.statusCode === 409 && /Foto Rumah Customer/.test(error.message)
    );

    const housePhoto = await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
      name: "rumah-instalasi.jpg",
      latitude: "-6.3000001",
      longitude: "106.9000001",
    });
    assert.equal(
      housePhoto.mapUrl,
      "https://www.google.com/maps?q=-6.3000001,106.9000001"
    );
    await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
      name: "pendukung-instalasi.jpg",
    });

    const submitted = await completeTicket({
      actor,
      ticketId: ticket.id,
      confirmNoMaterial: true,
      generalNotes: "Instalasi selesai",
      latitude: -6.3,
      longitude: 106.9,
      meta: {},
    });
    assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
    assert.equal(submitted.customerId, null);

    const completed = await verifyTicket({
      actor: verifier,
      ticketId: ticket.id,
      meta: {},
    });
    assert.equal(completed.status, "DONE");
    assert.ok(completed.customerId);
    cleanup.customerIds.push(completed.customerId);

    const customer = await prisma.customer.findUnique({
      where: { id: completed.customerId },
      select: {
        name: true,
        housePhotoPath: true,
        housePhotoMimeType: true,
        housePhotoUpdatedAt: true,
        latitude: true,
        longitude: true,
        mapUrl: true,
      },
    });
    assert.ok(customer.housePhotoPath);
    assert.equal(customer.housePhotoMimeType, "image/jpeg");
    assert.ok(customer.housePhotoUpdatedAt);
    assert.equal(Number(customer.latitude), -6.3000001);
    assert.equal(Number(customer.longitude), 106.9000001);
    assert.equal(
      customer.mapUrl,
      "https://www.google.com/maps?q=-6.3000001,106.9000001"
    );
  });

  await t.test("tiket tanpa relasi pelanggan tetap dapat menyimpan Foto Rumah Customer", async () => {
    const ticket = await createProcessingTicket({
      type: "PEMELIHARAAN",
      customerName: `${RUN_ID} Pemeliharaan`,
    });
    const saved = await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
      name: "rumah-pemeliharaan.jpg",
    });
    assert.equal(saved.ticketId, ticket.id);
    const detail = await getTicketDetail({ user: actor, ticketId: ticket.id });
    assert.equal(detail.evidences.length, 1);
    assert.equal(
      detail.evidences[0].category,
      TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER
    );
  });

  await t.test(
    "pelanggan baru dari tiket Instalasi memakai prefix kode area",
    async () => {
      const area = await prisma.area.create({
        data: {
          code: `STM${Date.now().toString().slice(-5)}`,
          name: "Area Uji Prefix",
        },
        select: { id: true, code: true },
      });
      cleanup.areaIds.push(area.id);

      const ticket = await createProcessingTicket({
        type: "INSTALASI",
        customerName: "ANIK",
        installation: { layanan: "Migrasi", areaId: area.id },
      });
      await ensureWorkActivity(ticket.id, technician.id);
      await savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        name: "rumah-prefix.jpg",
      });
      await savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
        name: "pendukung-prefix.jpg",
      });

      const submitted = await completeTicket({
        actor,
        ticketId: ticket.id,
        confirmNoMaterial: true,
        generalNotes: "Instalasi selesai",
        latitude: -6.3,
        longitude: 106.9,
        meta: {},
      });
      assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
      assert.equal(submitted.customerId, null);

      const completed = await verifyTicket({
        actor: verifier,
        ticketId: ticket.id,
        meta: {},
      });
      assert.equal(completed.status, "DONE");
      assert.ok(completed.customerId);
      cleanup.customerIds.push(completed.customerId);

      const customer = await prisma.customer.findUnique({
        where: { id: completed.customerId },
        select: { name: true, areaId: true },
      });
      assert.equal(customer.name, `${area.code} - ANIK`);
      assert.equal(customer.areaId, area.id);
    }
  );
});
