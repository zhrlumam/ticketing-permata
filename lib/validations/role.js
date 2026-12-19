import { z } from "zod";

export const updateRolePermissionsSchema = z.object({
  permissionKeys: z
    .array(
      z
        .string({ error: "Permission harus berupa teks." })
        .trim()
        .min(1, "Key permission tidak boleh kosong.")
    )
    .transform((keys) => Array.from(new Set(keys))),
});

export const updateRoleMenusSchema = z.object({
  menuKeys: z
    .array(
      z
        .string({ error: "Menu harus berupa teks." })
        .trim()
        .min(1, "Key menu tidak boleh kosong.")
    )
    .transform((keys) => Array.from(new Set(keys))),
});
