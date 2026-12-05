import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string({ error: "Email wajib diisi." })
    .trim()
    .toLowerCase()
    .min(1, "Email wajib diisi.")
    .pipe(z.email("Format email tidak valid.")),
  password: z
    .string({ error: "Password wajib diisi." })
    .min(1, "Password wajib diisi."),
});

export function getSafeCallbackUrl(rawUrl, fallback = "/dashboard") {
  if (typeof rawUrl !== "string") return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  if (trimmed.startsWith("/login")) {
    return fallback;
  }
  return trimmed;
}
