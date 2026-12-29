import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { getPeriodKey } from "@/lib/ticket-period";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import {
  forceDeleteTicket,
  getTicketDetail,
  updateTicketNoMaterialNote,
} from "@/lib/ticket-service";
import {
  deleteMaintenanceObjectWithAudit,
  updateMaintenanceObjectWithAudit,
} from "@/lib/maintenance-object-service";
import {
  createNocReportSchema,
  normalizeNocNetworkEntryType,
} from "@/lib/validations/noc-report";
import {
  getNocTextQualityError,
  isNocGibberish,
} from "@/lib/noc-content-validation";
import { getPeriodRecap } from "@/lib/period-recap-service";
import { listMaterialUsageReport } from "@/lib/material-report-service";
import {
  getInventoryReportSummary,
  listInventoryTransactionReport,
} from "@/lib/inventory-report-service";
import { listInventoryTransactions } from "@/lib/inventory-service";
import {
  markUserOffline,
  recordUserHeartbeat,
} from "@/lib/online-presence-service";
import {
  deleteNocReportWithAudit,
  updateNocReportWithAudit,
} from "@/lib/noc-report-service";
import { notifyUsers } from "@/lib/notification-service";

const RUN_ID = `TEST-MEDIUM-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  userIds: [],
  activityIds: [],
  objectIds: [],
  partnerIds: [],
  customerIds: [],
  notificationIds: [],
  auditEntityIds: [],
};

const superAdminActor = (user) => ({
  id: user.id,
  name: "Test Super Admin",
  roleName: ROLES.SUPER_ADMIN,
  permissions: [],
});

async function getAnyUser() {
  const user = await prisma.user.findFirst({ select: { id: true, name: true } });
  assert.ok(user, "Butuh minimal satu user di database.");
  return user;
}

async function createTestUser(suffix) {
  const role = await prisma.role.findUnique({
    where: { name: ROLES.NOC },
    select: { id: true },
  });
  assert.ok(role, "Role NOC harus tersedia.");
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

test.after(async () => {
  await prisma.notification.deleteMany({
    where: {
      OR: [
        { id: { in: cleanup.notificationIds } },
        { userId: { in: cleanup.userIds } },
        { ticketId: { in: cleanup.ticketIds } },
      ],
    },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityId: { in: cleanup.auditEntityIds } },
        { entityId: { in: cleanup.ticketIds } },
        { entityId: { in: cleanup.objectIds } },
        { entityId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await prisma.nocActivity.deleteMany({
    where: { id: { in: cleanup.activityIds } },
  });
  await prisma.maintenanceObject.deleteMany({
    where: { id: { in: cleanup.objectIds } },
  });
  await prisma.partner.deleteMany({
    where: { id: { in: cleanup.partnerIds } },
  });
  await prisma.customer.deleteMany({
    where: { id: { in: cleanup.customerIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  await prisma.$disconnect();
});

test("validasi NOC: kode teknis valid, Subnet contiguous, Gateway tanpa CIDR", () => {
  for (const sample of [
    "10.20.0.5/24",
    "VLAN 513",
    "CRS328-24G",
    "Gi0/1/2",
    "Switch Core",
    "CCTV",
    "Perbaikan koneksi jaringan",
    "ODP-PDG-01",
  ]) {
    assert.equal(isNocGibberish(sample), false, `"${sample}" harus valid`);
  }
  for (const invalid of ["asdf", "test", "qwerty", "xxxx", "-"]) {
    assert.equal(isNocGibberish(invalid), true, `"${invalid}" harus ditolak`);
  }
  assert.equal(
    getNocTextQualityError("Perbaikan koneksi jaringan", {
      label: "Uraian",
      minLength: 10,
    }),
    null
  );
  assert.equal(normalizeNocNetworkEntryType("IP"), "IP Address");
  assert.equal(normalizeNocNetworkEntryType("vlan"), "VLAN");

  const base = {
    activityId: randomUUID(),
    workDescription: "Konfigurasi jaringan ODP",
  };
  assert.equal(
    createNocReportSchema.safeParse({
      ...base,
      networkEntries: [
        { type: "Subnet", value: "255.255.255.0" },
        { type: "Subnet", value: "/24" },
        { type: "Gateway", value: "10.20.0.1" },
      ],
    }).success,
    true
  );
  assert.equal(
    createNocReportSchema.safeParse({
      ...base,
      networkEntries: [{ type: "Subnet", value: "10.20.0.5" }],
    }).success,
    false
  );
  assert.equal(
    createNocReportSchema.safeParse({
      ...base,
      networkEntries: [{ type: "Subnet", value: "255.0.255.0" }],
    }).success,
    false
  );
  assert.equal(
    createNocReportSchema.safeParse({
      ...base,
      networkEntries: [{ type: "Gateway", value: "10.20.0.1/24" }],
    }).success,
    false
  );
});

test("PEMELIHARAAN: mapUrl, keteranganObjek, catatanHasil, dan label objek custom", async () => {
  const user = await getAnyUser();
  const objectCode = `${RUN_ID.replace(/[^A-Z0-9]+/g, "_")}_OBJ`;
  const object = await prisma.maintenanceObject.create({
    data: {
      code: objectCode,
      name: `${RUN_ID} Objek Custom`,
      isActive: true,
    },
    select: { id: true, code: true, name: true },
  });
  cleanup.objectIds.push(object.id);

  const ticketId = randomUUID();
  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-P1`,
      periodKey: getPeriodKey(new Date()),
      type: "PEMELIHARAAN",
      status: "DONE",
      customerName: `${RUN_ID} Pemeliharaan`,
      createdById: user.id,
      completedAt: new Date(),
      pemeliharaan: {
        create: {
          lokasi: "Area Barat",
          alamatLengkap: "Jl. Test",
          objek: object.code,
          namaObjek: "OBJ-01",
          keteranganObjek: "Objek uji",
          jenisPemeliharaan: "Preventive Maintenance",
          uraianPekerjaan: "Pemeriksaan rutin",
          catatanHasil: "Semua normal",
          mapUrl: "https://maps.google.com/?q=-6.2,106.8",
        },
      },
    },
  });
  cleanup.ticketIds.push(ticketId);
  cleanup.auditEntityIds.push(ticketId, object.id);

  const detail = await getTicketDetail({
    user: superAdminActor(user),
    ticketId,
  });
  assert.equal(detail.pemeliharaan.mapUrl, "https://maps.google.com/?q=-6.2,106.8");
  assert.equal(detail.pemeliharaan.keteranganObjek, "Objek uji");
  assert.equal(detail.pemeliharaan.catatanHasil, "Semua normal");
  assert.equal(detail.pemeliharaan.objekLabel, object.name);

  await assert.rejects(
    updateMaintenanceObjectWithAudit({
      actor: superAdminActor(user),
      objectId: object.id,
      data: {
        code: `${objectCode}_BARU`,
        name: object.name,
        isActive: true,
      },
      meta: {},
    }),
    (error) => error.statusCode === 409
  );

  const renamed = await updateMaintenanceObjectWithAudit({
    actor: superAdminActor(user),
    objectId: object.id,
    data: { code: object.code, name: `${RUN_ID} Objek Baru`, isActive: true },
    meta: {},
  });
  assert.equal(renamed.code, object.code);

  await assert.rejects(
    deleteMaintenanceObjectWithAudit({
      actor: superAdminActor(user),
      objectId: object.id,
      meta: {},
    }),
    (error) => error.statusCode === 409
  );
});

test("rekap periode: counts mengikuti filter tanggal dan pencarian", async () => {
  const user = await getAnyUser();
  const periodKey = "2000-01";
  const now = new Date("2000-01-10T05:00:00.000Z");
  const oldDate = new Date("2000-01-05T05:00:00.000Z");

  const makeTicket = async (suffix, status, date) => {
    const id = randomUUID();
    await prisma.ticket.create({
      data: {
        id,
        ticketNumber: `${RUN_ID}-${suffix}`,
        periodKey,
        type: "LAPORAN_KHUSUS",
        status,
        customerName: `${RUN_ID} ${suffix}`,
        createdById: user.id,
        ticketDate: date,
        completedAt: status === "DONE" ? date : null,
      },
    });
    cleanup.ticketIds.push(id);
  };

  await makeTicket("R1", "DONE", now);
  await makeTicket("R2", "DIBATALKAN", now);
  await makeTicket("R3", "DONE", oldDate);

  const recap = await getPeriodRecap({
    periodKey,
    type: "LAPORAN_KHUSUS",
    statuses: ["DONE", "DIBATALKAN"],
    search: RUN_ID,
    dateFrom: "2000-01-10",
    dateTo: "2000-01-10",
  });
  assert.equal(recap.entries.length, 2);
  assert.equal(recap.counts.DONE, 1);
  assert.equal(recap.counts.DIBATALKAN, 1);
});

test("laporan material membawa partner dan laporan persediaan menolak type tak dikenal", async () => {
  const user = await getAnyUser();
  const periodKey = getPeriodKey(new Date());
  const partner = await prisma.partner.create({
    data: { name: `${RUN_ID} Partner` },
    select: { id: true, name: true },
  });
  cleanup.partnerIds.push(partner.id);

  const ticketId = randomUUID();
  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-MAT`,
      periodKey,
      type: "MAINTENANCE",
      status: "PROSES",
      customerName: `${RUN_ID} Material`,
      createdById: user.id,
      materialUsages: {
        create: {
          source: "GUDANG_KANTOR",
          partnerId: partner.id,
          partnerName: partner.name,
          materialName: "Kabel Test",
          unit: "meter",
          quantity: 2,
        },
      },
    },
  });
  cleanup.ticketIds.push(ticketId);

  const report = await listMaterialUsageReport({
    periodKey,
    type: "all",
    search: RUN_ID,
    source: "all",
  });
  assert.equal(report.items.length, 1);
  assert.equal(report.items[0].partnerId, partner.id);
  assert.equal(report.items[0].partnerName, partner.name);

  const transactions = await listInventoryTransactionReport({
    type: "TIDAK_ADA",
    page: 1,
    limit: 5,
  });
  assert.ok(Array.isArray(transactions.items));
  const summary = await getInventoryReportSummary({ type: "TIDAK_ADA" });
  assert.equal(typeof summary.transactionTotal, "number");
  await assert.rejects(
    listInventoryTransactions({ type: "TIDAK_ADA" }),
    (error) => error.statusCode === 400
  );
});

test("koreksi catatan tanpa material berhasil untuk tiket DONE yang memiliki catatan", async () => {
  const user = await getAnyUser();
  const ticketId = randomUUID();
  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-NM`,
      periodKey: getPeriodKey(new Date()),
      type: "LAPORAN_KHUSUS",
      status: "DONE",
      customerName: `${RUN_ID} No Material`,
      generalNotes: "Catatan lama",
      noMaterialNote: "Catatan lama",
      createdById: user.id,
      completedAt: new Date(),
    },
  });
  cleanup.ticketIds.push(ticketId);

  await assert.rejects(
    updateTicketNoMaterialNote({
      actor: superAdminActor(user),
      ticketId: randomUUID(),
      note: "Catatan baru",
      reason: "Koreksi",
      meta: {},
    }),
    (error) => error.statusCode === 404
  );

  const detail = await updateTicketNoMaterialNote({
    actor: superAdminActor(user),
    ticketId,
    note: "Catatan baru",
    reason: "Koreksi data",
    meta: {},
  });
  assert.equal(detail.noMaterialNote, "Catatan baru");
  assert.equal(detail.generalNotes, "Catatan baru");
  const activity = await prisma.ticketActivity.findFirst({
    where: { ticketId, action: "CATATAN_TANPA_MATERIAL_DIKOREKSI" },
    select: { id: true },
  });
  assert.ok(activity, "Aktivitas koreksi catatan harus tercatat.");
});

test("presence multi-perangkat tidak saling menimpa saat logout", async () => {
  const user = await createTestUser("presence");
  await recordUserHeartbeat({
    userId: user.id,
    activePath: "/dashboard/a",
    clientId: "device-a",
  });
  await recordUserHeartbeat({
    userId: user.id,
    activePath: "/dashboard/b",
    clientId: "device-b",
  });

  await markUserOffline({ userId: user.id, clientId: "device-a" });
  let stored = await prisma.user.findUnique({
    where: { id: user.id },
    select: { isOnline: true, activePath: true },
  });
  assert.equal(stored.isOnline, true);
  assert.equal(stored.activePath, "/dashboard/b");

  await markUserOffline({ userId: user.id, clientId: "device-b" });
  stored = await prisma.user.findUnique({
    where: { id: user.id },
    select: { isOnline: true, activePath: true },
  });
  assert.equal(stored.isOnline, false);
  assert.equal(stored.activePath, null);
});

test("NOC: kegiatan SELESAI tidak dapat kehilangan pekerjaan terakhir", async () => {
  const owner = await createTestUser("noc-owner");
  const other = await createTestUser("noc-other");
  const activity = await prisma.nocActivity.create({
    data: {
      activityDate: "2026-12-29",
      title: `${RUN_ID} Kegiatan Selesai`,
      status: "SELESAI",
      createdById: owner.id,
      reports: {
        create: {
          workDescription: "Konfigurasi VLAN 513",
          createdById: owner.id,
        },
      },
    },
    include: { reports: { select: { id: true } } },
  });
  cleanup.activityIds.push(activity.id);
  const reportId = activity.reports[0].id;
  const target = await prisma.nocActivity.create({
    data: {
      activityDate: "2026-12-29",
      title: `${RUN_ID} Kegiatan Tujuan`,
      status: "BERLANGSUNG",
      createdById: owner.id,
    },
    select: { id: true },
  });
  cleanup.activityIds.push(target.id);

  const ownerActor = {
    id: owner.id,
    name: owner.name,
    roleName: ROLES.NOC,
    permissions: [PERMISSIONS.NOC_REPORT_MANAGE],
  };
  const otherActor = {
    id: other.id,
    name: other.name,
    roleName: ROLES.NOC,
    permissions: [PERMISSIONS.NOC_REPORT_MANAGE],
  };

  await assert.rejects(
    deleteNocReportWithAudit({
      actor: otherActor,
      reportId,
      meta: {},
    }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    deleteNocReportWithAudit({
      actor: ownerActor,
      reportId,
      meta: {},
    }),
    (error) => error.statusCode === 409
  );
  await assert.rejects(
    updateNocReportWithAudit({
      actor: ownerActor,
      reportId,
      data: {
        activityId: target.id,
        workDescription: "Konfigurasi VLAN 513",
        ipAddresses: [],
        networkEntries: [],
        devices: [],
        revisionNote: null,
      },
      meta: {},
    }),
    (error) => error.statusCode === 409
  );
});

test("hapus paksa tiket membersihkan file bukti dan referensi foto rumah pelanggan", async () => {
  const user = await getAnyUser();
  const customer = await prisma.customer.create({
    data: { name: `${RUN_ID} Rumah` },
    select: { id: true },
  });
  cleanup.customerIds.push(customer.id);

  const ticketId = randomUUID();
  const evidenceId = randomUUID();
  const storagePath = path.join(
    "ticket-evidence",
    ticketId,
    `${evidenceId}.jpg`
  );
  const absolutePath = path.join(process.cwd(), "storage", storagePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
  await prisma.customer.update({
    where: { id: customer.id },
    data: { housePhotoPath: storagePath },
  });

  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-FD`,
      periodKey: getPeriodKey(new Date()),
      type: "LAPORAN_KHUSUS",
      status: "PROSES",
      customerId: customer.id,
      customerName: `${RUN_ID} Rumah`,
      createdById: user.id,
      evidences: {
        create: {
          id: evidenceId,
          category: "RUMAH_CUSTOMER",
          fileName: "rumah.jpg",
          mimeType: "image/jpeg",
          fileSize: 4,
          storagePath,
          uploadedById: user.id,
        },
      },
    },
  });
  cleanup.ticketIds.push(ticketId);

  const result = await forceDeleteTicket({
    actor: superAdminActor(user),
    ticketId,
    meta: {},
  });
  assert.equal(result.ticketNumber, `${RUN_ID}-FD`);
  await assert.rejects(
    access(absolutePath),
    (error) => error.code === "ENOENT"
  );
  const updatedCustomer = await prisma.customer.findUnique({
    where: { id: customer.id },
    select: { housePhotoPath: true },
  });
  assert.equal(updatedCustomer.housePhotoPath, null);
});

test("deduplikasi notifikasi hanya menahan duplikat dalam jendela waktu singkat", async () => {
  const user = await createTestUser("notif");
  const payload = {
    title: `${RUN_ID} Security`,
    message: "Role pengguna berubah",
    sendPush: false,
    deduplicateByMessage: true,
  };
  const first = await notifyUsers(prisma, [user.id], payload);
  assert.equal(first.length, 1);
  cleanup.notificationIds.push(...first);

  const duplicate = await notifyUsers(prisma, [user.id], payload);
  assert.equal(duplicate.length, 0);

  const existing = await prisma.notification.findFirst({
    where: { userId: user.id, title: payload.title },
    select: { id: true },
  });
  await prisma.notification.update({
    where: { id: existing.id },
    data: { createdAt: new Date(Date.now() - 10 * 60 * 1000) },
  });

  const repeated = await notifyUsers(prisma, [user.id], payload);
  assert.equal(repeated.length, 1);
  cleanup.notificationIds.push(...repeated);
});
