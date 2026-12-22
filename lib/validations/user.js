import { z } from "zod";

export const strongPasswordSchema = z
  .string({ error: "Password wajib diisi." })
  .min(8, "Password minimal 8 karakter.")
  .max(128, "Password maksimal 128 karakter.")
  .regex(/[a-zA-Z]/, "Password harus mengandung minimal satu huruf.")
  .regex(/[0-9]/, "Password harus mengandung minimal satu angka.");

const nameSchema = z
  .string({ error: "Nama wajib diisi." })
  .trim()
  .min(2, "Nama minimal 2 karakter.")
  .max(100, "Nama maksimal 100 karakter.");

const emailSchema = z
  .string({ error: "Email wajib diisi." })
  .trim()
  .toLowerCase()
  .min(1, "Email wajib diisi.")
  .max(150, "Email maksimal 150 karakter.")
  .pipe(z.email("Format email tidak valid."));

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

const roleIdSchema = z
  .string({ error: "Role wajib dipilih." })
  .trim()
  .pipe(z.uuid("Format ID role tidak valid."));

export const uuidParamSchema = z
  .string({ error: "ID tidak valid." })
  .trim()
  .pipe(z.uuid("Format ID tidak valid."));

export const createUserSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    phone: phoneSchema,
    roleId: roleIdSchema,
    additionalRoleIds: z
      .array(roleIdSchema)
      .max(1, "Hanya satu role tambahan yang didukung.")
      .optional(),
    password: strongPasswordSchema,
    confirmPassword: z
      .string({ error: "Konfirmasi password wajib diisi." })
      .min(1, "Konfirmasi password wajib diisi."),
    isActive: z.boolean().optional().default(true),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi password tidak cocok.",
  });

export const updateUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  roleId: roleIdSchema,
  additionalRoleIds: z
    .array(roleIdSchema)
    .max(1, "Hanya satu role tambahan yang didukung.")
    .optional(),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean({ error: "Status aktif harus berupa boolean." }),
});

// Profil sendiri oleh pengguna aktif dari role mana pun (tanpa role/status).
// Email sengaja tidak termasuk: perubahan email hanya melalui SUPER ADMIN.
export const updateOwnProfileSchema = z
  .object({
    name: nameSchema,
    phone: phoneSchema,
  })
  .strict();

export const resetUserPasswordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z
      .string({ error: "Konfirmasi password wajib diisi." })
      .min(1, "Konfirmasi password wajib diisi."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi password tidak cocok.",
  });

export const changeOwnPasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: "Password saat ini wajib diisi." })
      .min(1, "Password saat ini wajib diisi."),
    newPassword: strongPasswordSchema,
    confirmPassword: z
      .string({ error: "Konfirmasi password wajib diisi." })
      .min(1, "Konfirmasi password wajib diisi."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi password tidak cocok.",
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ["newPassword"],
    message: "Password baru harus berbeda dari password saat ini.",
  });

export const userListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((v) => (typeof v === "string" ? v.trim().slice(0, 100) : "")),
  roleId: z
    .string()
    .optional()
    .transform((v) => {
      if (!v || v === "all") return "all";
      return v.trim();
    })
    .refine(
      (v) => v === "all" || z.uuid().safeParse(v).success,
      "Filter role tidak valid."
    ),
  status: z
    .enum(["all", "active", "inactive"])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
