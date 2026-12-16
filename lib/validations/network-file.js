import { z } from "zod";

export const updateNetworkFileSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(2, "Nama tampil minimal 2 karakter.")
      .max(150, "Nama tampil maksimal 150 karakter.")
      .optional(),
    isActive: z.boolean({ error: "Status aktif harus berupa benar/salah." }).optional(),
  })
  .refine((v) => v.label !== undefined || v.isActive !== undefined, {
    message: "Tidak ada perubahan yang dikirim.",
  });
