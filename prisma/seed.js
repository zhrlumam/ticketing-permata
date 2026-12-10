import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import {
  ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
  ROLE_PERMISSIONS_MAP,
} from "../lib/rbac-constants.js";
import { DEFAULT_MATERIAL_UNITS } from "../lib/inventory-constants.js";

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

  // Gudang stock awal standar (Kantor, MGR, Server)
  for (const loc of [
    { code: "KANTOR", name: "Kantor", description: "Gudang stock Kantor" },
    { code: "MGR", name: "MGR", description: "Gudang stock MGR" },
    { code: "SERVER", name: "Server", description: "Gudang stock Server" },
  ]) {
    await prisma.stockLocation.upsert({
      where: { code: loc.code },
      update: { name: loc.name, description: loc.description },
      create: loc,
    });
  }

  // Satuan material standar
  for (const unit of DEFAULT_MATERIAL_UNITS) {
    await prisma.materialUnit.upsert({
      where: { name: unit.name },
      update: {
        description: unit.description,
        isActive: true,
      },
      create: {
        ...unit,
        isActive: true,
      },
    });
  }

  // Paket internet standar
  const packages = [
    { name: "FREE", speedMbps: 8, description: "Paket khusus pegawai kantor" },
    {
      name: "FREELITE",
      speedMbps: 20,
      description: "Paket khusus pegawai kantor",
    },
    {
      name: "FREEMIUM",
      speedMbps: 50,
      description: "Paket khusus pegawai kantor",
    },
    { name: "10 MBPS", speedMbps: 10, description: "Paket internet 10 MBPS" },
    { name: "15 MBPS", speedMbps: 15, description: "Paket internet 15 MBPS" },
    { name: "25 MBPS", speedMbps: 25, description: "Paket internet 25 MBPS" },
    { name: "40 MBPS", speedMbps: 40, description: "Paket internet 40 MBPS" },
    { name: "50 MBPS", speedMbps: 50, description: "Paket internet 50 MBPS" },
    { name: "60 MBPS", speedMbps: 60, description: "Paket internet 60 MBPS" },
    {
      name: "100 MBPS",
      speedMbps: 100,
      description: "Paket internet 100 MBPS",
    },
    {
      name: "150 MBPS",
      speedMbps: 150,
      description: "Paket internet 150 MBPS",
    },
    {
      name: "200 MBPS",
      speedMbps: 200,
      description: "Paket internet 200 MBPS",
    },
  ];

  for (const pkg of packages) {
    await prisma.servicePackage.upsert({
      where: { name: pkg.name },
      update: {
        speedMbps: pkg.speedMbps,
        description: pkg.description,
        isActive: true,
      },
      create: {
        ...pkg,
        isActive: true,
      },
    });
  }

  // Master layanan/kendala per jenis tiket
  const serviceItems = [
    { type: "MAINTENANCE", name: "LOS", category: "TINGGI" },
    { type: "MAINTENANCE", name: "No Internet", category: "TINGGI" },
    { type: "MAINTENANCE", name: "Lemot", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Ganti Modem", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Ganti Adaptor", category: "RENDAH" },
    { type: "MAINTENANCE", name: "Pindah Rumah", category: "TINGGI" },
    { type: "MAINTENANCE", name: "Pindah Jalur", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Ganti Password", category: "RENDAH" },
    { type: "MAINTENANCE", name: "Cek Perangkat", category: "RENDAH" },
    { type: "MAINTENANCE", name: "Tambah Perangkat", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Ganti Perangkat", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Migrasi", category: "TINGGI" },
    { type: "MAINTENANCE", name: "Redaman Tinggi", category: "TINGGI" },
    { type: "MAINTENANCE", name: "Jalur Utama Putus", category: "TINGGI" },
    { type: "MAINTENANCE", name: "Open Isolir", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Perawatan ODP", category: "SEDANG" },
    {
      type: "MAINTENANCE",
      name: "Perawatan Jalur Backbone",
      category: "TINGGI",
    },
    { type: "MAINTENANCE", name: "Jointing Ulang", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Pindah Modem", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Tambah Kabel LAN", category: "RENDAH" },
    { type: "MAINTENANCE", name: "Ganti SFP", category: "SEDANG" },
    { type: "MAINTENANCE", name: "Pergantian ODP", category: "TINGGI" },
    {
      type: "MAINTENANCE",
      name: "Krimping ulang RJ45",
      category: "RENDAH",
    },
    { type: "MAINTENANCE", name: "Tambah Acces Point", category: "SEDANG" },
    { type: "LAPORAN_KHUSUS", name: "Upgrade" },
    { type: "LAPORAN_KHUSUS", name: "Downgrade" },
    { type: "LAPORAN_KHUSUS", name: "Berlangganan Kembali" },
    { type: "LAPORAN_KHUSUS", name: "Berhenti" },
    { type: "LAPORAN_KHUSUS", name: "Update Data" },
    { type: "INSTALASI", name: "Instalasi Baru" },
    { type: "INSTALASI", name: "Migrasi" },
    { type: "INSTALASI", name: "Free" },
  ];

  for (const item of serviceItems) {
    await prisma.serviceItem.upsert({
      where: {
        type_name: { type: item.type, name: item.name },
      },
      update: {
        category: item.category ?? null,
        isActive: true,
      },
      create: {
        ...item,
        category: item.category ?? null,
        isActive: true,
      },
    });
  }

  // Master tipe ODP untuk tiket Terminasi
  const odpTypes = [
    "ODP 8 CORE",
    "ODP 16 CORE",
    "ODP 24 CORE",
    "ODP 48 CORE",
    "ODP KAPSUL",
    "ODP SOLID",
  ];

  for (const name of odpTypes) {
    await prisma.odpType.upsert({
      where: { name },
      update: { isActive: true },
      create: { name, isActive: true },
    });
  }

  console.log(
    "Kategori material (Retail, Serpo), gudang stock (Kantor, MGR, Server), satuan material, 12 paket internet, master layanan tiket, dan tipe ODP siap."
  );
}

main()
  .catch((error) => {
    console.error("Seeding gagal:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
