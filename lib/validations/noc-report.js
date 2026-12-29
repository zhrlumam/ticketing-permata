import { z } from "zod";
import {
  getNocDevicesQualityError,
  getNocTextQualityError,
} from "@/lib/noc-content-validation";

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

function isIpAddressOnly(value) {
  const address = String(value || "").trim();
  if (!address) return false;
  return z.ipv4().safeParse(address).success || z.ipv6().safeParse(address).success;
}

function isValidIp(value) {
  const parts = String(value || "").trim().split("/");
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

export const NOC_NETWORK_ENTRY_TYPES = [
  "IP Address",
  "VLAN",
  "Subnet",
  "Gateway",
  "Lainnya",
];

export const NOC_NETWORK_ENTRY_TYPE_SUGGESTIONS = NOC_NETWORK_ENTRY_TYPES;

export function isNocIpEntryType(type) {
  const normalized = String(type || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  return (
    normalized === "ip" ||
    normalized === "ipaddress" ||
    normalized.startsWith("ipv")
  );
}

export function normalizeNocNetworkEntryType(type) {
  const raw = String(type || "").trim();
  const normalized = raw.toLowerCase().replace(/[\s_-]+/g, "");
  if (normalized === "ip" || normalized === "ipaddress" || normalized.startsWith("ipv")) {
    return "IP Address";
  }
  if (normalized === "vlan") return "VLAN";
  if (normalized === "subnet") return "Subnet";
  if (normalized === "gateway") return "Gateway";
  return raw || "IP Address";
}

function isValidSubnet(value) {
  const raw = String(value || "").trim();
  if (!raw) return true;
  // Izinkan prefix CIDR ("24" atau "/24"), netmask IPv4 contiguous, atau prefix IPv6 ("/64").
  if (/^\/?\d{1,3}$/.test(raw)) {
    const prefixLength = Number(raw.replace("/", ""));
    return prefixLength >= 0 && prefixLength <= 128;
  }
  if (!z.ipv4().safeParse(raw).success) return false;
  const binary = raw
    .split(".")
    .map((part) => Number(part).toString(2).padStart(8, "0"))
    .join("");
  return /^1*0*$/.test(binary);
}

const networkEntrySchema = z.object({
  type: z
    .string({ error: "Jenis entri wajib diisi." })
    .trim()
    .min(1, "Jenis entri wajib diisi.")
    .max(50, "Jenis entri maksimal 50 karakter."),
  value: z
    .string({ error: "Nilai IP Address / VLAN wajib diisi." })
    .trim()
    .min(1, "Nilai IP Address / VLAN wajib diisi.")
    .max(200, "Nilai IP Address / VLAN maksimal 200 karakter."),
  subnet: optionalText(64, "Subnet maksimal 64 karakter."),
  gateway: optionalText(64, "Gateway maksimal 64 karakter."),
  note: optionalText(300, "Keterangan entri maksimal 300 karakter."),
});

function normalizeNetworkEntries(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const rawType = typeof item.type === "string" ? item.type.trim() : "";
    const type = rawType || "IP Address";
    const entryValue =
      typeof item.value === "string" ? item.value.trim() : "";
    if (!entryValue) continue;
    const key = `${type}:${entryValue.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      type,
      value: entryValue,
      subnet: typeof item.subnet === "string" ? item.subnet.trim() : "",
      gateway: typeof item.gateway === "string" ? item.gateway.trim() : "",
      note: typeof item.note === "string" ? item.note.trim() : "",
    });
  }
  return result;
}

const networkEntriesSchema = z.preprocess(
  normalizeNetworkEntries,
  z
    .array(networkEntrySchema)
    .max(50, "IP Address / VLAN maksimal 50 entri.")
    .superRefine((items, ctx) => {
      items.forEach((item, index) => {
        const normalizedType = normalizeNocNetworkEntryType(item.type);
        if (normalizedType === "IP Address" && !isValidIp(item.value)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "value"],
            message: `Format IP Address tidak valid: "${item.value}". Gunakan IPv4 (contoh 10.20.0.5), IPv6 (contoh 2001:db8::1), atau CIDR (contoh 10.20.0.5/24).`,
          });
        }
        if (normalizedType === "Subnet" && !isValidSubnet(item.value)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "value"],
            message: `Format Subnet tidak valid: "${item.value}". Gunakan prefix CIDR (contoh /24 atau 24) atau netmask IPv4 (contoh 255.255.255.0).`,
          });
        }
        if (normalizedType === "Gateway" && !isIpAddressOnly(item.value)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "value"],
            message: `Format Gateway tidak valid: "${item.value}". Gunakan IPv4 (contoh 10.20.0.1) atau IPv6 (contoh 2001:db8::1) tanpa prefix CIDR.`,
          });
        }
        if (item.subnet && !isValidSubnet(item.subnet)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "subnet"],
            message: `Format Subnet tidak valid: "${item.subnet}". Gunakan prefix CIDR (contoh /24 atau 24) atau netmask IPv4 (contoh 255.255.255.0).`,
          });
        }
        if (item.gateway && !isIpAddressOnly(item.gateway)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "gateway"],
            message: `Format Gateway tidak valid: "${item.gateway}". Gunakan IPv4 (contoh 10.20.0.1) atau IPv6 (contoh 2001:db8::1).`,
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

export const createNocActivitySchema = z
  .object({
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
  })
  .superRefine((data, ctx) => {
    const titleError = getNocTextQualityError(data.title, {
      label: "Nama kegiatan",
      minLength: 5,
      guidance:
        "Contoh: Instalasi dan Konfigurasi Jaringan atau Maintenance ODP.",
    });
    if (titleError) {
      ctx.addIssue({ code: "custom", path: ["title"], message: titleError });
    }

    if (data.location) {
      const locationError = getNocTextQualityError(data.location, {
        label: "Lokasi kegiatan",
        minLength: 2,
        required: false,
      });
      if (locationError) {
        ctx.addIssue({
          code: "custom",
          path: ["location"],
          message: locationError,
        });
      }
    }

    if (data.description) {
      const descriptionError = getNocTextQualityError(data.description, {
        label: "Keterangan kegiatan",
        minLength: 5,
        required: false,
      });
      if (descriptionError) {
        ctx.addIssue({
          code: "custom",
          path: ["description"],
          message: descriptionError,
        });
      }
    }
  });

export const updateNocActivitySchema = createNocActivitySchema;

export const updateNocActivityStatusSchema = z.object({
  status: z.enum(NOC_ACTIVITY_STATUSES, {
    error: "Status kegiatan tidak valid.",
  }),
});

export const createNocReportSchema = z
  .object({
    activityId: z.uuid("Kegiatan wajib dipilih."),
    workDescription: z
      .string({ error: "Uraian pekerjaan wajib diisi." })
      .trim()
      .min(2, "Uraian pekerjaan minimal 2 karakter.")
      .max(2000, "Uraian pekerjaan maksimal 2000 karakter."),
    ipAddresses: ipAddressListSchema.optional().default([]),
    networkEntries: networkEntriesSchema.optional().default([]),
    devices: deviceListSchema.optional().default([]),
    revisionNote: optionalText(1000, "Catatan maksimal 1000 karakter."),
  })
  .superRefine((data, ctx) => {
    const workError = getNocTextQualityError(data.workDescription, {
      label: "Uraian pekerjaan",
      minLength: 10,
      guidance:
        "Jelaskan apa yang dikerjakan, misalnya: Konfigurasi VLAN 513 atau Perbaikan koneksi jaringan.",
    });
    if (workError) {
      ctx.addIssue({
        code: "custom",
        path: ["workDescription"],
        message: workError,
      });
    }

    const devicesError = getNocDevicesQualityError(data.devices);
    if (devicesError) {
      ctx.addIssue({
        code: "custom",
        path: ["devices"],
        message: devicesError,
      });
    }

    if (data.revisionNote) {
      const revisionError = getNocTextQualityError(data.revisionNote, {
        label: "Catatan",
        minLength: 3,
        required: false,
      });
      if (revisionError) {
        ctx.addIssue({
          code: "custom",
          path: ["revisionNote"],
          message: revisionError,
        });
      }
    }
  });

export const updateNocReportSchema = createNocReportSchema;
