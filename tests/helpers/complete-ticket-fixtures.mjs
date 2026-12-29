import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

/**
 * Helper test: pastikan tiket memiliki syarat minimal sebelum diajukan selesai
 * (1 aktivitas pengerjaan + Foto Rumah Customer + Foto Pendukung).
 * Tidak membuat file fisik.
 */
export async function ensureHousePhotoEvidence(ticketId, uploadedById = null) {
  const existing = await prisma.ticketEvidence.findFirst({
    where: { ticketId, category: "RUMAH_CUSTOMER" },
    select: { id: true },
  });
  if (existing) return existing;

  return prisma.ticketEvidence.create({
    data: {
      id: randomUUID(),
      ticketId,
      category: "RUMAH_CUSTOMER",
      fileName: "rumah-customer.jpg",
      mimeType: "image/jpeg",
      fileSize: 4,
      storagePath: `ticket-evidence/${ticketId}/${randomUUID()}.jpg`,
      uploadedById,
    },
    select: { id: true },
  });
}

export async function ensureSupportingPhotoEvidence(
  ticketId,
  uploadedById = null
) {
  const existing = await prisma.ticketEvidence.findFirst({
    where: { ticketId, category: "PENDUKUNG" },
    select: { id: true },
  });
  if (existing) return existing;

  return prisma.ticketEvidence.create({
    data: {
      id: randomUUID(),
      ticketId,
      category: "PENDUKUNG",
      fileName: "foto-pendukung.jpg",
      mimeType: "image/jpeg",
      fileSize: 4,
      storagePath: `ticket-evidence/${ticketId}/${randomUUID()}.jpg`,
      uploadedById,
    },
    select: { id: true },
  });
}

export async function ensureWorkActivity(
  ticketId,
  createdById = null,
  description = "Aktivitas pengerjaan tiket untuk pengujian"
) {
  const existing = await prisma.ticketWorkActivity.findFirst({
    where: { ticketId },
    select: { id: true },
  });
  if (existing) return existing;

  return prisma.ticketWorkActivity.create({
    data: {
      id: randomUUID(),
      ticketId,
      description,
      createdById,
    },
    select: { id: true },
  });
}

export async function ensureCompletionPrerequisites(ticketId, userId = null) {
  await ensureHousePhotoEvidence(ticketId, userId);
  await ensureSupportingPhotoEvidence(ticketId, userId);
  await ensureWorkActivity(ticketId, userId);
}
