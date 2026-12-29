import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  canTechnicianCreateTicketType,
  getTechnicianCreatableTicketTypes,
  isSerpoTechnician,
} from "@/lib/permissions";
import {
  PERMISSIONS,
  PERMISSION_DEFINITIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";
import {
  addTicketMaterial,
  createTicket,
  getTicketDetail,
  listTickets,
  takeTicket,
  updateTicketLocation,
} from "@/lib/ticket-service";
import {
  createUserWithAudit,
  getUserDetailById,
  updateUserWithAudit,
} from "@/lib/user-service";
import { createTicketSchema } from "@/lib/validations/ticket";

const RUN_ID = `TEST-SERPO-${Date.now()}`;
const cleanup = {
  userIds: [],
  ticketIds: [],
  itemIds: [],
  locationIds: [],
  categoryIds: [],
  packageIds: [],
};

test.after(async () => {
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
  await prisma.inventoryBalance.deleteMany({
    where: { itemId: { in: cleanup.itemIds } },
  });
  await prisma.inventoryItem.deleteMany({
    where: { id: { in: cleanup.itemIds } },
  });
  await prisma.stockLocation.deleteMany({
    where: { id: { in: cleanup.locationIds } },
  });
  await prisma.inventoryCategory.deleteMany({
    where: { id: { in: cleanup.categoryIds } },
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
    select: { id: true, name: true },
  });
  assert.ok(role, `Role ${name} harus tersedia di database.`);
  return role;
}

async function createTempUser({ roleId, suffix, additionalRoleIds = [] }) {
  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID}-${suffix}`,
      email: `${RUN_ID.toLowerCase()}-${suffix.toLowerCase()}@test.local`,
      password: "not-used-in-test",
      isActive: true,
      roleId,
      ...(additionalRoleIds.length > 0
        ? {
            additionalRoles: {
              create: additionalRoleIds.map((roleId) => ({ roleId })),
            },
          }
        : {}),
    },
    select: { id: true, name: true, email: true },
  });
  cleanup.userIds.push(user.id);
  return user;
}

test("definisi RBAC: semua Teknisi dapat membuat tiket operasional & SERPO mengaktifkan Aktivitas Instalasi", () => {
  assert.ok(ROLE_PERMISSIONS_MAP[ROLES.SERPO]);
  assert.deepEqual(ROLE_PERMISSIONS_MAP[ROLES.SERPO], [
    PERMISSIONS.TICKETS_CREATE_TERMINATION,
    PERMISSIONS.TICKETS_CREATE_INSTALLATION,
  ]);
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.TEKNISI].includes(
      PERMISSIONS.TICKETS_CREATE
    ),
    false
  );
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.TEKNISI].includes(
      PERMISSIONS.TICKETS_CREATE_TERMINATION
    ),
    false
  );
  assert.ok(
    PERMISSION_DEFINITIONS.some(
      (definition) =>
        definition.key === PERMISSIONS.TICKETS_CREATE_TERMINATION
    )
  );
  assert.ok(
    PERMISSION_DEFINITIONS.some(
      (definition) =>
        definition.key === PERMISSIONS.TICKETS_CREATE_INSTALLATION
    )
  );

  const serpoTechUser = {
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_CREATE_TERMINATION,
      PERMISSIONS.TICKETS_CREATE_INSTALLATION,
    ],
    additionalRoles: [{ name: ROLES.SERPO }],
  };
  assert.equal(isSerpoTechnician(serpoTechUser), true);
  assert.equal(canTechnicianCreateTicketType(serpoTechUser, "TERMINASI"), true);
  assert.equal(canTechnicianCreateTicketType(serpoTechUser, "INSTALASI"), true);
  assert.equal(
    canTechnicianCreateTicketType(serpoTechUser, "PEMELIHARAAN"),
    true
  );
  assert.equal(canTechnicianCreateTicketType(serpoTechUser, "MAINTENANCE"), false);
  assert.equal(canTechnicianCreateTicketType(serpoTechUser, "LAPORAN_KHUSUS"), false);
  assert.deepEqual(getTechnicianCreatableTicketTypes(serpoTechUser), [
    "INSTALASI",
    "TERMINASI",
    "PEMELIHARAAN",
  ]);

  const plainTechnician = {
    roleName: ROLES.TEKNISI,
    permissions: [...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI]],
    additionalRoles: [],
  };
  assert.equal(isSerpoTechnician(plainTechnician), false);
  assert.equal(canTechnicianCreateTicketType(plainTechnician, "TERMINASI"), true);
  assert.equal(canTechnicianCreateTicketType(plainTechnician, "INSTALASI"), true);
  assert.equal(
    canTechnicianCreateTicketType(plainTechnician, "PEMELIHARAAN"),
    true
  );
  assert.deepEqual(getTechnicianCreatableTicketTypes(plainTechnician), [
    "INSTALASI",
    "TERMINASI",
    "PEMELIHARAAN",
  ]);
  assert.equal(
    canTechnicianCreateTicketType({ roleName: ROLES.HELPDESK }, "INSTALASI"),
    false
  );

  assert.equal(
    isSerpoTechnician({
      roleName: ROLES.TEKNISI,
      permissions: [PERMISSIONS.TICKETS_CREATE_TERMINATION],
      additionalRoles: [],
    }),
    false
  );
  assert.equal(
    isSerpoTechnician({
      roleName: ROLES.HELPDESK,
      permissions: [PERMISSIONS.TICKETS_CREATE_TERMINATION],
      additionalRoles: [{ name: ROLES.SERPO }],
    }),
    false
  );
});

test("validasi TERMINASI: aktivitas wajib, tipe ODP dan lokasi ODP opsional", () => {
  const withoutActivity = createTicketSchema.safeParse({ type: "TERMINASI" });
  assert.equal(withoutActivity.success, false);
  assert.ok(
    withoutActivity.error.issues.some(
      (issue) => issue.path.includes("aktivitas") && /wajib/.test(issue.message)
    )
  );

  const minimal = createTicketSchema.safeParse({
    type: "TERMINASI",
    aktivitas: "Penarikan Jalur ODP",
  });
  assert.equal(minimal.success, true);
  assert.ok(minimal.data.odpType == null);
  assert.ok(minimal.data.lokasiOdp == null);

  const withOdp = createTicketSchema.parse({
    type: "TERMINASI",
    aktivitas: "Penarikan Jalur ODP",
    odpType: "ODC",
    lokasiOdp: "Jl. Merdeka",
  });
  assert.equal(withOdp.odpType, "ODC");
  assert.equal(withOdp.lokasiOdp, "Jl. Merdeka");
});

test("user TEKNISI dapat dipasang/dilepas role tambahan SERPO saja", async (t) => {
  const [serpoRole, technicianRole, helpdeskRole, superAdminRole] =
    await Promise.all([
      requiredRole(ROLES.SERPO),
      requiredRole(ROLES.TEKNISI),
      requiredRole(ROLES.HELPDESK),
      requiredRole(ROLES.SUPER_ADMIN),
    ]);
  const superAdmin = await prisma.user.findFirst({
    where: { role: { name: ROLES.SUPER_ADMIN }, isActive: true },
    select: { id: true, name: true },
  });
  assert.ok(superAdmin, "Butuh akun SUPER ADMIN untuk pengujian.");
  assert.ok(superAdminRole);

  const actor = {
    id: superAdmin.id,
    name: superAdmin.name,
    roleName: ROLES.SUPER_ADMIN,
    permissions: [],
  };

  const email = `${RUN_ID.toLowerCase()}-serpo@test.local`;
  const baseData = {
    name: `${RUN_ID} Serpo`,
    email,
    phone: null,
    roleId: technicianRole.id,
    password: "TestPass123",
    confirmPassword: "TestPass123",
    isActive: true,
  };

  const created = await createUserWithAudit({
    actor,
    data: { ...baseData, additionalRoleIds: [serpoRole.id] },
    meta: {},
  });
  cleanup.userIds.push(created.id);

  assert.equal(created.role.name, ROLES.TEKNISI);
  assert.deepEqual(
    created.additionalRoles.map((role) => role.name),
    [ROLES.SERPO]
  );

  const detail = await getUserDetailById(created.id);
  assert.deepEqual(
    detail.additionalRoles.map((role) => role.name),
    [ROLES.SERPO]
  );
  assert.ok(
    detail.permissions.some(
      (permission) =>
        permission.key === PERMISSIONS.TICKETS_CREATE_TERMINATION
    ),
    "Permission SERPO harus tergabung pada detail pengguna."
  );

  await t.test("update tanpa additionalRoleIds mempertahankan SERPO", async () => {
    const updated = await updateUserWithAudit({
      actor,
      userId: created.id,
      data: {
        name: created.name,
        email: created.email,
        phone: created.phone,
        roleId: technicianRole.id,
      },
      meta: {},
    });
    assert.deepEqual(
      updated.additionalRoles.map((role) => role.name),
      [ROLES.SERPO]
    );
  });

  await t.test("update dapat melepas dan memasang ulang SERPO", async () => {
    const removed = await updateUserWithAudit({
      actor,
      userId: created.id,
      data: {
        name: created.name,
        email: created.email,
        phone: created.phone,
        roleId: technicianRole.id,
        additionalRoleIds: [],
      },
      meta: {},
    });
    assert.deepEqual(removed.additionalRoles, []);

    const attached = await updateUserWithAudit({
      actor,
      userId: created.id,
      data: {
        name: created.name,
        email: created.email,
        phone: created.phone,
        roleId: technicianRole.id,
        additionalRoleIds: [serpoRole.id],
      },
      meta: {},
    });
    assert.deepEqual(
      attached.additionalRoles.map((role) => role.name),
      [ROLES.SERPO]
    );
  });

  await t.test("menolak SERPO pada role utama non-TEKNISI", async () => {
    await assert.rejects(
      createUserWithAudit({
        actor,
        data: {
          ...baseData,
          name: `${RUN_ID} Helpdesk Serpo`,
          email: `${RUN_ID.toLowerCase()}-hd@test.local`,
          roleId: helpdeskRole.id,
          additionalRoleIds: [serpoRole.id],
        },
        meta: {},
      }),
      (error) => error.statusCode === 400
    );
  });

  await t.test("menolak SERPO sebagai role utama", async () => {
    await assert.rejects(
      createUserWithAudit({
        actor,
        data: {
          ...baseData,
          name: `${RUN_ID} Primary Serpo`,
          email: `${RUN_ID.toLowerCase()}-primary@test.local`,
          roleId: serpoRole.id,
          additionalRoleIds: [],
        },
        meta: {},
      }),
      (error) => error.statusCode === 400
    );
  });

  await t.test("menolak pindah role ke HELPDESK sambil membawa SERPO", async () => {
    await assert.rejects(
      updateUserWithAudit({
        actor,
        userId: created.id,
        data: {
          name: created.name,
          email: created.email,
          phone: created.phone,
          roleId: helpdeskRole.id,
          additionalRoleIds: [serpoRole.id],
        },
        meta: {},
      }),
      (error) => error.statusCode === 400
    );
  });

  await t.test("pindah role ke HELPDESK tanpa SERPO membersihkan role tambahan", async () => {
    const moved = await updateUserWithAudit({
      actor,
      userId: created.id,
      data: {
        name: created.name,
        email: created.email,
        phone: created.phone,
        roleId: helpdeskRole.id,
      },
      meta: {},
    });
    assert.equal(moved.role.name, ROLES.HELPDESK);
    assert.deepEqual(moved.additionalRoles, []);
  });
});

test("semua Teknisi dapat membuat tiket operasional dan tiket langsung melekat", async (t) => {
  const previousDisabled = process.env.OPS_NOTIFIER_DISABLED;
  process.env.OPS_NOTIFIER_DISABLED = "true";

  try {
    const [serpoRole, technicianRole, helpdeskRole] = await Promise.all([
      requiredRole(ROLES.SERPO),
      requiredRole(ROLES.TEKNISI),
      requiredRole(ROLES.HELPDESK),
    ]);

    const technicianNoSerpo = await createTempUser({
      roleId: technicianRole.id,
      suffix: "TANPASERPO",
    });
    const technicianSerpo = await createTempUser({
      roleId: technicianRole.id,
      suffix: "DENGANSERPO",
      additionalRoleIds: [serpoRole.id],
    });
    const helpdeskUser = await createTempUser({
      roleId: helpdeskRole.id,
      suffix: "HELPDESK",
    });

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
        name: `${RUN_ID}-ITEM`,
        code: `${RUN_ID}-ITEM`,
        unit: "pcs",
        categoryId: category.id,
      },
      select: { id: true },
    });
    cleanup.itemIds.push(item.id);
    await prisma.inventoryBalance.create({
      data: { itemId: item.id, locationId: location.id, quantity: 10 },
    });

    const techActor = (user, serpo = false) => ({
      id: user.id,
      name: user.name,
      roleName: ROLES.TEKNISI,
      permissions: [
        ...ROLE_PERMISSIONS_MAP[ROLES.TEKNISI],
        ...(serpo ? ROLE_PERMISSIONS_MAP[ROLES.SERPO] : []),
        PERMISSIONS.TICKETS_VIEW,
      ],
      additionalRoles: serpo
        ? [{ id: serpoRole.id, name: ROLES.SERPO }]
        : [],
    });
    const helpdeskActor = {
      id: helpdeskUser.id,
      name: helpdeskUser.name,
      roleName: ROLES.HELPDESK,
      permissions: [
        ...ROLE_PERMISSIONS_MAP[ROLES.HELPDESK],
        PERMISSIONS.TICKETS_VIEW,
      ],
      additionalRoles: [],
    };

    const terminasiPayload = createTicketSchema.parse({
      type: "TERMINASI",
      aktivitas: `${RUN_ID} Pembukaan Jalur`,
      odpType: "ODP Test",
      lokasiOdp: "Lokasi Uji",
      keterangan: "Uji pembuatan Terminasi Serpo",
    });

    await t.test("Teknisi tanpa SERPO dapat membuat TERMINASI langsung PROSES", async () => {
      const created = await createTicket({
        actor: techActor(technicianNoSerpo, false),
        data: terminasiPayload,
        meta: {},
      });
      cleanup.ticketIds.push(created.id);

      assert.equal(created.type, "TERMINASI");
      assert.equal(created.status, "PROSES");
      assert.equal(created.createdBy.id, technicianNoSerpo.id);
      assert.equal(created.assignments.length, 1);
      assert.equal(
        created.assignments[0].technicianId,
        technicianNoSerpo.id
      );
      assert.equal(created.assignments[0].status, "DIAMBIL");
    });

    await t.test("Teknisi ditolak membuat jenis tiket non-operasional teknisi", async () => {
      for (const actor of [
        techActor(technicianNoSerpo, false),
        techActor(technicianSerpo, true),
      ]) {
        await assert.rejects(
          createTicket({
            actor,
            data: { type: "MAINTENANCE" },
            meta: {},
          }),
          (error) =>
            error.statusCode === 403 &&
            /hanya dapat membuat tiket jenis INSTALASI, TERMINASI, atau PEMELIHARAAN/.test(
              error.message
            )
        );

        await assert.rejects(
          createTicket({
            actor,
            data: { type: "LAPORAN_KHUSUS" },
            meta: {},
          }),
          (error) => error.statusCode === 403
        );
      }
    });

    let createdId = null;
    await t.test("pembuatan TERMINASI langsung PROSES dan melekat ke pembuat", async () => {
      const created = await createTicket({
        actor: techActor(technicianSerpo, true),
        data: terminasiPayload,
        meta: {},
      });
      createdId = created.id;
      cleanup.ticketIds.push(created.id);

      assert.equal(created.type, "TERMINASI");
      assert.equal(created.status, "PROSES");
      assert.equal(created.createdBy.id, technicianSerpo.id);
      assert.equal(created.assignments.length, 1);
      assert.equal(
        created.assignments[0].technicianId,
        technicianSerpo.id
      );
      assert.equal(created.assignments[0].status, "DIAMBIL");
      assert.ok(created.assignments[0].acceptedAt);
      assert.equal(
        created.activities.some(
          (activity) =>
            activity.action === "TIKET_DIBUAT" &&
            activity.toStatus === "PROSES"
        ),
        true
      );
      assert.equal(
        created.activities.some(
          (activity) => activity.action === "TIKET_DIAMBIL"
        ),
        false,
        "Tiket Serpo tidak melalui langkah Ambil Tiket."
      );

      const mine = await listTickets({
        user: techActor(technicianSerpo, true),
        scope: "mine",
        limit: 20,
      });
      assert.ok(mine.items.some((item) => item.id === created.id));

      const notifications = await prisma.notification.findMany({
        where: { ticketId: created.id },
        select: { title: true },
      });
      assert.ok(
        notifications.some(
          (notification) => notification.title === "Tiket Terminasi Dibuat"
        )
      );
      assert.equal(
        notifications.some(
          (notification) => notification.title === "Tiket Baru Tersedia"
        ),
        false
      );

      const otherActor = techActor(technicianNoSerpo, false);
      await assert.rejects(
        takeTicket({
          actor: otherActor,
          ticketId: created.id,
          meta: {},
        }),
        (error) => error.statusCode === 403
      );

      const detail = await getTicketDetail({
        user: techActor(technicianSerpo, true),
        ticketId: created.id,
      });
      assert.equal(detail.status, "PROSES");
      assert.equal(detail.assignments[0].status, "DIAMBIL");
    });

    await t.test("material ditolak saat membuat TERMINASI dan diisi setelah tiket dibuat", async () => {
      const payloadWithMaterial = createTicketSchema.parse({
        ...terminasiPayload,
        aktivitas: `${RUN_ID} Pembukaan Jalur dengan Material`,
        materialUsages: [
          {
            source: "GUDANG_KANTOR",
            itemId: item.id,
            locationId: location.id,
            quantity: "2",
            notes: "Material dicatat saat tiket dibuat",
          },
        ],
      });

      await assert.rejects(
        createTicket({
          actor: techActor(technicianSerpo, true),
          data: payloadWithMaterial,
          meta: {},
        }),
        (error) =>
          error.statusCode === 400 &&
          /Material tidak dapat diisi saat membuat tiket Terminasi/.test(
            error.message
          )
      );

      const created = await createTicket({
        actor: techActor(technicianSerpo, true),
        data: createTicketSchema.parse({
          ...terminasiPayload,
          aktivitas: `${RUN_ID} Pembukaan Jalur Material Setelah Dibuat`,
        }),
        meta: {},
      });
      cleanup.ticketIds.push(created.id);
      assert.equal(created.materialUsages.length, 0);

      const updated = await addTicketMaterial({
        actor: techActor(technicianSerpo, true),
        ticketId: created.id,
        items: [
          {
            source: "GUDANG_KANTOR",
            itemId: item.id,
            locationId: location.id,
            quantity: "2",
            notes: "Material ditambahkan setelah tiket dibuat",
          },
        ],
        meta: {},
      });

      assert.equal(updated.status, "PROSES");
      assert.equal(updated.materialUsages.length, 1);
      assert.equal(updated.materialUsages[0].itemId, item.id);
      assert.equal(updated.materialUsages[0].locationId, location.id);
      assert.equal(Number(updated.materialUsages[0].quantity), 2);
      assert.equal(updated.materialUsages[0].deductedAt, null);
      assert.equal(
        updated.activities.some(
          (activity) => activity.action === "MATERIAL_DITAMBAHKAN"
        ),
        true
      );

      const balance = await prisma.inventoryBalance.findUnique({
        where: {
          itemId_locationId: { itemId: item.id, locationId: location.id },
        },
        select: { quantity: true },
      });
      assert.equal(Number(balance.quantity), 10);
    });

    await t.test("GPS dapat diisi setelah tiket TERMINASI dibuat selama belum DONE", async () => {
      const created = await createTicket({
        actor: techActor(technicianSerpo, true),
        data: createTicketSchema.parse({
          ...terminasiPayload,
          aktivitas: `${RUN_ID} Pembukaan Jalur GPS Setelah Dibuat`,
        }),
        meta: {},
      });
      cleanup.ticketIds.push(created.id);
      assert.equal(created.termination.latitude, null);
      assert.equal(created.termination.longitude, null);

      const updated = await updateTicketLocation({
        actor: techActor(technicianSerpo, true),
        ticketId: created.id,
        latitude: -6.2,
        longitude: 106.8,
        meta: {},
      });

      assert.equal(Number(updated.termination.latitude), -6.2);
      assert.equal(Number(updated.termination.longitude), 106.8);
      assert.match(
        updated.termination.mapUrl,
        /^https:\/\/maps\.google\.com\/\?q=-6\.2,106\.8$/
      );
      const storedTicket = await prisma.ticket.findUnique({
        where: { id: created.id },
        select: { completionLatitude: true, completionLongitude: true },
      });
      assert.equal(storedTicket.completionLatitude, -6.2);
      assert.equal(storedTicket.completionLongitude, 106.8);
    });

    await t.test("Teknisi ber-SERPO dapat membuat INSTALASI langsung PROSES dan melekat ke pembuat", async () => {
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

      const instalasiPayload = createTicketSchema.parse({
        type: "INSTALASI",
        layanan: "Instalasi Baru",
        salesName: "Sales Uji",
        customerName: `${RUN_ID} Lembaga Trial`,
        customerPhone: "081234567890",
        packageId: servicePackage.id,
        keterangan: "Instalasi trial lembaga",
      });
      const created = await createTicket({
        actor: techActor(technicianSerpo, true),
        data: instalasiPayload,
        meta: {},
      });
      cleanup.ticketIds.push(created.id);

      assert.equal(created.type, "INSTALASI");
      assert.equal(created.status, "PROSES");
      assert.equal(created.createdBy.id, technicianSerpo.id);
      assert.equal(created.installation?.layanan, "Instalasi Baru");
      assert.equal(created.assignments.length, 1);
      assert.equal(created.assignments[0].technicianId, technicianSerpo.id);
      assert.equal(created.assignments[0].status, "DIAMBIL");
      assert.ok(created.assignments[0].acceptedAt);
      assert.equal(
        created.activities.some(
          (activity) =>
            activity.action === "TIKET_DIBUAT" &&
            activity.toStatus === "PROSES"
        ),
        true
      );
      assert.equal(
        created.activities.some(
          (activity) => activity.action === "TIKET_DIAMBIL"
        ),
        false
      );
      assert.deepEqual(created.installation?.activities, []);
      const createdDetail = await getTicketDetail({
        user: techActor(technicianSerpo, true),
        ticketId: created.id,
      });
      assert.equal(createdDetail.installationActivityEnabled, true);

      const mine = await listTickets({
        user: techActor(technicianSerpo, true),
        scope: "mine",
        limit: 20,
      });
      assert.ok(mine.items.some((item) => item.id === created.id));

      const notifications = await prisma.notification.findMany({
        where: { ticketId: created.id },
        select: { title: true },
      });
      assert.ok(
        notifications.some(
          (notification) => notification.title === "Tiket Instalasi Dibuat"
        )
      );
    });

    await t.test("Teknisi tanpa SERPO dapat membuat INSTALASI dan PEMELIHARAAN tanpa izin tambahan", async () => {
      let servicePackage = await prisma.servicePackage.findFirst({
        where: { isActive: true },
        select: { id: true },
      });
      if (!servicePackage) {
        servicePackage = await prisma.servicePackage.create({
          data: { name: `${RUN_ID}-PAKET-SPLIT`, speedMbps: 50, isActive: true },
          select: { id: true },
        });
        cleanup.packageIds.push(servicePackage.id);
      }

      const actor = techActor(technicianNoSerpo, false);
      const createdInstallation = await createTicket({
        actor,
        data: createTicketSchema.parse({
          type: "INSTALASI",
          layanan: "Migrasi",
          customerName: `${RUN_ID} Lembaga Migrasi`,
          packageId: servicePackage.id,
        }),
        meta: {},
      });
      cleanup.ticketIds.push(createdInstallation.id);
      assert.equal(createdInstallation.type, "INSTALASI");
      assert.equal(createdInstallation.status, "PROSES");
      assert.equal(
        createdInstallation.assignments[0].technicianId,
        technicianNoSerpo.id
      );

      const createdPemeliharaan = await createTicket({
        actor,
        data: createTicketSchema.parse({
          type: "PEMELIHARAAN",
          lokasi: "Lokasi Uji",
          alamatLengkap: "Jl. Uji Pemeliharaan",
          objek: "ODP",
          namaObjek: "ODP-UJI-SERPO",
          jenisPemeliharaan: "PREVENTIVE_MAINTENANCE",
          uraianPekerjaan: "Pengecekan rutin perangkat",
          broadcastEnabled: false,
        }),
        meta: {},
      });
      cleanup.ticketIds.push(createdPemeliharaan.id);
      assert.equal(createdPemeliharaan.type, "PEMELIHARAAN");
      assert.equal(createdPemeliharaan.status, "PROSES");
      assert.equal(
        createdPemeliharaan.assignments[0].technicianId,
        technicianNoSerpo.id
      );
    });

    await t.test("Helpdesk tetap dapat membuat TERMINASI berstatus BARU", async () => {
      const created = await createTicket({
        actor: helpdeskActor,
        data: terminasiPayload,
        meta: {},
      });
      cleanup.ticketIds.push(created.id);
      assert.equal(created.status, "BARU");
      assert.equal(created.assignments.length, 0);
      assert.equal(created.createdBy.id, helpdeskUser.id);
    });
  } finally {
    if (previousDisabled === undefined) delete process.env.OPS_NOTIFIER_DISABLED;
    else process.env.OPS_NOTIFIER_DISABLED = previousDisabled;
  }
});
