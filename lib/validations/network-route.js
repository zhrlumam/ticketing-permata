import { z } from "zod";

const coordinateSchema = z.tuple([
  z.number({ error: "Latitude harus berupa angka." }).min(-90).max(90),
  z.number({ error: "Longitude harus berupa angka." }).min(-180).max(180),
]);

export const createNetworkRouteSchema = z.object({
  name: z
    .string({ error: "Nama jalur wajib diisi." })
    .trim()
    .min(2, "Nama jalur minimal 2 karakter.")
    .max(120, "Nama jalur maksimal 120 karakter."),
  description: z
    .string()
    .trim()
    .max(500, "Keterangan maksimal 500 karakter.")
    .optional()
    .transform((v) => (v ? v : null)),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Warna jalur tidak valid.")
    .default("#2563eb"),
  points: z
    .array(coordinateSchema)
    .min(2, "Jalur minimal dibuat dari 2 titik.")
    .max(5000, "Titik jalur terlalu banyak (maksimal 5000)."),
});
