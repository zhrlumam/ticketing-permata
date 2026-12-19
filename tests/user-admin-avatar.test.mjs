import "dotenv/config";
import assert from "node:assert/strict";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  PERMISSIONS,
  ROLES,
} from "@/lib/rbac-constants";
import {
  removeUserAvatarByAdmin,
  saveUserAvatarByAdmin,
} from "@/lib/user-service";

const RUN_ID = `TEST-ADMIN-AVATAR-${Date.now()}`;
const cleanup = { userIds: [] };

function avatarFilesFor(userId) {
  return [".jpg", ".png", ".webp"].map((ext) =>
    path.join(process.cwd(), "storage", "avatars", `${userId}${ext}`)
  );
}

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { userId: { in: cleanup.userIds } },
        { entityId: { in: cleanup.userIds } },
      ],
    },
  });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  for (const userId of cleanup.userIds) {
    for (const filePath of avatarFilesFor(userId)) {
      if (existsSync(filePath)) unlinkSync(filePath);
    }
  }
  await prisma.$disconnect();
});

test("admin dapat mengunggah dan menghapus foto profil pengguna lain", async () => {
  const actorUser = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(actorUser, "Butuh minimal satu user di database untuk pengujian.");
  const superAdminActor = {
    id: actorUser.id,
    roleName: ROLES.SUPER_ADMIN,
    permissions: [PERMISSIONS.USERS_MANAGE],
  };

  const teknisiRole = await prisma.role.findUnique({
    where: { name: ROLES.TEKNISI },
    select: { id: true },
  });
  assert.ok(teknisiRole, "Role TEKNISI harus ada.");

  const target = await prisma.user.create({
    data: {
      name: `${RUN_ID} Target`,
      email: `${RUN_ID.toLowerCase()}@test.local`,
      password: "dummy-hash",
      roleId: teknisiRole.id,
    },
    select: { id: true },
  });
  cleanup.userIds.push(target.id);

  const pngBuffer = readFileSync(path.join(process.cwd(), "public", "permatadata.png"));

  const updated = await saveUserAvatarByAdmin({
    actor: superAdminActor,
    targetUserId: target.id,
    file: { buffer: pngBuffer, mimeType: "image/png", name: "target.png" },
    meta: {},
  });
  assert.ok(updated.avatarUrl?.startsWith(`/api/users/${target.id}/avatar`));
  assert.equal(existsSync(avatarFilesFor(target.id)[1]), true);

  // Tanpa permission users.manage ditolak.
  await assert.rejects(
    saveUserAvatarByAdmin({
      actor: { id: actorUser.id, roleName: ROLES.TEKNISI, permissions: [] },
      targetUserId: target.id,
      file: { buffer: pngBuffer, mimeType: "image/png", name: "target.png" },
      meta: {},
    }),
    (error) => error.statusCode === 403
  );

  const removed = await removeUserAvatarByAdmin({
    actor: superAdminActor,
    targetUserId: target.id,
    meta: {},
  });
  assert.equal(removed.avatarUrl, null);
  assert.equal(existsSync(avatarFilesFor(target.id)[1]), false);
});

test("non SUPER ADMIN tidak dapat mengubah foto profil SUPER ADMIN", async () => {
  const actorUser = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(actorUser, "Butuh minimal satu user di database untuk pengujian.");

  const superAdminRole = await prisma.role.findUnique({
    where: { name: ROLES.SUPER_ADMIN },
    select: { id: true },
  });
  assert.ok(superAdminRole, "Role SUPER ADMIN harus ada.");

  const target = await prisma.user.create({
    data: {
      name: `${RUN_ID} Sasaran Admin`,
      email: `${RUN_ID.toLowerCase()}-sa@test.local`,
      password: "dummy-hash",
      roleId: superAdminRole.id,
    },
    select: { id: true },
  });
  cleanup.userIds.push(target.id);

  const pngBuffer = readFileSync(path.join(process.cwd(), "public", "permatadata.png"));

  await assert.rejects(
    saveUserAvatarByAdmin({
      actor: {
        id: actorUser.id,
        roleName: ROLES.HELPDESK,
        permissions: [PERMISSIONS.USERS_MANAGE],
      },
      targetUserId: target.id,
      file: { buffer: pngBuffer, mimeType: "image/png", name: "target.png" },
      meta: {},
    }),
    (error) => error.statusCode === 403
  );
});
