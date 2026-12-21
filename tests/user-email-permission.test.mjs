import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { updateUserWithAudit } from "@/lib/user-service";
import { ROLES } from "@/lib/rbac-constants";

const RUN_ID = `TEST-EMAIL-${Date.now()}`;
const userIds = [];

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { userId: { in: userIds } },
        { entityId: { in: userIds } },
      ],
    },
  });
  await prisma.user.deleteMany({
    where: { id: { in: userIds } },
  });
  await prisma.$disconnect();
});

async function createTempUser({ email, roleName }) {
  const role = await prisma.role.findFirst({
    where: { name: roleName },
    select: { id: true, name: true },
  });
  assert.ok(role, `Role ${roleName} harus tersedia untuk pengujian.`);

  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID} ${roleName}`,
      email,
      password: "hashed-password-for-test-only",
      phone: null,
      isActive: true,
      roleId: role.id,
    },
    select: { id: true, name: true, email: true, roleId: true },
  });
  userIds.push(user.id);
  return { ...user, roleName: role.name };
}

function actorFromUser(user, permissions = []) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roleName: user.roleName,
    permissions,
  };
}

test("email pengguna hanya dapat diubah oleh SUPER ADMIN", async (t) => {
  await t.test("pengelola non-SUPER ADMIN ditolak saat mengubah email", async () => {
    const target = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-target@contoh.id`,
      roleName: ROLES.TEKNISI,
    });
    const nonSuperActorUser = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-actor@contoh.id`,
      roleName: ROLES.HELPDESK,
    });
    const actor = actorFromUser(nonSuperActorUser);

    await assert.rejects(
      updateUserWithAudit({
        actor,
        userId: target.id,
        data: {
          name: target.name,
          email: `${RUN_ID.toLowerCase()}-changed@contoh.id`,
          phone: null,
          roleId: target.roleId,
        },
        meta: {},
      }),
      (error) => error.statusCode === 403
    );

    const stored = await prisma.user.findUnique({
      where: { id: target.id },
      select: { email: true },
    });
    assert.equal(stored.email, target.email);
  });

  await t.test("pengelola non-SUPER ADMIN tetap dapat mengubah data selain email", async () => {
    const target = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-target2@contoh.id`,
      roleName: ROLES.TEKNISI,
    });
    const nonSuperActorUser = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-actor2@contoh.id`,
      roleName: ROLES.HELPDESK,
    });

    const updated = await updateUserWithAudit({
      actor: actorFromUser(nonSuperActorUser),
      userId: target.id,
      data: {
        name: `${target.name} Diperbarui`,
        email: target.email,
        phone: "081234567890",
        roleId: target.roleId,
      },
      meta: {},
    });

    assert.equal(updated.name, `${target.name} Diperbarui`);
    assert.equal(updated.email, target.email);
    assert.equal(updated.phone, "081234567890");
  });

  await t.test("SUPER ADMIN dapat mengubah email pengguna", async () => {
    const target = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-target3@contoh.id`,
      roleName: ROLES.TEKNISI,
    });
    const superAdminActorUser = await createTempUser({
      email: `${RUN_ID.toLowerCase()}-superadmin@contoh.id`,
      roleName: ROLES.SUPER_ADMIN,
    });
    const newEmail = `${RUN_ID.toLowerCase()}-changed-by-superadmin@contoh.id`;

    const updated = await updateUserWithAudit({
      actor: actorFromUser(superAdminActorUser),
      userId: target.id,
      data: {
        name: target.name,
        email: newEmail,
        phone: null,
        roleId: target.roleId,
      },
      meta: {},
    });

    assert.equal(updated.email, newEmail);
    const stored = await prisma.user.findUnique({
      where: { id: target.id },
      select: { email: true },
    });
    assert.equal(stored.email, newEmail);
  });
});
