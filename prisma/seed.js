import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import {
  ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
  ROLE_PERMISSIONS_MAP,
} from "../lib/rbac-constants.js";

const prisma = new PrismaClient();

async function main() {
  console.log("Memulai seeding Role dan Permission...");

  const roleRecords = new Map();
  for (const roleDef of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { name: roleDef.name },
      update: { description: roleDef.description },
      create: {
        name: roleDef.name,
        description: roleDef.description,
      },
    });
    roleRecords.set(role.name, role);
  }

  const permissionRecords = new Map();
  for (const permDef of PERMISSION_DEFINITIONS) {
    const permission = await prisma.permission.upsert({
      where: { key: permDef.key },
      update: { description: permDef.description },
      create: {
        key: permDef.key,
        description: permDef.description,
      },
    });
    permissionRecords.set(permission.key, permission);
  }

  for (const [roleName, permissionKeys] of Object.entries(ROLE_PERMISSIONS_MAP)) {
    const role = roleRecords.get(roleName);
    if (!role) continue;

    const desiredPermissionIds = permissionKeys
      .map((key) => permissionRecords.get(key)?.id)
      .filter(Boolean);

    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionId: { notIn: desiredPermissionIds },
        },
      });

      if (desiredPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: desiredPermissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }
    });
  }

  console.log(
    `Seeding selesai: ${roleRecords.size} role dan ${permissionRecords.size} permission tersedia.`
  );

  // Kategori material standar (Retail & Serpo)
  for (const cat of [
    { name: "Retail", description: "Kategori material retail" },
    { name: "Serpo", description: "Kategori material serpo" },
  ]) {
    await prisma.inventoryCategory.upsert({
      where: { name: cat.name },
      update: { description: cat.description },
      create: cat,
    });
  }

  // Lokasi stok awal standar (Kantor, MGR, Server)
  for (const loc of [
    { code: "KANTOR", name: "Kantor", description: "Lokasi stok Kantor" },
    { code: "MGR", name: "MGR", description: "Lokasi stok MGR" },
    { code: "SERVER", name: "Server", description: "Lokasi stok Server" },
  ]) {
    await prisma.stockLocation.upsert({
      where: { code: loc.code },
      update: { name: loc.name, description: loc.description },
      create: loc,
    });
  }

  console.log("Kategori material (Retail, Serpo) dan lokasi stok (Kantor, MGR, Server) siap.");
}

main()
  .catch((error) => {
    console.error("Seeding gagal:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
