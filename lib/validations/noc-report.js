import { z } from "zod";

export const NOC_ACTIVITY_STATUSES = ["BERLANGSUNG", "SELESAI"];

export const NOC_ACTIVITY_STATUS_LABELS = {
  BERLANGSUNG: "Berlangsung",
  SELESAI: "Selesai",
};

const dateInputSchema = z
  .string({ error: "Tanggal wajib diisi." })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Tanggal tidak valid.");

function optionalText(max, message) {
  return z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => (value ? value : null));
}

function normalizeStringList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function isValidIp(value) {
  const parts = value.split("/");
  if (parts.length > 2) return false;

  const [address, prefix] = parts;
  const isV4 = z.ipv4().safeParse(address).success;
  const isV6 = !isV4 && z.ipv6().safeParse(address).success;
  if (!isV4 && !isV6) return false;
  if (prefix === undefined) return true;

  if (!/^\d{1,3}$/.test(prefix)) return false;
  const prefixLength = Number(prefix);
  return isV4 ? prefixLength <= 32 : prefixLength <= 128;
}

const ipAddressListSchema = z.preprocess(
  normalizeStringList,
  z
    .array(z.string().max(64, "IP Address maksimal 64 karakter."))
    .max(50, "IP Address maksimal 50 entri.")
    .superRefine((items, ctx) => {
      items.forEach((item, index) => {
        if (!isValidIp(item)) {
          ctx.addIssue({
            code: "custom",
            path: [index],
            message: `Format IP Address tidak valid: "${item}". Gunakan IPv4 (contoh 10.20.0.5), IPv6 (contoh 2001:db8::1), atau CIDR (contoh 10.20.0.5/24).`,
          });
        }
      });
    })
);

const deviceListSchema = z.preprocess(
  normalizeStringList,
  z
    .array(z.string().max(100, "Perangkat maksimal 100 karakter."))
    .max(30, "Perangkat maksimal 30 entri.")
);

export const createNocActivitySchema = z.object({
  activityDate: dateInputSchema,
  title: z
    .string({ error: "Nama kegiatan wajib diisi." })
    .trim()
    .min(2, "Nama kegiatan minimal 2 karakter.")
    .max(200, "Nama kegiatan maksimal 200 karakter."),
  location: optionalText(200, "Lokasi maksimal 200 karakter."),
  description: optionalText(2000, "Keterangan kegiatan maksimal 2000 karakter."),
  status: z
    .enum(NOC_ACTIVITY_STATUSES, {
      error: "Status kegiatan tidak valid.",
    })
    .default("BERLANGSUNG"),
});

export const updateNocActivitySchema = createNocActivitySchema;

export const updateNocActivityStatusSchema = z.object({
  status: z.enum(NOC_ACTIVITY_STATUSES, {
    error: "Status kegiatan tidak valid.",
  }),
});

export const createNocReportSchema = z.object({
  activityId: z.uuid("Kegiatan wajib dipilih."),
  workDescription: z
    .string({ error: "Uraian pekerjaan wajib diisi." })
    .trim()
    .min(2, "Uraian pekerjaan minimal 2 karakter.")
    .max(2000, "Uraian pekerjaan maksimal 2000 karakter."),
  ipAddresses: ipAddressListSchema.optional().default([]),
  devices: deviceListSchema.optional().default([]),
  revisionNote: optionalText(1000, "Catatan maksimal 1000 karakter."),
});

export const updateNocReportSchema = createNocReportSchema;
