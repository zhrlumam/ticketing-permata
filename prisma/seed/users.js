import bcrypt from "bcryptjs";
import { z } from "zod";
import { ROLES } from "../../lib/rbac-constants.js";
import { strongPasswordSchema } from "../../lib/validations/user.js";

const BCRYPT_ROUNDS = 12;

/**
 * Akun awal aplikasi. Data sengaja disimpan di kode seed, bukan di .env,
 * agar setup database baru cukup menjalankan `yarn prisma db seed`.
 * Ganti password akun awal setelah login pertama.
 */
export const INITIAL_SEED_PASSWORD = "Permataops!23";

function initialUser(roleName, name, email) {
  return {
    roleName,
    name,
    email,
    password: INITIAL_SEED_PASSWORD,
    phone: null,
  };
}

export const INITIAL_SEED_USERS = [
  initialUser(ROLES.SUPER_ADMIN, "Super Admin", "superadmin@pdn.id"),
  initialUser(
    ROLES.DIREKTUR_KEUANGAN,
    "Shinta Risma I., S.T.",
    "shinta@pdn.id",
  ),
  initialUser(ROLES.DIREKTUR_OPERASIONAL, "Devit Arifin", "devit@pdn.id"),
  initialUser(ROLES.KEPALA_TEKNISI, "M. Rizki Yudistira", "yudistira@pdn.id"),
  initialUser(ROLES.NOC, "M. Miftah F.U., S. Kom", "fatkhul@pdn.id"),
  initialUser(ROLES.HELPDESK, "Rizki Agung Permana", "031@pdn.id"),
  initialUser(ROLES.HELPDESK, "Isagani Rohan", "rohan@pdn.id"),
  initialUser(ROLES.TEKNISI, "Andrian", "andrian@pdn.id"),
  initialUser(ROLES.TEKNISI, "Achmad Fikri Muzaki", "fikri@pdn.id"),
  initialUser(ROLES.TEKNISI, "Andrian Gilang A.", "gilang@pdn.id"),
  initialUser(ROLES.TEKNISI, "Achmad Miftakhul M.", "mifta@pdn.id"),
  initialUser(ROLES.TEKNISI, "Bahrul Halim", "halim@pdn.id"),
  initialUser(ROLES.TEKNISI, "Achmad Ashabul Kafi", "kafi@pdn.id"),
  initialUser(ROLES.TEKNISI, "M. Dicky Kurniawan", "dicky@pdn.id"),
  initialUser(ROLES.TEKNISI, "M. F. Bangun Dewa", "dewa@pdn.id"),
  initialUser(ROLES.TEKNISI, "Pujianto", "pujianto@pdn.id"),
  initialUser(ROLES.TEKNISI, "Suhandoko", "suhandoko@pdn.id"),
];

const phoneSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== "string") return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (val) => val === null || (val.length >= 6 && val.length <= 30),
    "Nomor telepon harus antara 6 hingga 30 karakter.",
  )
  .refine(
    (val) => val === null || /^[0-9+\-\s()]+$/.test(val),
    "Nomor telepon hanya boleh berisi angka, spasi, +, -, atau tanda kurung.",
  );

const seedUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(100, "Nama maksimal 100 karakter."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email wajib diisi.")
    .max(150, "Email maksimal 150 karakter.")
    .pipe(z.email("Format email tidak valid.")),
  password: strongPasswordSchema,
  phone: phoneSchema,
});

function validateInitialUser(user) {
  const parsed = seedUserSchema.safeParse({
    name: user.name,
    email: user.email,
    password: user.password,
    phone: user.phone,
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => issue.message).join(" ");
    throw new Error(`Data ${user.roleName} tidak valid: ${details}`);
  }

  return {
    ...parsed.data,
    roleName: user.roleName,
  };
}

export async function seedUsers(prisma) {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_SEED_USERS !== "true"
  ) {
    throw new Error(
      "Seed pengguna ditolak di environment production. Set ALLOW_SEED_USERS=true hanya jika benar-benar diperlukan.",
    );
  }

  const configuredUsers = INITIAL_SEED_USERS.map(validateInitialUser);

  const emailSet = new Set();
  for (const user of configuredUsers) {
    const key = user.email.toLowerCase();
    if (emailSet.has(key)) {
      throw new Error(
        `Email duplikat pada konfigurasi seed: ${user.email}. Gunakan email berbeda untuk setiap role.`,
      );
    }
    emailSet.add(key);
  }

  const roles = await prisma.role.findMany({
    select: { id: true, name: true },
  });
  const roleMap = new Map(roles.map((role) => [role.name, role]));

  for (const user of configuredUsers) {
    if (!roleMap.has(user.roleName)) {
      throw new Error(
        `Role "${user.roleName}" belum tersedia. Jalankan "yarn prisma db seed" lalu ulangi.`,
      );
    }
  }

  let createdCount = 0;
  let skippedCount = 0;

  for (const user of configuredUsers) {
    const role = roleMap.get(user.roleName);

    const existing = await prisma.user.findFirst({
      where: {
        email: { equals: user.email, mode: "insensitive" },
      },
      select: {
        id: true,
        email: true,
        isActive: true,
        role: { select: { name: true } },
      },
    });

    if (existing) {
      skippedCount += 1;
      const roleNote =
        existing.role.name === user.roleName
          ? ""
          : ` (role saat ini: ${existing.role.name}, berbeda dari ${user.roleName})`;
      console.log(
        `- [${user.roleName}] ${user.email} dilewati: sudah ada${roleNote}.`,
      );
      continue;
    }

    const passwordHash = await bcrypt.hash(user.password, BCRYPT_ROUNDS);

    await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: user.name,
          email: user.email,
          phone: user.phone,
          password: passwordHash,
          isActive: true,
          roleId: role.id,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: { select: { name: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: created.id,
          action: "USER_SEEDED",
          entity: "User",
          entityId: created.id,
          newData: {
            name: created.name,
            email: created.email,
            roleName: created.role.name,
            isActive: true,
            source: "seed-users",
          },
        },
      });
    });

    createdCount += 1;
    console.log(`- [${user.roleName}] ${user.email} dibuat.`);
  }

  const superAdminCount = await prisma.user.count({
    where: { role: { name: ROLES.SUPER_ADMIN } },
  });

  if (superAdminCount === 0) {
    throw new Error(
      "Tidak ada akun SUPER ADMIN di database setelah seed. Periksa konfigurasi seed users.",
    );
  }

  return {
    configured: configuredUsers.length,
    created: createdCount,
    skipped: skippedCount,
    totalSuperAdmin: superAdminCount,
  };
}
