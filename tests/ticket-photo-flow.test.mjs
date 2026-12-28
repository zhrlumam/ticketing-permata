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
  MAX_TICKET_EVIDENCE_COUNT,
  TICKET_EVIDENCE_CATEGORIES,
  getRequiredTicketEvidenceCategories,
} from "@/lib/ticket-constants";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { getPeriodKey } from "@/lib/ticket-period";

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

test("kategori foto wajib hanya untuk Maintenance dan Instalasi Baru", () => {
  assert.equal(MAX_TICKET_EVIDENCE_COUNT, 3);
  assert.deepEqual(
    getRequiredTicketEvidenceCategories({ type: "MAINTENANCE" }),
    [TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER, TICKET_EVIDENCE_CATEGORIES.PENDUKUNG]
  );
  assert.deepEqual(
    getRequiredTicketEvidenceCategories({
      type: "INSTALASI",
      installation: { layanan: "Instalasi Baru" },
    }),
    [TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER, TICKET_EVIDENCE_CATEGORIES.PENDUKUNG]
  );
  assert.deepEqual(
    getRequiredTicketEvidenceCategories({
      type: "INSTALASI",
      installation: { layanan: "Migrasi" },
    }),
    []
  );
  assert.deepEqual(
    getRequiredTicketEvidenceCategories({ type: "LAPORAN_KHUSUS" }),
    []
  );
  assert.deepEqual(
    getRequiredTicketEvidenceCategories({ type: "TERMINASI" }),
    []
  );
});

test("foto tiket maksimal 3, kategori wajib, dan foto rumah masuk data pelanggan", async (t) => {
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

  await t.test("tiket umum maksimal 3 foto, foto keempat ditolak", async () => {
    const ticket = await createProcessingTicket({
      type: "LAPORAN_KHUSUS",
    });

    for (let index = 1; index <= MAX_TICKET_EVIDENCE_COUNT; index += 1) {
      const saved = await savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.BUKTI,
        name: `bukti-${index}.jpg`,
      });
      assert.equal(saved.category, TICKET_EVIDENCE_CATEGORIES.BUKTI);
    }

    await assert.rejects(
      savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.BUKTI,
        name: "bukti-4.jpg",
      }),
      (error) => error.statusCode === 409 && /Maksimal 3 foto/.test(error.message)
    );

    const detail = await getTicketDetail({ user: actor, ticketId: ticket.id });
    assert.equal(detail.evidences.length, 3);
  });

  await t.test("Maintenance wajib foto rumah + pendukung, kategori lain ditolak", async () => {
    const customer = await prisma.customer.create({
      data: {
        name: `${RUN_ID} Customer Maintenance`,
        mapUrl: null,
      },
      select: { id: true, name: true },
    });
    cleanup.customerIds.push(customer.id);

    const ticket = await createProcessingTicket({
      type: "MAINTENANCE",
      customerId: customer.id,
      customerName: customer.name,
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
        /Foto Rumah Customer/.test(error.message) &&
        /Foto Pendukung/.test(error.message)
    );

    await assert.rejects(
      savePhoto(ticket.id, {
        category: TICKET_EVIDENCE_CATEGORIES.BUKTI,
        name: "umum.jpg",
      }),
      (error) => error.statusCode === 400
    );

    const housePhoto = await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
      name: "rumah.jpg",
      latitude: "-6.2000001",
      longitude: "106.8000001",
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
        error.statusCode === 409 && /Foto Pendukung/.test(error.message)
    );

    await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
      name: "pendukung.jpg",
    });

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

    // Tiket menunggu verifikasi sudah ditutup buku: foto tidak dapat ditambah maupun dihapus.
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
        category: TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
        name: "setelah-done.jpg",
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

  await t.test("Instalasi Baru wajib foto; data pelanggan baru membawa foto rumah + long/lat/maps", async () => {
    const ticket = await createProcessingTicket({
      type: "INSTALASI",
      customerName: `${RUN_ID} Pelanggan Instalasi Baru`,
      installation: { layanan: "Instalasi Baru" },
    });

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
        error.statusCode === 409 &&
        /Foto Rumah Customer/.test(error.message) &&
        /Foto Pendukung/.test(error.message)
    );

    const housePhoto = await savePhoto(ticket.id, {
      category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
      name: "rumah-instalasi.jpg",
      latitude: "-6.3000001",
      longitude: "106.9000001",
    });
    assert.equal(housePhoto.mapUrl, "https://www.google.com/maps?q=-6.3000001,106.9000001");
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
