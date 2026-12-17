import bcrypt from "bcryptjs";
import { z } from "zod";
import { ROLES } from "../../lib/rbac-constants.js";
import { strongPasswordSchema } from "../../lib/validations/user.js";

const BCRYPT_ROUNDS = 12;

const SEED_USER_DEFINITIONS = [
  { roleName: ROLES.SUPER_ADMIN, prefix: "SEED_SUPERADMIN", required: true },
  {
    roleName: ROLES.DIREKTUR_KEUANGAN,
    prefix: "SEED_DIREKTUR_KEUANGAN",
    required: false,
  },
  {
    roleName: ROLES.DIREKTUR_OPERASIONAL,
    prefix: "SEED_DIREKTUR_OPERASIONAL",
    required: false,
  },
  { roleName: ROLES.HELPDESK, prefix: "SEED_HELPDESK", required: false },
  { roleName: ROLES.NOC, prefix: "SEED_NOC", required: false },
  { roleName: ROLES.TEKNISI, prefix: "SEED_TEKNISI", required: false },
  {
    roleName: ROLES.KEPALA_TEKNISI,
    prefix: "SEED_KEPALA_TEKNISI",
    required: false,
  },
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
    "Nomor telepon harus antara 6 hingga 30 karakter."
  )
  .refine(
    (val) => val === null || /^[0-9+\-\s()]+$/.test(val),
    "Nomor telepon hanya boleh berisi angka, spasi, +, -, atau tanda kurung."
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

function readSeedUser(definition) {
  const name = process.env[`${definition.prefix}_NAME`];
  const email = process.env[`${definition.prefix}_EMAIL`];
  const password = process.env[`${definition.prefix}_PASSWORD`];
  const phone = process.env[`${definition.prefix}_PHONE`];

  const isProvided = [name, email, password].some(
    (value) => typeof value === "string" && value.trim().length > 0
  );

  if (!isProvided) {
    if (definition.required) {
      throw new Error(
        `Kredensial SUPER ADMIN wajib diisi melalui ${definition.prefix}_NAME, ${definition.prefix}_EMAIL, dan ${definition.prefix}_PASSWORD.`
      );
    }
    return null;
  }

  const missing = [];
  if (!name || !name.trim()) missing.push(`${definition.prefix}_NAME`);
  if (!email || !email.trim()) missing.push(`${definition.prefix}_EMAIL`);
  if (!password || !password.trim())
    missing.push(`${definition.prefix}_PASSWORD`);

  if (missing.length > 0) {
    throw new Error(
      `Konfigurasi role ${definition.roleName} tidak lengkap. Isi: ${missing.join(", ")}.`
    );
  }

  return {
    name,
    email,
    password,
    phone,
    roleName: definition.roleName,
  };
}

function validateSeedUser(user) {
  const parsed = seedUserSchema.safeParse({
    name: user.name,
    email: user.email,
    password: user.password,
    phone: user.phone,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => issue.message)
      .join(" ");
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
      "Seed pengguna ditolak di environment production. Set ALLOW_SEED_USERS=true hanya jika benar-benar diperlukan."
    );
  }

  const configuredUsers = SEED_USER_DEFINITIONS.map(readSeedUser).filter(
    Boolean
  );

  const emailSet = new Set();
  for (const user of configuredUsers) {
    const key = String(user.email).trim().toLowerCase();
    if (emailSet.has(key)) {
      throw new Error(
        `Email duplikat pada konfigurasi seed: ${user.email}. Gunakan email berbeda untuk setiap role.`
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
        `Role "${user.roleName}" belum tersedia. Jalankan "npx prisma db seed" lalu ulangi.`
      );
    }
  }

  let createdCount = 0;
  let skippedCount = 0;

  for (const user of configuredUsers) {
    const role = roleMap.get(user.roleName);
    const normalizedEmail = String(user.email).trim().toLowerCase();

    const existing = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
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
        `- [${user.roleName}] ${user.email} dilewati: sudah ada${roleNote}.`
      );
      continue;
    }

    // Validasi kredensial hanya untuk akun baru agar konfigurasi akun lama
    // yang sudah ada tidak menggagalkan seed.
    const validatedUser = validateSeedUser(user);
    const passwordHash = await bcrypt.hash(
      validatedUser.password,
      BCRYPT_ROUNDS
    );

    await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: validatedUser.name,
          email: validatedUser.email,
          phone: validatedUser.phone,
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
      "Tidak ada akun SUPER ADMIN di database setelah seed. Periksa konfigurasi SEED_SUPERADMIN_*."
    );
  }

  return {
    configured: configuredUsers.length,
    created: createdCount,
    skipped: skippedCount,
    totalSuperAdmin: superAdminCount,
  };
}
