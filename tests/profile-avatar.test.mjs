import "dotenv/config";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  MAX_AVATAR_SIZE,
  getOwnAvatarFile,
  getUserAvatarFile,
  getUserAvatarUrl,
  removeOwnAvatar,
  saveOwnAvatar,
} from "@/lib/user-service";

const RUN_ID = `TEST-AVATAR-${Date.now()}`;
const cleanup = {
  userIds: [],
};

function avatarAbsolutePath(storagePath) {
  return path.join(process.cwd(), "storage", storagePath);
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
  for (const userId of cleanup.userIds) {
    const { unlink } = await import("node:fs/promises");
    for (const ext of [".png", ".jpg", ".webp"]) {
      await unlink(
        avatarAbsolutePath(path.join("avatars", `${userId}${ext}`))
      ).catch(() => {});
    }
  }
  await prisma.user.deleteMany({
    where: { id: { in: cleanup.userIds } },
  });
  await prisma.$disconnect();
});

test("foto profil sendiri: simpan, ganti, hapus", async (t) => {
  const role = await prisma.role.findFirst({
    where: { name: "TEKNISI" },
    select: { id: true },
  });
  assert.ok(role, "Role TEKNISI tidak ditemukan untuk pengujian.");

  const user = await prisma.user.create({
    data: {
      name: `${RUN_ID} Teknisi`,
      email: `${RUN_ID.toLowerCase()}@contoh.id`,
      password: "hashed-password-for-test-only",
      isActive: true,
      roleId: role.id,
    },
    select: { id: true },
  });
  cleanup.userIds.push(user.id);

  await t.test("format tidak didukung dan ukuran berlebih ditolak", async () => {
    await assert.rejects(
      saveOwnAvatar({
        actorId: user.id,
        file: { buffer: Buffer.from("gif"), mimeType: "image/gif", name: "a.gif" },
        meta: {},
      }),
      (error) => error.statusCode === 400
    );

    await assert.rejects(
      saveOwnAvatar({
        actorId: user.id,
        file: {
          buffer: Buffer.alloc(MAX_AVATAR_SIZE + 1),
          mimeType: "image/png",
          name: "big.png",
        },
        meta: {},
      }),
      (error) => error.statusCode === 400
    );
  });

  await t.test("unggah PNG menyimpan file, DB, dan URL avatar", async () => {
    const pngBuffer = readFileSync(
      path.join(process.cwd(), "public", "permatadata.png")
    );

    const updated = await saveOwnAvatar({
      actorId: user.id,
      file: { buffer: pngBuffer, mimeType: "image/png", name: "logo.png" },
      meta: {},
    });

    assert.ok(updated.avatarUrl?.startsWith(`/api/users/${user.id}/avatar`));
    assert.equal(existsSync(avatarAbsolutePath(`avatars/${user.id}.png`)), true);

    const stored = await prisma.user.findUnique({
      where: { id: user.id },
      select: { avatarPath: true, avatarMimeType: true },
    });
    assert.equal(stored.avatarPath, path.join("avatars", `${user.id}.png`));
    assert.equal(stored.avatarMimeType, "image/png");

    const served = await getOwnAvatarFile({ userId: user.id });
    assert.equal(served.mimeType, "image/png");
    assert.equal(served.buffer.equals(pngBuffer), true);

    // Endpoint per pengguna melayani foto yang sama untuk daftar pengguna.
    assert.equal(
      getUserAvatarUrl({ id: user.id, avatarPath: stored.avatarPath, updatedAt: new Date() })?.startsWith(`/api/users/${user.id}/avatar?v=`),
      true
    );
    const servedForList = await getUserAvatarFile({ userId: user.id });
    assert.equal(servedForList.buffer.equals(pngBuffer), true);
  });

  await t.test("ganti ke JPG menghapus file lama", async () => {
    const jpgBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

    await saveOwnAvatar({
      actorId: user.id,
      file: { buffer: jpgBuffer, mimeType: "image/jpeg", name: "baru.jpg" },
      meta: {},
    });

    assert.equal(existsSync(avatarAbsolutePath(`avatars/${user.id}.jpg`)), true);
    assert.equal(existsSync(avatarAbsolutePath(`avatars/${user.id}.png`)), false);
  });

  await t.test("hapus foto mengosongkan DB dan file", async () => {
    const updated = await removeOwnAvatar({ actorId: user.id, meta: {} });
    assert.equal(updated.avatarUrl, null);
    assert.equal(existsSync(avatarAbsolutePath(`avatars/${user.id}.jpg`)), false);

    const stored = await prisma.user.findUnique({
      where: { id: user.id },
      select: { avatarPath: true, avatarMimeType: true },
    });
    assert.equal(stored.avatarPath, null);
    assert.equal(stored.avatarMimeType, null);

    await assert.rejects(
      getOwnAvatarFile({ userId: user.id }),
      (error) => error.statusCode === 404
    );
  });
});
