import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { updateOwnProfileWithAudit } from "@/lib/user-service";
import { updateOwnProfileSchema } from "@/lib/validations/user";

const RUN_ID = `TEST-PROFILE-${Date.now()}`;
const cleanup = {
  userIds: [],
};

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { userId: { in: cleanup.userIds } },
        { entityId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.user.deleteMany({
    where: { id: { in: cleanup.userIds } },
  });
  await prisma.$disconnect();
});

async function createTempUser({ email, isActive = true, roleName }) {
  const role = roleName
    ? await prisma.role.findFirst({
        where: { name: roleName },
        select: { id: true },
      })
    : await prisma.role.findFirst({ select: { id: true } });
  assert.ok(role, "Butuh minimal satu role di database untuk pengujian.");

  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID} User`,
      email,
      password: "hashed-password-for-test-only",
      phone: null,
      isActive,
      roleId: role.id,
    },
    select: { id: true, email: true },
  });
  cleanup.userIds.push(user.id);
  return user;
}

test("pengguna role mana pun dapat memperbarui profilnya sendiri", async (t) => {
  const existingUser = await prisma.user.findFirst({
    select: { id: true, email: true },
  });
  assert.ok(existingUser, "Butuh minimal satu user di database untuk pengujian.");

  await t.test("schema profil menolak email tidak valid dan menerima telepon kosong", () => {
    const invalid = updateOwnProfileSchema.safeParse({
      name: "Nama Test",
      email: "bukan-email",
      phone: null,
    });
    assert.equal(invalid.success, false);

    const valid = updateOwnProfileSchema.safeParse({
      name: "Nama Test",
      email: " BARU@Contoh.ID ",
      phone: " ",
    });
    assert.equal(valid.success, true);
    assert.equal(valid.data.email, "baru@contoh.id");
    assert.equal(valid.data.phone, null);
  });

  await t.test("teknisi dapat mengubah nama, email, dan telepon sendiri", async () => {
    const technician = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-teknisi@contoh.id`,
      roleName: "TEKNISI",
    });

    const updated = await updateOwnProfileWithAudit({
      actorId: technician.id,
      data: {
        name: `${RUN_ID} Teknisi Baru`,
        email: `${RUN_ID.toLowerCase()}-teknisi-baru@contoh.id`,
        phone: "081200001111",
      },
      meta: {},
    });

    assert.equal(updated.name, `${RUN_ID} Teknisi Baru`);
    assert.equal(updated.email, `${RUN_ID.toLowerCase()}-teknisi-baru@contoh.id`);
    assert.equal(updated.phone, "081200001111");

    const stored = await prisma.user.findUnique({
      where: { id: technician.id },
      select: { name: true, email: true, phone: true },
    });
    assert.deepEqual(stored, {
      name: `${RUN_ID} Teknisi Baru`,
      email: `${RUN_ID.toLowerCase()}-teknisi-baru@contoh.id`,
      phone: "081200001111",
    });

    const audit = await prisma.auditLog.findFirst({
      where: { userId: technician.id, action: "USER_PROFILE_UPDATED" },
      select: { id: true },
    });
    assert.ok(audit, "Audit log pembaruan profil tidak ditemukan.");
  });

  await t.test("email yang sudah dipakai pengguna lain ditolak", async () => {
    const user = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-duplicate@contoh.id`,
    });

    await assert.rejects(
      updateOwnProfileWithAudit({
        actorId: user.id,
        data: {
          name: "Nama Test",
          email: existingUser.email,
          phone: null,
        },
        meta: {},
      }),
      (error) => error.statusCode === 409
    );
  });

  await t.test("akun nonaktif tidak dapat memperbarui profil", async () => {
    const inactive = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-inactive@contoh.id`,
      isActive: false,
    });

    await assert.rejects(
      updateOwnProfileWithAudit({
        actorId: inactive.id,
        data: {
          name: "Nama Test",
          email: `${RUN_ID.toLowerCase()}-inactive-baru@contoh.id`,
          phone: null,
        },
        meta: {},
      }),
      (error) => error.statusCode === 404
    );
  });
});
