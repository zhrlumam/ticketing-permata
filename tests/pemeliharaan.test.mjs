import "dotenv/config";
import assert from "node:assert/strict";
import { unlink } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  addTicketMaterial,
  addTicketTechnician,
  completeTicket,
  createTicket,
  getTicketDetail,
  listTickets,
  rejectTicketVerification,
  updateTicket,
  updateTicketNotes,
  verifyTicket,
} from "@/lib/ticket-service";
import {
  deleteTicketEvidence,
  saveTicketEvidence,
} from "@/lib/ticket-evidence-service";
import { saveTicketWorkActivity } from "@/lib/ticket-work-activity-service";
import {
  PEMELIHARAAN_JOB_TYPES,
  PEMELIHARAAN_JOB_TYPE_LABELS,
  PEMELIHARAAN_OBJECTS,
  PEMELIHARAAN_OBJECT_LABELS,
  PEMELIHARAAN_PRIORITIES,
  TICKET_EVIDENCE_CATEGORIES,
  TICKET_NUMBER_PREFIXES,
  TICKET_TYPE_LABELS,
  TICKET_TYPES,
  getAllowedTicketEvidenceCategories,
  getRequiredTicketEvidenceCategories,
  isPemeliharaanTicket,
} from "@/lib/ticket-constants";
import { createTicketSchema } from "@/lib/validations/ticket";
import { getPeriodKey } from "@/lib/ticket-period";
import { getPeriodRecap } from "@/lib/period-recap-service";
import { getOperationalReport } from "@/lib/operational-report-service";
import { buildOperationalReportWorkbook } from "@/lib/operational-report-excel";
import { buildTicketWhatsAppMessage } from "@/lib/ticket-whatsapp-message";
import { buildTicketTelegramMessage } from "@/lib/ticket-telegram-message";
import { getDashboardSummary } from "@/lib/dashboard-data";
import { getTechnicianDashboardData } from "@/lib/technician-dashboard-data";
import { getOperationalDirectorDashboardData } from "@/lib/operational-director-dashboard-data";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

const RUN_ID = `TEST-PEMELIHARAAN-${Date.now()}`;
const OBJECT_NAME = `${RUN_ID}-ODP-BRT-01`;
const LOCATION_NAME = `Area Barat ${RUN_ID}`;
const ADDRESS = `Jl. Pemeliharaan No. 1 ${RUN_ID}`;
const ITEM_NAME = `${RUN_ID}-PATCHCORE`;
const FAKE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

const cleanup = {
  ticketIds: [],
  userIds: [],
  itemIds: [],
  categoryIds: [],
  locationIds: [],
  assignmentIds: [],
  evidenceIds: [],
};

function technicianActor(userId, name = "Test Technician") {
  return {
    id: userId,
    name,
    roleName: ROLES.TEKNISI,
    additionalRoles: [{ name: ROLES.SERPO }],
    permissions: [
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_COMPLETE,
      PERMISSIONS.INVENTORY_USE_TICKET,
      PERMISSIONS.TICKETS_TAKE,
    ],
  };
}

function helpdeskActor(userId, permissions) {
  return {
    id: userId,
    name: "Test Helpdesk",
    roleName: ROLES.HELPDESK,
    permissions: permissions || [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_CREATE,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_VERIFY,
    ],
  };
}

async function createUserWithRole(roleName, suffix) {
  const role = await prisma.role.findUnique({
    where: { name: roleName },
    select: { id: true },
  });
  assert.ok(role, `Role ${roleName} harus tersedia di database.`);

  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID}-${suffix}`,
      email: `${RUN_ID}-${suffix}@test.local`.toLowerCase(),
      password: "not-used-in-test",
      isActive: true,
      roleId: role.id,
    },
    select: { id: true, name: true },
  });
  cleanup.userIds.push(user.id);
  return user;
}

function buildPemeliharaanPayload(overrides = {}) {
  return {
    type: "PEMELIHARAAN",
    lokasi: LOCATION_NAME,
    alamatLengkap: ADDRESS,
    objek: "ODP",
    namaObjek: OBJECT_NAME,
    keteranganObjek: "ODP kapasitas 1:8",
    jenisPemeliharaan: "PREVENTIVE_MAINTENANCE",
    uraianPekerjaan: "Pemeriksaan konektor dan pengecekan redaman",
    kondisiAwal: "Konektor kotor",
    prioritas: "TINGGI",
    keteranganTambahan: "Koordinasi dengan warga sekitar",
    latitude: -6.2001,
    longitude: 106.8001,
    broadcastEnabled: false,
    ...overrides,
  };
}

async function stockOf(itemId, locationId) {
  const balance = await prisma.inventoryBalance.findUnique({
    where: { itemId_locationId: { itemId, locationId } },
    select: { quantity: true },
  });
  return Number(balance?.quantity ?? 0);
}

function worksheetValues(worksheet) {
  const values = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    values.push(...row.values.slice(1).filter(Boolean).map(String));
  });
  return values;
}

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

  await prisma.inventoryTransaction.deleteMany({
    where: {
      OR: [
        { ticketId: { in: cleanup.ticketIds } },
        { itemId: { in: cleanup.itemIds } },
      ],
    },
  });
  await prisma.notification.deleteMany({
    where: {
      OR: [
        { ticketId: { in: cleanup.ticketIds } },
        { userId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        {
          entityId: {
            in: [
              ...cleanup.ticketIds,
              ...cleanup.assignmentIds,
              ...cleanup.evidenceIds,
              ...cleanup.userIds,
            ],
          },
        },
        { userId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.ticketEvidence.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
  });
  await prisma.ticket.deleteMany({
    where: { id: { in: cleanup.ticketIds } },
  });
  await prisma.inventoryBalance.deleteMany({
    where: { itemId: { in: cleanup.itemIds } },
  });
  await prisma.inventoryItem.deleteMany({
    where: { id: { in: cleanup.itemIds } },
  });
  await prisma.inventoryCategory.deleteMany({
    where: { id: { in: cleanup.categoryIds } },
  });
  await prisma.stockLocation.deleteMany({
    where: { id: { in: cleanup.locationIds } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: cleanup.userIds } },
  });
  await prisma.$disconnect();
});

test("PEMELIHARAAN terpisah dari MAINTENANCE dan berjalan end-to-end", async (t) => {
  const technicianUser = await createUserWithRole(ROLES.TEKNISI, "TECH");
  const helpdeskUser = await createUserWithRole(ROLES.HELPDESK, "HELPDESK");

  const technician = technicianActor(technicianUser.id, technicianUser.name);
  const helpdesk = helpdeskActor(helpdeskUser.id);
  const periodKey = getPeriodKey(new Date());

  const category = await prisma.inventoryCategory.create({
    data: { name: `${RUN_ID}-CATEGORY` },
    select: { id: true },
  });
  cleanup.categoryIds.push(category.id);

  const location = await prisma.stockLocation.create({
    data: { name: `${RUN_ID}-LOCATION`, code: `${RUN_ID}-LOC` },
    select: { id: true },
  });
  cleanup.locationIds.push(location.id);

  const item = await prisma.inventoryItem.create({
    data: {
      name: ITEM_NAME,
      code: `${RUN_ID}-ITEM`,
      unit: "pcs",
      categoryId: category.id,
    },
    select: { id: true },
  });
  cleanup.itemIds.push(item.id);

  await prisma.inventoryBalance.create({
    data: { itemId: item.id, locationId: location.id, quantity: 100 },
  });

  const validPayload = buildPemeliharaanPayload();
  let mainTicket = null;
  let mainDetail = null;
  let evidenceIds = {};

  await t.test("konstanta, schema, dan validasi form PEMELIHARAAN", () => {
    assert.ok(TICKET_TYPES.includes("PEMELIHARAAN"));
    assert.equal(TICKET_TYPE_LABELS.PEMELIHARAAN, "Pemeliharaan");
    assert.notEqual(TICKET_TYPE_LABELS.PEMELIHARAAN, "Maintenance");
    assert.equal(TICKET_NUMBER_PREFIXES.PEMELIHARAAN, "P");
    assert.equal(isPemeliharaanTicket({ type: "PEMELIHARAAN" }), true);
    assert.equal(isPemeliharaanTicket({ type: "MAINTENANCE" }), false);

    assert.ok(PEMELIHARAAN_JOB_TYPES.includes("PREVENTIVE_MAINTENANCE"));
    assert.ok(PEMELIHARAAN_JOB_TYPES.includes("CORRECTIVE_MAINTENANCE"));
    assert.ok(PEMELIHARAAN_JOB_TYPES.includes("INSPEKSI_INFRASTRUKTUR"));
    assert.ok(PEMELIHARAAN_JOB_TYPES.includes("PERAPIAN_JARINGAN"));
    assert.ok(PEMELIHARAAN_JOB_TYPES.includes("PENGECEKAN_PERANGKAT"));
    assert.equal(
      PEMELIHARAAN_JOB_TYPE_LABELS.PREVENTIVE_MAINTENANCE,
      "Preventive Maintenance"
    );

    assert.ok(PEMELIHARAAN_OBJECTS.includes("ODP"));
    assert.ok(PEMELIHARAAN_OBJECTS.includes("ODC"));
    assert.ok(PEMELIHARAAN_OBJECTS.includes("POP"));
    assert.ok(PEMELIHARAAN_OBJECTS.includes("JALUR_FIBER_OPTIC"));
    assert.ok(PEMELIHARAAN_OBJECTS.includes("TIANG_DAN_AKSESORIS_JARINGAN"));
    assert.ok(PEMELIHARAAN_OBJECTS.includes("PERANGKAT_JARINGAN"));
    assert.ok(PEMELIHARAAN_OBJECTS.includes("INFRASTRUKTUR_LAINNYA"));
    assert.equal(
      PEMELIHARAAN_OBJECT_LABELS.JALUR_FIBER_OPTIC,
      "Jalur Fiber Optic"
    );
    assert.deepEqual(PEMELIHARAAN_PRIORITIES, [
      "NORMAL",
      "TINGGI",
      "MENDESAK",
    ]);

    assert.deepEqual(
      getRequiredTicketEvidenceCategories({ type: "PEMELIHARAAN" }),
      [
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
      ]
    );
    assert.deepEqual(
      getAllowedTicketEvidenceCategories({ type: "PEMELIHARAAN" }),
      [
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
      ]
    );
    const invalid = createTicketSchema.safeParse({ type: "PEMELIHARAAN" });
    assert.equal(invalid.success, false);
    const messages = invalid.error.issues.map((issue) => issue.message);
    for (const expected of [
      "Lokasi/area wajib diisi.",
      "Alamat lengkap wajib diisi.",
      "Objek pemeliharaan wajib dipilih.",
      "Nama/ID objek wajib diisi.",
      "Jenis pemeliharaan wajib dipilih.",
      "Uraian pekerjaan wajib diisi.",
    ]) {
      assert.ok(
        messages.includes(expected),
        `pesan validasi wajib ada: ${expected}`
      );
    }

    assert.equal(
      createTicketSchema.safeParse(
        buildPemeliharaanPayload({ objek: "SATELIT" })
      ).success,
      true,
      "Validasi keberadaan objek dilakukan terhadap master MaintenanceObject di service."
    );
    assert.equal(
      createTicketSchema.safeParse(
        buildPemeliharaanPayload({ prioritas: "RENDAH" })
      ).success,
      false
    );
    assert.equal(
      createTicketSchema.safeParse(
        buildPemeliharaanPayload({ latitude: 200 })
      ).success,
      false
    );

    const parsed = createTicketSchema.parse(validPayload);
    assert.equal(parsed.type, "PEMELIHARAAN");
    assert.equal(parsed.prioritas, "TINGGI");
    assert.ok(
      parsed.ticketDate === undefined || parsed.ticketDate instanceof Date
    );
  });

  await t.test("hak akses pembuatan tiket PEMELIHARAAN", async () => {
    const parsed = createTicketSchema.parse(validPayload);

    await assert.rejects(
      createTicket({
        actor: helpdesk,
        data: createTicketSchema.parse(
          buildPemeliharaanPayload({ objek: "OBJEK_TIDAK_TERDAFTAR" })
        ),
        meta: {},
      }),
      (error) => error.statusCode === 400 && /Objek pemeliharaan/.test(error.message)
    );

    const createdByTechnician = await createTicket({
      actor: technician,
      data: parsed,
      meta: {},
    });
    cleanup.ticketIds.push(createdByTechnician.id);
    assert.equal(createdByTechnician.type, "PEMELIHARAAN");
    assert.equal(createdByTechnician.status, "PROSES");
    assert.equal(
      createdByTechnician.assignments[0].technicianId,
      technicianUser.id
    );

    const withoutCreatePermission = helpdeskActor(helpdeskUser.id, [
      PERMISSIONS.TICKETS_VIEW,
    ]);
    await assert.rejects(
      createTicket({
        actor: withoutCreatePermission,
        data: parsed,
        meta: {},
      }),
      (error) => error.statusCode === 403
    );
  });

  await t.test("helpdesk membuat, mengedit, dan menugaskan teknisi", async () => {
    const parsed = createTicketSchema.parse(validPayload);
    const created = await createTicket({
      actor: helpdesk,
      data: parsed,
      meta: {},
    });
    mainTicket = created;
    cleanup.ticketIds.push(created.id);

    assert.equal(created.type, "PEMELIHARAAN");
    assert.equal(created.typeLabel, "Pemeliharaan");
    assert.match(created.ticketNumber, /^P\d+$/);
    assert.equal(created.status, "BARU");
    assert.equal(created.customerId, null);
    assert.equal(created.customerName, OBJECT_NAME);
    assert.equal(created.customerPhone, null);
    assert.equal(created.pemeliharaan.lokasi, LOCATION_NAME);
    assert.equal(created.pemeliharaan.alamatLengkap, ADDRESS);
    assert.equal(created.pemeliharaan.objek, "ODP");
    assert.equal(created.pemeliharaan.namaObjek, OBJECT_NAME);
    assert.equal(
      created.pemeliharaan.jenisPemeliharaan,
      "PREVENTIVE_MAINTENANCE"
    );
    assert.equal(
      created.pemeliharaan.uraianPekerjaan,
      "Pemeriksaan konektor dan pengecekan redaman"
    );
    assert.equal(created.pemeliharaan.prioritas, "TINGGI");
    assert.equal(Number(created.pemeliharaan.latitude), -6.2001);
    assert.equal(Number(created.pemeliharaan.longitude), 106.8001);

    const updated = await updateTicket({
      actor: helpdesk,
      ticketId: created.id,
      data: {
        ...parsed,
        kondisiAwal: "Konektor kotor dan cover terbuka",
        keteranganTambahan: "Diperbarui Helpdesk",
      },
      meta: {},
    });
    assert.equal(
      updated.pemeliharaan.kondisiAwal,
      "Konektor kotor dan cover terbuka"
    );
    assert.equal(
      updated.pemeliharaan.keteranganTambahan,
      "Diperbarui Helpdesk"
    );

    const assignment = await addTicketTechnician({
      actor: helpdesk,
      ticketId: created.id,
      technicianId: technicianUser.id,
      meta: {},
    });
    cleanup.assignmentIds.push(assignment.id);
    assert.equal(assignment.status, "DIAMBIL");

    const assigned = await getTicketDetail({
      user: helpdesk,
      ticketId: created.id,
    });
    assert.equal(assigned.status, "PROSES");
    assert.equal(assigned.assignments.length, 1);
    assert.equal(assigned.assignments[0].technician.name, technicianUser.name);

    const notifications = await prisma.notification.findMany({
      where: { ticketId: created.id, userId: technicianUser.id },
    });
    assert.ok(
      notifications.some((n) =>
        String(n.message).includes(created.ticketNumber)
      ),
      "Teknisi harus mendapat notifikasi penugasan"
    );

    const audit = await prisma.auditLog.findFirst({
      where: {
        entity: "TicketAssignment",
        entityId: assignment.id,
        action: "TICKET_TECHNICIAN_ADDED",
      },
    });
    assert.ok(audit, "Penugasan teknisi harus tercatat di audit log");
    assert.equal(audit.newData.technicianId, technicianUser.id);
    assert.equal(audit.newData.ticketId, created.id);
  });

  await t.test("teknisi mencatat material pada tiket PEMELIHARAAN", async () => {
    await addTicketMaterial({
      actor: technician,
      ticketId: mainTicket.id,
      items: [
        {
          source: "GUDANG_KANTOR",
          itemId: item.id,
          locationId: location.id,
          quantity: "5",
        },
      ],
      meta: {},
    });

    assert.equal(await stockOf(item.id, location.id), 100);
    const usages = await prisma.ticketMaterialUsage.findMany({
      where: { ticketId: mainTicket.id },
      select: { source: true, quantity: true, deductedAt: true },
    });
    assert.equal(usages.length, 1);
    assert.equal(usages[0].source, "GUDANG_KANTOR");
    assert.equal(Number(usages[0].quantity), 5);
    assert.equal(usages[0].deductedAt, null);

    const audit = await prisma.auditLog.findFirst({
      where: {
        entity: "Ticket",
        entityId: mainTicket.id,
        action: "TICKET_MATERIAL_ADDED",
      },
    });
    assert.ok(audit, "Penambahan material harus tercatat di audit log");
  });

  await t.test(
    "aktivitas pengerjaan, Foto Rumah Customer wajib, dan validasi pengajuan",
    async () => {
      await saveTicketWorkActivity({
        actor: technician,
        ticketId: mainTicket.id,
        description: "Pemeriksaan awal konektor dan redaman",
        meta: {},
      });

      await assert.rejects(
        completeTicket({
          actor: technician,
          ticketId: mainTicket.id,
          latitude: -6.3,
          longitude: 106.9,
          meta: {},
        }),
        (error) =>
          error.statusCode === 409 &&
          /Foto Rumah Customer/.test(error.message) &&
          !/Foto Sebelum/.test(error.message)
      );

      async function savePhoto(category, name, coordinates = {}) {
        const saved = await saveTicketEvidence({
          actor: technician,
          ticketId: mainTicket.id,
          file: { buffer: FAKE_JPEG, mimeType: "image/jpeg", name },
          category,
          ...coordinates,
          meta: {},
        });
        cleanup.evidenceIds.push(saved.id);
        return saved;
      }

      const firstHouse = await savePhoto(
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        "rumah-1.jpg",
        { latitude: "-6.3001", longitude: "106.9001" }
      );
      assert.equal(
        firstHouse.category,
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER
      );
      assert.equal(firstHouse.categoryLabel, "Foto Rumah Customer");

      await assert.rejects(
        saveTicketEvidence({
          actor: technician,
          ticketId: mainTicket.id,
          file: { buffer: FAKE_JPEG, mimeType: "image/jpeg", name: "umum.jpg" },
          category: TICKET_EVIDENCE_CATEGORIES.BUKTI,
          meta: {},
        }),
        (error) => error.statusCode === 400
      );

      await assert.rejects(
        saveTicketEvidence({
          actor: technician,
          ticketId: mainTicket.id,
          file: {
            buffer: FAKE_JPEG,
            mimeType: "image/jpeg",
            name: "sebelum-ditolak.jpg",
          },
          category: TICKET_EVIDENCE_CATEGORIES.SEBELUM,
          meta: {},
        }),
        (error) => error.statusCode === 400
      );

      await assert.rejects(
        saveTicketEvidence({
          actor: helpdesk,
          ticketId: mainTicket.id,
          file: {
            buffer: FAKE_JPEG,
            mimeType: "image/jpeg",
            name: "bukan-teknisi.jpg",
          },
          category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
          meta: {},
        }),
        (error) => error.statusCode === 403
      );

      const secondHouse = await savePhoto(
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        "rumah-2.jpg"
      );
      const thirdHouse = await savePhoto(
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        "rumah-3.jpg"
      );
      const fourthHouse = await savePhoto(
        TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
        "rumah-4.jpg"
      );
      const supporting = await savePhoto(
        TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
        "pendukung-1.jpg"
      );
      evidenceIds = {
        firstHouse,
        secondHouse,
        thirdHouse,
        fourthHouse,
        supporting,
      };

      await assert.rejects(
        completeTicket({
          actor: technician,
          ticketId: mainTicket.id,
          confirmNoMaterial: true,
          meta: {},
        }),
        (error) => error.statusCode === 400 && /GPS/.test(error.message)
      );

      const submitted = await completeTicket({
        actor: technician,
        ticketId: mainTicket.id,
        latitude: -6.3001,
        longitude: 106.9001,
        generalNotes: "Pekerjaan selesai",
        catatanHasilPekerjaan: "Pemeriksaan selesai, redaman normal",
        meta: {},
      });
      mainDetail = submitted;
      assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
      assert.equal(
        submitted.pemeliharaan.catatanHasil,
        "Pemeriksaan selesai, redaman normal"
      );
      assert.equal(Number(submitted.pemeliharaan.latitude), -6.3001);
      assert.equal(Number(submitted.pemeliharaan.longitude), 106.9001);
      assert.equal(submitted.completionLatitude, -6.3001);
      assert.equal(submitted.completionLongitude, 106.9001);
      assert.deepEqual(
        submitted.evidences.map((evidence) => evidence.category).sort(),
        [
          "PENDUKUNG",
          "RUMAH_CUSTOMER",
          "RUMAH_CUSTOMER",
          "RUMAH_CUSTOMER",
          "RUMAH_CUSTOMER",
        ]
      );
      assert.equal(submitted.workActivities.length, 1);

      const activities = await prisma.ticketActivity.findMany({
        where: { ticketId: mainTicket.id },
      });
      assert.ok(
        activities.some((a) => a.action === "PENGAJUAN_VERIFIKASI"),
        "Pengajuan verifikasi harus tercatat pada aktivitas"
      );

      const audit = await prisma.auditLog.findFirst({
        where: {
          entity: "Ticket",
          entityId: mainTicket.id,
          action: "TICKET_COMPLETION_SUBMITTED",
        },
      });
      assert.ok(audit, "Pengajuan verifikasi harus tercatat di audit log");

      await assert.rejects(
        addTicketMaterial({
          actor: technician,
          ticketId: mainTicket.id,
          items: [
            {
              source: "GUDANG_KANTOR",
              itemId: item.id,
              locationId: location.id,
              quantity: "1",
            },
          ],
        }),
        (error) => error.statusCode === 409
      );
    }
  );

  await t.test("penolakan verifikasi, pengerjaan ulang, dan verifikasi ulang", async () => {
    await assert.rejects(
      rejectTicketVerification({
        actor: technician,
        ticketId: mainTicket.id,
        reason: "Tidak berhak",
      }),
      (error) => error.statusCode === 403
    );
    await assert.rejects(
      verifyTicket({ actor: technician, ticketId: mainTicket.id }),
      (error) => error.statusCode === 403
    );

    await assert.rejects(
      rejectTicketVerification({
        actor: helpdesk,
        ticketId: mainTicket.id,
        reason: "   ",
      }),
      (error) => error.statusCode === 400
    );

    const reason = "Foto sesudah belum memperlihatkan hasil perapian";
    const rejected = await rejectTicketVerification({
      actor: helpdesk,
      ticketId: mainTicket.id,
      reason,
      meta: {},
    });
    assert.equal(rejected.status, "DITOLAK");

    const storedRejected = await prisma.ticket.findUnique({
      where: { id: mainTicket.id },
      select: { status: true },
    });
    assert.equal(storedRejected.status, "DITOLAK");

    const rejectionActivity = await prisma.ticketActivity.findFirst({
      where: {
        ticketId: mainTicket.id,
        action: "VERIFIKASI_DITOLAK",
      },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(rejectionActivity);
    assert.equal(rejectionActivity.toStatus, "DITOLAK");
    assert.match(rejectionActivity.description, new RegExp(reason));

    const rejectionAudit = await prisma.auditLog.findFirst({
      where: {
        entityId: mainTicket.id,
        action: "TICKET_VERIFICATION_REJECTED",
      },
    });
    assert.ok(rejectionAudit);
    assert.equal(rejectionAudit.newData.reason, reason);

    const rejectNotifications = await prisma.notification.findMany({
      where: { ticketId: mainTicket.id, userId: technicianUser.id },
    });
    assert.ok(
      rejectNotifications.some((n) =>
        String(n.message).includes("ditolak Helpdesk")
      ),
      "Teknisi harus mendapat notifikasi penolakan"
    );

    const rejectedList = await listTickets({
      user: helpdesk,
      type: "PEMELIHARAAN",
      status: "DITOLAK",
      search: OBJECT_NAME,
      limit: 50,
    });
    assert.ok(
      rejectedList.items.some(
        (ticket) =>
          ticket.id === mainTicket.id && ticket.status === "DITOLAK"
      )
    );

    const rejectedRecap = await getPeriodRecap({
      type: "PEMELIHARAAN",
      periodKey,
      statuses: ["DITOLAK"],
      search: OBJECT_NAME,
    });
    assert.ok(rejectedRecap.entries.some((entry) => entry.id === mainTicket.id));
    assert.ok(rejectedRecap.counts.DITOLAK >= 1);

    // Teknisi memperbaiki DITOLAK: ganti salah satu Foto Rumah Customer, catatan, lalu ajukan ulang.
    await deleteTicketEvidence({
      actor: technician,
      ticketId: mainTicket.id,
      evidenceId: evidenceIds.thirdHouse.id,
      meta: {},
    });
    const replacement = await saveTicketEvidence({
      actor: technician,
      ticketId: mainTicket.id,
      file: {
        buffer: FAKE_JPEG,
        mimeType: "image/jpeg",
        name: "rumah-perbaikan.jpg",
      },
      category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
      meta: {},
    });
    cleanup.evidenceIds.push(replacement.id);

    const updatedNotes = await updateTicketNotes({
      actor: technician,
      ticketId: mainTicket.id,
      generalNotes: "Perbaikan catatan setelah ditolak",
      meta: {},
    });
    assert.equal(updatedNotes.status, "DITOLAK");

    const resubmitted = await completeTicket({
      actor: technician,
      ticketId: mainTicket.id,
      latitude: -6.3002,
      longitude: 106.9002,
      generalNotes: "Perbaikan setelah ditolak",
      catatanHasilPekerjaan: "Hasil perbaikan sesuai catatan Helpdesk",
      meta: {},
    });
    assert.equal(resubmitted.status, "MENUNGGU_VERIFIKASI");

    const waitingNotifications = await prisma.notification.findMany({
      where: {
        ticketId: mainTicket.id,
        userId: helpdeskUser.id,
        title: "Menunggu Verifikasi Tiket",
      },
    });
    assert.equal(
      waitingNotifications.length,
      2,
      "Pengajuan ulang setelah DITOLAK harus mengirim notifikasi verifikasi baru."
    );
    assert.equal(
      resubmitted.pemeliharaan.catatanHasil,
      "Hasil perbaikan sesuai catatan Helpdesk"
    );
    assert.equal(Number(resubmitted.pemeliharaan.latitude), -6.3002);
    assert.equal(
      resubmitted.evidences.filter(
        (evidence) => evidence.category === "RUMAH_CUSTOMER"
      ).length,
      4
    );

    const verified = await verifyTicket({
      actor: helpdesk,
      ticketId: mainTicket.id,
      note: "Sudah sesuai",
      meta: {},
    });
    mainDetail = verified;
    assert.equal(verified.status, "DONE");
    assert.ok(verified.completedAt);

    const fresh = await prisma.ticket.findUnique({
      where: { id: mainTicket.id },
      select: {
        status: true,
        completedAt: true,
        assignments: { select: { status: true } },
      },
    });
    assert.equal(fresh.status, "DONE");
    assert.ok(fresh.completedAt);
    assert.ok(fresh.assignments.every((a) => a.status === "SELESAI"));

    const verifyActivities = await prisma.ticketActivity.findMany({
      where: { ticketId: mainTicket.id },
    });
    assert.ok(
      verifyActivities.some((a) => a.action === "TIKET_DIVERIFIKASI")
    );
    assert.ok(verifyActivities.some((a) => a.action === "TIKET_SELESAI"));

    const verifyAudit = await prisma.auditLog.findFirst({
      where: {
        entityId: mainTicket.id,
        action: "TICKET_COMPLETED",
      },
    });
    assert.ok(verifyAudit);

    const verifyNotifications = await prisma.notification.findMany({
      where: { ticketId: mainTicket.id, userId: technicianUser.id },
    });
    assert.ok(
      verifyNotifications.some((n) =>
        String(n.message).includes("telah diverifikasi Helpdesk")
      )
    );

    // Material gudang kantor baru dipotong saat verifikasi DONE, tepat sekali.
    assert.equal(await stockOf(item.id, location.id), 95);
    const transactions = await prisma.inventoryTransaction.findMany({
      where: { ticketId: mainTicket.id, type: "PEMAKAIAN_TIKET" },
      select: { quantity: true },
    });
    assert.equal(transactions.length, 1);
    assert.equal(Number(transactions[0].quantity), 5);

    const usages = await prisma.ticketMaterialUsage.findMany({
      where: { ticketId: mainTicket.id },
      select: { deductedAt: true },
    });
    assert.ok(usages.every((usage) => usage.deductedAt));
  });

  await t.test(
    "filter, pencarian, histori objek, dashboard, rekap, laporan, dan notifikasi",
    async () => {
      // Tiket kedua untuk objek yang sama -> histori objek.
      const secondParsed = createTicketSchema.parse(
        buildPemeliharaanPayload({
          jenisPemeliharaan: "INSPEKSI_INFRASTRUKTUR",
          uraianPekerjaan: "Inspeksi ulang objek yang sama",
          prioritas: "NORMAL",
        })
      );
      const second = await createTicket({
        actor: helpdesk,
        data: secondParsed,
        meta: {},
      });
      cleanup.ticketIds.push(second.id);
      assert.equal(second.status, "BARU");
      assert.notEqual(second.ticketNumber, mainTicket.ticketNumber);

      const history = await listTickets({
        user: helpdesk,
        type: "PEMELIHARAAN",
        search: OBJECT_NAME,
        limit: 50,
      });
      assert.ok(history.items.every((ticket) => ticket.type === "PEMELIHARAAN"));
      assert.ok(
        history.items.some((ticket) => ticket.id === mainTicket.id) &&
          history.items.some((ticket) => ticket.id === second.id),
        "Pencarian nama objek harus menemukan seluruh riwayat tiket objek"
      );
      assert.ok(
        history.items.every((ticket) => ticket.typeLabel === "Pemeliharaan")
      );
      assert.ok(history.typeSummary.PEMELIHARAAN.total >= 2);

      const maintenanceOnly = await listTickets({
        user: helpdesk,
        type: "MAINTENANCE",
        search: OBJECT_NAME,
        limit: 50,
      });
      assert.ok(
        maintenanceOnly.items.every((ticket) => ticket.type === "MAINTENANCE")
      );
      assert.equal(
        maintenanceOnly.items.some((ticket) => ticket.id === mainTicket.id),
        false,
        "PEMELIHARAAN tidak boleh muncul pada filter MAINTENANCE"
      );

      const technicianAssigned = await listTickets({
        user: technician,
        search: OBJECT_NAME,
        limit: 50,
      });
      assert.ok(
        technicianAssigned.items.some((ticket) => ticket.id === mainTicket.id)
      );
      assert.equal(
        technicianAssigned.items.some((ticket) => ticket.id === second.id),
        false,
        "Teknisi hanya melihat tiket yang ditugaskan kepadanya"
      );

      const recap = await getPeriodRecap({
        type: "PEMELIHARAAN",
        periodKey,
        statuses: ["DONE"],
        search: OBJECT_NAME,
      });
      assert.equal(recap.type, "PEMELIHARAAN");
      assert.match(recap.text, /REKAP PEMELIHARAAN/);
      assert.ok(recap.counts.DONE >= 1);
      const recapEntry = recap.entries.find(
        (entry) => entry.id === mainTicket.id
      );
      assert.ok(recapEntry);
      assert.equal(recapEntry.type, "PEMELIHARAAN");
      assert.equal(recapEntry.status, "DONE");
      assert.equal(recapEntry.pemeliharaan.lokasi, LOCATION_NAME);
      assert.equal(recapEntry.pemeliharaan.alamatLengkap, ADDRESS);
      assert.equal(recapEntry.pemeliharaan.objek, "ODP");
      assert.equal(recapEntry.pemeliharaan.namaObjek, OBJECT_NAME);
      assert.equal(
        recapEntry.pemeliharaan.jenisPemeliharaan,
        "Preventive Maintenance"
      );
      assert.equal(recapEntry.pemeliharaan.prioritas, "Tinggi");
      assert.equal(
        recapEntry.pemeliharaan.catatanHasil,
        "Hasil perbaikan sesuai catatan Helpdesk"
      );
      assert.ok(recapEntry.technicians.includes(technicianUser.name));
      assert.ok(
        recapEntry.materialGroups.some((group) =>
          group.items.some(
            (entryItem) =>
              entryItem.name === ITEM_NAME && entryItem.quantity === "5"
          )
        ),
        "Riwayat pemakaian material harus ikut pada rekap"
      );
      assert.match(recapEntry.text, /JENIS PEMELIHARAAN: Preventive Maintenance/);
      assert.match(recapEntry.text, new RegExp(`NAMA / ID OBJEK: ${OBJECT_NAME}`));
      assert.match(recapEntry.text, /CATATAN HASIL: Hasil perbaikan/);
      assert.equal(
        recap.materialSummary.some(
          (row) => row.name === ITEM_NAME && row.quantity === 5
        ),
        true
      );

      const maintenanceRecap = await getPeriodRecap({
        type: "MAINTENANCE",
        periodKey,
        statuses: ["DONE"],
        search: OBJECT_NAME,
      });
      assert.equal(
        maintenanceRecap.entries.some((entry) => entry.id === mainTicket.id),
        false,
        "Rekap MAINTENANCE tidak boleh memuat tiket PEMELIHARAAN"
      );

      const report = await getOperationalReport({ periodKey });
      assert.ok(report.pemeliharaan.total >= 1);
      assert.ok(report.summary.pemeliharaan >= 1);
      const reportRow = report.pemeliharaan.rows.find(
        (row) => row.ticketNumber === mainTicket.ticketNumber
      );
      assert.ok(reportRow);
      assert.equal(reportRow.objek, "ODP");
      assert.equal(reportRow.namaObjek, OBJECT_NAME);
      assert.equal(reportRow.lokasi, LOCATION_NAME);
      assert.equal(reportRow.jenisPemeliharaan, "Preventive Maintenance");
      assert.equal(reportRow.prioritas, "Tinggi");
      assert.equal(reportRow.teknisi, technicianUser.name);
      assert.equal(reportRow.status, "DONE");
      assert.ok(
        report.pemeliharaan.byJobType.some(
          (row) => row.name === "Preventive Maintenance" && row.count >= 1
        )
      );
      assert.ok(
        report.pemeliharaan.byObject.some(
          (row) => row.name === "ODP" && row.count >= 1
        )
      );
      assert.ok(
        report.pemeliharaan.byLocation.some(
          (row) => row.name === LOCATION_NAME && row.count >= 1
        )
      );
      assert.ok(
        report.pemeliharaan.byPriority.some(
          (row) => row.name === "Tinggi" && row.count >= 1
        )
      );

      const workbook = buildOperationalReportWorkbook(report);
      assert.ok(workbook.getWorksheet("Pemeliharaan"));
      const pemeliharaanValues = worksheetValues(
        workbook.getWorksheet("Pemeliharaan")
      );
      assert.ok(pemeliharaanValues.includes(mainTicket.ticketNumber));
      assert.ok(pemeliharaanValues.includes("Preventive Maintenance"));

      const helpdeskDashboard = await getDashboardSummary(helpdesk);
      const typeEntry = helpdeskDashboard.ticketByType.find(
        (row) => row.type === "PEMELIHARAAN"
      );
      assert.ok(typeEntry);
      assert.equal(typeEntry.label, "Pemeliharaan");
      assert.ok(typeEntry.count >= 2);
      assert.equal(
        helpdeskDashboard.ticketByType.some(
          (row) => row.label === "MAINTENANCE"
        ),
        false
      );

      const technicianDashboard = await getTechnicianDashboardData({
        id: technicianUser.id,
      });
      assert.ok(
        technicianDashboard.activities.some(
          (activity) =>
            activity.ticketNumber === mainTicket.ticketNumber &&
            activity.typeLabel === "Pemeliharaan"
        ),
        "Dashboard teknisi harus menampilkan tipe Pemeliharaan"
      );

      const directorDashboard = await getOperationalDirectorDashboardData();
      assert.ok(
        directorDashboard.activities.some(
          (activity) =>
            activity.ticketNumber === mainTicket.ticketNumber &&
            activity.typeLabel === "Pemeliharaan"
        ),
        "Dashboard Direktur Operasional harus menampilkan tipe Pemeliharaan"
      );

      const detail = await getTicketDetail({
        user: helpdesk,
        ticketId: mainTicket.id,
      });
      const whatsappMessage = buildTicketWhatsAppMessage({
        action: "Tiket Baru",
        ticket: detail,
        actor: helpdesk,
        details: [],
        url: `https://permataops.test/dashboard/tickets/${detail.id}`,
      });
      assert.match(whatsappMessage, /TIKET PEMELIHARAAN BARU/);
      assert.match(whatsappMessage, /\*Jenis Pemeliharaan:\*/);
      assert.match(whatsappMessage, /\*Objek:\*/);
      assert.match(whatsappMessage, /\*Nama\/ID Objek:\*/);
      assert.doesNotMatch(whatsappMessage, /TIKET MAINTENANCE BARU/);

      const telegramMessage = buildTicketTelegramMessage({
        action: "Tiket Baru",
        ticket: detail,
        actor: helpdesk,
        occurredAt: new Date(),
      });
      assert.match(telegramMessage, /Jenis: Pemeliharaan/);
      assert.match(telegramMessage, /Jenis Pemeliharaan:/);
      assert.match(telegramMessage, /Nama\/ID Objek: /);
      assert.doesNotMatch(telegramMessage, /Jenis: Maintenance/);
    }
  );
});
