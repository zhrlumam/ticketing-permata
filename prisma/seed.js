import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { seedRbac } from "./seed/rbac.js";
import { seedUsers } from "./seed/users.js";
import { seedServicePackages } from "./seed/service-packages.js";
import { seedServiceItems } from "./seed/service-items.js";
import { seedOdpTypes } from "./seed/odp-types.js";
import { seedMaterialUnits } from "./seed/material-units.js";
import { seedMaterialCategories } from "./seed/material-categories.js";
import { seedStockLocations } from "./seed/stock-locations.js";

const prisma = new PrismaClient();

async function main() {
  console.log("=== Seeding Data Inti PermataOps ===");

  const rbac = await seedRbac(prisma);
  console.log(
    `[rbac] ${rbac.roles} role, ${rbac.permissions} permission fitur, dan ${rbac.menuPermissions} permission menu siap.`
  );

  let users = null;
  const usersAllowedInProduction =
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_SEED_USERS === "true";

  if (usersAllowedInProduction) {
    console.log("[users] Memproses akun pengguna awal dari daftar seed...");
    users = await seedUsers(prisma);
    console.log(
      `[users] ${users.created} dibuat, ${users.skipped} dilewati.`
    );
  } else {
    console.log(
      "[users] Dilewati di production. Set ALLOW_SEED_USERS=true jika ingin seed pengguna."
    );
  }

  const packages = await seedServicePackages(prisma);
  console.log(`[packages] ${packages.count} paket internet siap.`);

  const serviceItems = await seedServiceItems(prisma);
  console.log(`[service-items] ${serviceItems.count} layanan tiket siap.`);

  const odpTypes = await seedOdpTypes(prisma);
  console.log(`[odp-types] ${odpTypes.count} tipe ODP siap.`);

  const materialUnits = await seedMaterialUnits(prisma);
  console.log(`[material-units] ${materialUnits.count} satuan material siap.`);

  const materialCategories = await seedMaterialCategories(prisma);
  console.log(
    `[material-categories] ${materialCategories.count} kategori material siap.`
  );

  const stockLocations = await seedStockLocations(prisma);
  console.log(
    `[stock-locations] ${stockLocations.count} gudang stock siap.`
  );

  console.log("\n=== Seed Data Inti Selesai ===");
  console.log("Data yang di-seed:");
  console.log(`- Role: ${rbac.roles}`);
  console.log(`- Permission fitur: ${rbac.permissions}`);
  console.log(`- Permission menu: ${rbac.menuPermissions}`);
  console.log(
    `- User: ${users ? `${users.created} dibuat, ${users.skipped} dilewati` : "dilewati"}`
  );
  console.log(`- Paket internet: ${packages.count}`);
  console.log(`- Layanan tiket: ${serviceItems.count}`);
  console.log(`- Tipe ODP: ${odpTypes.count}`);
  console.log(`- Satuan material: ${materialUnits.count}`);
  console.log(`- Kategori material: ${materialCategories.count}`);
  console.log(`- Gudang stock: ${stockLocations.count}`);
  console.log("\nTidak di-seed:");
  console.log("- Data material dan saldo stok");
  console.log("- Customer, Reseller, Area (gunakan UI atau import Excel)");
  console.log("- Tiket, peta jaringan, dan data operasional");
}

main()
  .catch((error) => {
    console.error("Seeding gagal:", error.message || error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
