import { z } from "zod";

export const NETWORK_POINT_TYPES = ["ODP", "ODC", "FAT", "TITIK"];

const coordinateSchema = z.tuple([
  z.number({ error: "Latitude harus berupa angka." }).min(-90).max(90),
  z.number({ error: "Longitude harus berupa angka." }).min(-180).max(180),
]);

export const createNetworkPointSchema = z.object({
  name: z
    .string({ error: "Nama titik wajib diisi." })
    .trim()
    .min(2, "Nama titik minimal 2 karakter.")
    .max(120, "Nama titik maksimal 120 karakter."),
  type: z
    .enum(NETWORK_POINT_TYPES, { error: "Tipe titik tidak valid." })
    .default("ODP"),
  description: z
    .string()
    .trim()
    .max(500, "Keterangan maksimal 500 karakter.")
    .optional()
    .transform((v) => (v ? v : null)),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Warna titik tidak valid.")
    .default("#2563eb"),
  coordinates: coordinateSchema,
});
