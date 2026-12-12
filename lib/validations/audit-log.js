import { z } from "zod";

const optionalTrimmed = (max) =>
  z
    .string()
    .optional()
    .transform((value) =>
      typeof value === "string" ? value.trim().slice(0, max) : ""
    );

const dateInputSchema = z
  .string()
  .optional()
  .transform((value) => (typeof value === "string" ? value.trim() : ""))
  .refine(
    (value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value),
    "Format tanggal harus YYYY-MM-DD."
  );

export const auditLogsQuerySchema = z.object({
  from: dateInputSchema,
  to: dateInputSchema,
  userId: optionalTrimmed(100),
  entity: optionalTrimmed(100),
  action: optionalTrimmed(200),
  search: optionalTrimmed(100),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});
