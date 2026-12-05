import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { ROLES } from "../lib/rbac-constants.js";

const prisma = new PrismaClient();

const bootstrapSchema = z.object({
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
    .pipe(z.email("Format email tidak valid.")),
  phone: z
    .string()
    .trim()
    .max(30, "Nomor telepon terlalu panjang.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .regex(/[a-zA-Z]/, "Password harus mengandung minimal satu huruf.")
    .regex(/[0-9]/, "Password harus mengandung minimal satu angka."),
});

function promptHidden(question) {
  if (!input.isTTY) {
    return null;
  }

  return new Promise((resolve, reject) => {
    output.write(question);
    const chars = [];
    const wasRaw = input.isRaw;
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");

    const cleanup = () => {
      input.removeListener("data", onData);
      input.setRawMode(Boolean(wasRaw));
      input.pause();
    };

    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\u0003") {
          cleanup();
          output.write("\n");
          reject(new Error("Dibatalkan oleh pengguna."));
          return;
        }
        if (ch === "\r" || ch === "\n") {
          cleanup();
          output.write("\n");
          resolve(chars.join(""));
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          if (chars.length > 0) {
            chars.pop();
            output.write("\b \b");
          }
          continue;
        }
        if (ch < " ") {
          continue;
        }
        chars.push(ch);
        output.write("*");
      }
    };

    input.on("data", onData);
  });
}

async function readInputs() {
  if (input.isTTY) {
    const rl = readline.createInterface({ input, output });
    try {
      const name = await rl.question("Nama lengkap SUPER ADMIN: ");
      const email = await rl.question("Email SUPER ADMIN: ");
      const phone = await rl.question("Nomor telepon (opsional, Enter untuk lewati): ");
      rl.close();

      const password = await promptHidden("Password (min. 8 karakter, huruf & angka): ");
      const confirmPassword = await promptHidden("Konfirmasi password: ");

      const rlConfirm = readline.createInterface({ input, output });
      const confirmAction = await rlConfirm.question(
        "Buat akun SUPER ADMIN pertama sekarang? (ketik 'ya' untuk lanjut): "
      );
      rlConfirm.close();

      return { name, email, phone, password, confirmPassword, confirmAction };
    } catch (error) {
      rl.close();
      throw error;
    }
  }

  const rl = readline.createInterface({ input });
  const lines = [];
  for await (const line of rl) {
    lines.push(line);
  }
  const [
    name = "",
    email = "",
    phone = "",
    password = "",
    confirmPassword = "",
    confirmAction = "",
  ] = lines;

  return { name, email, phone, password, confirmPassword, confirmAction };
}

async function main() {
  console.log("=== Bootstrap Akun SUPER ADMIN Pertama — Ticketing Permata ===");

  const superAdminRole = await prisma.role.findUnique({
    where: { name: ROLES.SUPER_ADMIN },
    select: { id: true, name: true },
  });

  if (!superAdminRole) {
    console.error(
      "Gagal: Role SUPER ADMIN tidak ditemukan. Jalankan `npx prisma db seed` terlebih dahulu."
    );
    process.exitCode = 1;
    return;
  }

  const existingSuperAdmins = await prisma.user.count({
    where: { roleId: superAdminRole.id },
  });

  if (existingSuperAdmins > 0) {
    console.error(
      "Ditolak: Akun SUPER ADMIN pertama sudah pernah dibuat. Bootstrap tidak dapat digunakan kembali."
    );
    process.exitCode = 1;
    return;
  }

  const raw = await readInputs();

  if (raw.confirmAction.trim().toLowerCase() !== "ya") {
    console.log("Pembuatan akun SUPER ADMIN dibatalkan.");
    process.exitCode = 1;
    return;
  }

  if (raw.password !== raw.confirmPassword) {
    console.error("Gagal: Konfirmasi password tidak cocok.");
    process.exitCode = 1;
    return;
  }

  const parsed = bootstrapSchema.safeParse({
    name: raw.name,
    email: raw.email,
    phone: raw.phone,
    password: raw.password,
  });

  if (!parsed.success) {
    console.error("Validasi gagal:");
    for (const issue of parsed.error.issues) {
      console.error(`- ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  const createdUser = await prisma.$transaction(async (tx) => {
    const superAdminCount = await tx.user.count({
      where: { roleId: superAdminRole.id },
    });
    if (superAdminCount > 0) {
      throw new Error(
        "Akun SUPER ADMIN pertama sudah ada. Bootstrap tidak dapat digunakan kembali."
      );
    }

    const existingEmail = await tx.user.findFirst({
      where: {
        email: {
          equals: parsed.data.email,
          mode: "insensitive",
        },
      },
      select: { id: true },
    });
    if (existingEmail) {
      throw new Error("Email tersebut sudah terdaftar pada pengguna lain.");
    }

    const user = await tx.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        password: passwordHash,
        isActive: true,
        roleId: superAdminRole.id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        role: {
          select: {
            name: true,
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "BOOTSTRAP_SUPER_ADMIN",
        entity: "User",
        entityId: user.id,
        newData: {
          name: user.name,
          email: user.email,
          role: user.role.name,
          isActive: user.isActive,
        },
      },
    });

    return user;
  });

  console.log("Akun SUPER ADMIN pertama berhasil dibuat:");
  console.log(`- Nama : ${createdUser.name}`);
  console.log(`- Email: ${createdUser.email}`);
  console.log(`- Role : ${createdUser.role.name}`);
  console.log("Silakan login melalui halaman /login.");
}

main()
  .catch((error) => {
    console.error("Bootstrap gagal:", error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
