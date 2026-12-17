import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { seedUsers } from "../prisma/seed/users.js";

const prisma = new PrismaClient();

async function main() {
  console.log("=== Seed Data Pengguna — PermataOps ===");
  const result = await seedUsers(prisma);
  console.log(
    `Selesai: ${result.created} dibuat, ${result.skipped} dilewati. Total SUPER ADMIN: ${result.totalSuperAdmin}.`
  );
  console.log("Password tidak pernah ditampilkan oleh script ini.");
}

main()
  .catch((error) => {
    console.error("Seed pengguna gagal:", error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
