import "dotenv/config";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { access, unlink } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { getPeriodKey } from "@/lib/ticket-period";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";
import { createUserWithAudit } from "@/lib/user-service";
import {
  canTechnicianCreateTicketType,
  getTechnicianCreatableTicketTypes,
  isSerpoTechnician,
} from "@/lib/permissions";
import { createTicketSchema } from "@/lib/validations/ticket";
import {
  completeTicket,
  createTicket,
  getTicketDetail,
} from "@/lib/ticket-service";
import {
  deleteTicketWorkActivity,
  getTicketWorkActivityFile,
  getTicketWorkActivityPhotoFile,
  saveTicketWorkActivity,
} from "@/lib/ticket-work-activity-service";
import {
  ensureHousePhotoEvidence,
  ensureSupportingPhotoEvidence,
} from "./helpers/complete-ticket-fixtures.mjs";

const RUN_ID = `TEST-WORKACT-${Date.now()}`;
const FAKE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const cleanup = {
  ticketIds: [],
  userIds: [],
  auditIds: [],
};

async function requiredRole(name) {
  const role = await prisma.role.findUnique({
    where: { name },
    select: { id: true },
  });
  assert.ok(role, `Role ${name} harus tersedia di database.`);
  return role;
}

async function createUser(roleName, suffix) {
  const role = await requiredRole(roleName);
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

function technicianActor(user) {
  return {
    id: user.id,
    name: user.name,
    roleName: ROLES.TEKNISI,
    permissions: [...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI]],
  };
}

async function createTicketFixture({
  type = "LAPORAN_KHUSUS",
  technicianId = null,
  suffix = randomUUID().slice(0, 8),
} = {}) {
  const creator = await getAnyUser();
  const ticketId = randomUUID();
  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-${suffix}`,
      periodKey: getPeriodKey(new Date()),
      type,
      status: "PROSES",
      customerName: `${RUN_ID} Pelanggan`,
      createdById: creator.id,
      ...(technicianId
        ? {
            assignments: {
              create: {
                technicianId,
                status: "DIAMBIL",
                acceptedAt: new Date(),
              },
            },
          }
        : {}),
    },
  });
  cleanup.ticketIds.push(ticketId);
  return ticketId;
}

async function getAnyUser() {
  const user = await prisma.user.findFirst({ select: { id: true, name: true } });
  assert.ok(user, "Butuh minimal satu user di database.");
  return user;
}

test.after(async () => {
  const activities = await prisma.ticketWorkActivity.findMany({
    where: { ticketId: { in: cleanup.ticketIds } },
    select: { photoPath: true, photos: true },
  });
  const storageRoot = path.join(process.cwd(), "storage");
  const photoPaths = activities.flatMap((activity) => [
    ...(activity.photoPath ? [activity.photoPath] : []),
    ...(Array.isArray(activity.photos)
      ? activity.photos
          .map((photo) => photo?.storagePath)
          .filter(Boolean)
      : []),
  ]);
  await Promise.all(
    photoPaths.map((storagePath) =>
      unlink(path.join(storageRoot, storagePath)).catch(() => {})
    )
  );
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
        { entityId: { in: cleanup.ticketIds } },
        { entityId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  await prisma.$disconnect();
});

test("role tambahan SERPO tetap tersedia sebagai label dan syarat membuat tiket operasional teknisi", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";
  try {
    assert.equal(ROLES.SERPO, "SERPO");
    const serpoRole = await prisma.role.findUnique({
      where: { name: ROLES.SERPO },
      select: { id: true },
    });
    assert.ok(serpoRole);
    assert.deepEqual(ROLE_PERMISSIONS_MAP[ROLES.SERPO], [
      PERMISSIONS.TICKETS_CREATE_TERMINATION,
      PERMISSIONS.TICKETS_CREATE_INSTALLATION,
    ]);

    const serpoTech = {
      roleName: ROLES.TEKNISI,
      permissions: [
        ...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI],
        ...ROLE_PERMISSIONS_MAP[ROLES.SERPO],
      ],
      additionalRoles: [{ name: ROLES.SERPO }],
    };
    const plainTech = {
      roleName: ROLES.TEKNISI,
      permissions: [...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI]],
      additionalRoles: [],
    };
    assert.equal(isSerpoTechnician(serpoTech), true);
    for (const type of ["INSTALASI", "TERMINASI", "PEMELIHARAAN"]) {
      assert.equal(canTechnicianCreateTicketType(serpoTech, type), true);
      assert.equal(canTechnicianCreateTicketType(plainTech, type), false);
    }
    assert.deepEqual(getTechnicianCreatableTicketTypes(serpoTech), [
      "INSTALASI",
      "TERMINASI",
      "PEMELIHARAAN",
    ]);
    assert.deepEqual(getTechnicianCreatableTicketTypes(plainTech), []);
    assert.equal(canTechnicianCreateTicketType(serpoTech, "MAINTENANCE"), false);
    assert.equal(canTechnicianCreateTicketType(serpoTech, "LAPORAN_KHUSUS"), false);

    const actorUser = await getAnyUser();
    const superAdmin = {
      id: actorUser.id,
      name: "Test Super Admin",
      roleName: ROLES.SUPER_ADMIN,
      permissions: [],
    };
    const technicianRole = await requiredRole(ROLES.TEKNISI);
    const createdUser = await createUserWithAudit({
      actor: superAdmin,
      data: {
        name: `${RUN_ID} SERPO`,
        email: `${RUN_ID.toLowerCase()}-serpo@test.local`,
        phone: null,
        roleId: technicianRole.id,
        additionalRoleIds: [serpoRole.id],
        password: "StrongPass!23",
        confirmPassword: "StrongPass!23",
        isActive: true,
      },
      meta: {},
    });
    cleanup.userIds.push(createdUser.id);
    assert.deepEqual(
      createdUser.additionalRoles.map((role) => role.name),
      [ROLES.SERPO]
    );

    const techRow = await prisma.user.findUnique({
      where: { id: createdUser.id },
      select: { name: true },
    });
    const payload = createTicketSchema.parse({
      type: "TERMINASI",
      aktivitas: `${RUN_ID} Pembukaan Jalur`,
    });
    const plainActor = {
      id: createdUser.id,
      name: techRow.name,
      roleName: ROLES.TEKNISI,
      permissions: [...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI]],
      additionalRoles: [],
    };
    await assert.rejects(
      createTicket({ actor: plainActor, data: payload, meta: {} }),
      (error) =>
        error.statusCode === 403 && /role tambahan SERPO/.test(error.message)
    );

    const serpoActor = {
      ...plainActor,
      permissions: [
        ...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI],
        ...ROLE_PERMISSIONS_MAP[ROLES.SERPO],
      ],
      additionalRoles: [{ id: serpoRole.id, name: ROLES.SERPO }],
    };
    const createdTicket = await createTicket({
      actor: serpoActor,
      data: payload,
      meta: {},
    });
    cleanup.ticketIds.push(createdTicket.id);
    assert.equal(createdTicket.type, "TERMINASI");
    assert.equal(createdTicket.status, "PROSES");
    assert.equal(createdTicket.assignments[0].technicianId, createdUser.id);
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});

test("aktivitas pengerjaan generik: semua jenis tiket, semua teknisi bertugas, foto opsional", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";
  try {
    const technician = await createUser(ROLES.TEKNISI, "tech");
    const otherTechnician = await createUser(ROLES.TEKNISI, "tech-lain");
    const helpdesk = await createUser(ROLES.HELPDESK, "helpdesk");
    const admin = await getAnyUser();
    const actor = technicianActor(technician);

    const ticketId = await createTicketFixture({
      type: "MAINTENANCE",
      technicianId: technician.id,
      suffix: "MAINT",
    });

    await assert.rejects(
      saveTicketWorkActivity({
        actor,
        ticketId,
        description: "   ",
        meta: {},
      }),
      (error) => error.statusCode === 400
    );

    const plain = await saveTicketWorkActivity({
      actor,
      ticketId,
      description: "Pemeriksaan koneksi dan perangkat",
      meta: {},
    });
    assert.equal(plain.hasPhoto, false);
    assert.equal(plain.createdBy.id, technician.id);

    const withPhoto = await saveTicketWorkActivity({
      actor,
      ticketId,
      description: "Pemasangan konektor baru",
      file: {
        buffer: FAKE_JPEG,
        mimeType: "image/jpeg",
        name: "aktivitas.jpg",
      },
      meta: {},
    });
    assert.equal(withPhoto.hasPhoto, true);
    assert.match(
      withPhoto.photoUrl,
      new RegExp(`/api/tickets/${ticketId}/activities/${withPhoto.id}/file$`)
    );

    const detail = await getTicketDetail({ user: actor, ticketId });
    assert.equal(detail.workActivities.length, 2);
    assert.equal(detail.workActivities[1].description, "Pemasangan konektor baru");

    const file = await getTicketWorkActivityFile({
      user: actor,
      ticketId,
      activityId: withPhoto.id,
    });
    assert.equal(file.mimeType, "image/jpeg");
    assert.deepEqual(Buffer.from(file.buffer), FAKE_JPEG);

    assert.equal(withPhoto.photos.length, 1);
    const stored = await prisma.ticketWorkActivity.findUnique({
      where: { id: withPhoto.id },
      select: { photos: true },
    });
    const storedPhotoPath = stored?.photos?.[0]?.storagePath;
    assert.ok(storedPhotoPath);
    const absolutePath = path.join(process.cwd(), "storage", storedPhotoPath);
    await access(absolutePath);
    const logAdded = await prisma.ticketActivity.findFirst({
      where: { ticketId, action: "AKTIVITAS_PENGERJAAN_DITAMBAHKAN" },
      select: { id: true },
    });
    assert.ok(logAdded);

    const otherActor = technicianActor(otherTechnician);
    await assert.rejects(
      saveTicketWorkActivity({
        actor: otherActor,
        ticketId,
        description: "Tidak sedang bertugas",
        meta: {},
      }),
      (error) => error.statusCode === 403
    );

    const helpdeskActor = {
      id: helpdesk.id,
      name: helpdesk.name,
      roleName: ROLES.HELPDESK,
      permissions: [...ROLE_PERMISSIONS_MAP[ROLES.HELPDESK]],
    };
    await assert.rejects(
      saveTicketWorkActivity({
        actor: helpdeskActor,
        ticketId,
        description: "Helpdesk tidak boleh mengelola",
        meta: {},
      }),
      (error) => error.statusCode === 403
    );

    const superAdmin = {
      id: admin.id,
      name: "Test Super Admin",
      roleName: ROLES.SUPER_ADMIN,
      permissions: [],
    };
    const byAdmin = await saveTicketWorkActivity({
      actor: superAdmin,
      ticketId,
      description: "Ditambahkan Super Admin",
      meta: {},
    });
    assert.ok(byAdmin.id);

    const deleted = await deleteTicketWorkActivity({
      actor,
      ticketId,
      activityId: withPhoto.id,
      meta: {},
    });
    assert.equal(deleted.id, withPhoto.id);
    await assert.rejects(
      access(absolutePath),
      (error) => error.code === "ENOENT"
    );

    const afterDelete = await getTicketDetail({ user: actor, ticketId });
    assert.equal(afterDelete.workActivities.length, 2);
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});

test("aktivitas pengerjaan mendukung banyak foto tanpa batas", async () => {
  const technician = await createUser(ROLES.TEKNISI, "tech-multiphoto");
  const actor = technicianActor(technician);
  const ticketId = await createTicketFixture({
    type: "INSTALASI",
    technicianId: technician.id,
    suffix: "MULTIPHOTO",
  });

  const files = Array.from({ length: 5 }, (_, index) => ({
    buffer: FAKE_JPEG,
    mimeType: "image/jpeg",
    name: `aktivitas-${index + 1}.jpg`,
  }));
  const activity = await saveTicketWorkActivity({
    actor,
    ticketId,
    description: "Pekerjaan dengan banyak foto",
    files,
    meta: {},
  });
  assert.equal(activity.photos.length, 5);
  assert.equal(activity.hasPhoto, true);
  assert.match(
    activity.photoUrl,
    new RegExp(`/api/tickets/${ticketId}/activities/${activity.id}/file$`)
  );

  const detail = await getTicketDetail({ user: actor, ticketId });
  assert.equal(detail.workActivities[0].photos.length, 5);

  const secondPhoto = activity.photos[1];
  const file = await getTicketWorkActivityPhotoFile({
    user: actor,
    ticketId,
    activityId: activity.id,
    photoId: secondPhoto.id,
  });
  assert.equal(file.fileName, "aktivitas-2.jpg");
  assert.deepEqual(Buffer.from(file.buffer), FAKE_JPEG);

  const stored = await prisma.ticketWorkActivity.findUnique({
    where: { id: activity.id },
    select: { photos: true },
  });
  const absolutePaths = stored.photos.map((photo) =>
    path.join(process.cwd(), "storage", photo.storagePath)
  );
  for (const absolutePath of absolutePaths) {
    await access(absolutePath);
  }

  await deleteTicketWorkActivity({
    actor,
    ticketId,
    activityId: activity.id,
    meta: {},
  });
  for (const absolutePath of absolutePaths) {
    await assert.rejects(
      access(absolutePath),
      (error) => error.code === "ENOENT"
    );
  }
});

test("setiap penambahan aktivitas pengerjaan mengirim pesan Telegram kumulatif", async () => {
  const keys = [
    "OPS_NOTIFIER_URL",
    "OPS_NOTIFIER_API_TOKEN",
    "OPS_NOTIFIER_SEND_TIMEOUT_MS",
    "WA_NOTIFIER_URL",
    "WA_NOTIFIER_API_TOKEN",
    "WA_NOTIFIER_SEND_TIMEOUT_MS",
    "APP_BASE_URL",
    "NODE_TEST_CONTEXT",
    "OPS_NOTIFIER_DISABLED",
    "WA_NOTIFIER_DISABLED",
  ];
  const originals = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const posts = [];
  const server = http.createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/status") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "telegram_only", lastSentAt: null }));
      return;
    }
    let raw = "";
    for await (const chunk of request) raw += chunk;
    posts.push(JSON.parse(raw || "{}"));
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        status: "sent",
        channel: "telegram",
        messageId: `TG-${posts.length}`,
        sentAt: "2026-12-21T04:15:02.418Z",
      })
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();

  const technician = await createUser(ROLES.TEKNISI, "tech-broadcast-activity");
  const actor = technicianActor(technician);
  const ticketId = await createTicketFixture({
    type: "LAPORAN_KHUSUS",
    technicianId: technician.id,
    suffix: "ACTBROADCAST",
  });

  try {
    for (const key of keys) delete process.env[key];
    process.env.OPS_NOTIFIER_URL = `http://127.0.0.1:${address.port}`;
    process.env.OPS_NOTIFIER_API_TOKEN = "test-token";
    process.env.APP_BASE_URL = "https://ops.example.com";

    await saveTicketWorkActivity({
      actor,
      ticketId,
      description: "Cek kabel di rumah pelanggan",
      files: [],
      meta: {},
    });
    assert.equal(posts.length, 1);
    assert.equal(posts[0].channel, "telegram");
    assert.match(posts[0].message, /^INFO TIKET/);
    assert.match(posts[0].message, /AKTIVITAS/);
    assert.match(posts[0].message, /- Cek kabel di rumah pelanggan$/);
    assert.deepEqual(posts[0].button, {
      text: "Lihat Tiket",
      url: `https://ops.example.com/dashboard/tickets/${ticketId}`,
    });

    await saveTicketWorkActivity({
      actor,
      ticketId,
      description: "Ganti konektor",
      files: [],
      meta: {},
    });
    assert.equal(posts.length, 2);
    assert.match(
      posts[1].message,
      /- Cek kabel di rumah pelanggan\n\d{2}:\d{2} - Ganti konektor$/
    );
    assert.equal(
      posts.some((post) => post.channel === "whatsapp"),
      false
    );
  } finally {
    for (const key of keys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
    await new Promise((resolve) => server.close(resolve));
  }
});

test("semua jenis tiket wajib minimal 1 aktivitas pengerjaan sebelum diajukan selesai", async () => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";
  try {
    const technician = await createUser(ROLES.TEKNISI, "tech-complete");
    const actor = technicianActor(technician);
    const types = [
      "LAPORAN_KHUSUS",
      "INSTALASI",
      "MAINTENANCE",
      "TERMINASI",
      "PEMELIHARAAN",
    ];

    for (const type of types) {
      const ticketId = await createTicketFixture({
        type,
        technicianId: technician.id,
        suffix: `TYPE-${type}`,
      });
      await ensureHousePhotoEvidence(ticketId, technician.id);
      await ensureSupportingPhotoEvidence(ticketId, technician.id);

      await assert.rejects(
        completeTicket({
          actor,
          ticketId,
          confirmNoMaterial: true,
          generalNotes: "Selesai",
          latitude: -6.2,
          longitude: 106.8,
          meta: {},
        }),
        (error) =>
          error.statusCode === 409 &&
          /aktivitas pengerjaan/i.test(error.message)
      );

      await saveTicketWorkActivity({
        actor,
        ticketId,
        description: `Pekerjaan tiket ${type}`,
        meta: {},
      });

      const submitted = await completeTicket({
        actor,
        ticketId,
        confirmNoMaterial: true,
        generalNotes: "Selesai",
        latitude: -6.2,
        longitude: 106.8,
        meta: {},
      });
      assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");
      assert.equal(submitted.workActivities.length, 1);
    }
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});
