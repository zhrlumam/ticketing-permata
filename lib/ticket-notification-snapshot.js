import { prisma } from "@/lib/prisma";

/**
 * Relasi yang dibutuhkan template notifikasi Telegram (field lengkap seperti
 * WhatsApp, termasuk detail khusus jenis tiket dan daftar aktivitas).
 */
export const TICKET_NOTIFICATION_INCLUDE = {
  createdBy: { select: { name: true } },
  servicePackage: { select: { name: true } },
  salesPartner: { select: { name: true } },
  assignments: {
    orderBy: { assignedAt: "asc" },
    include: {
      technician: { select: { name: true } },
    },
  },
  specialReport: {
    include: {
      fromPackage: { select: { name: true } },
      toPackage: { select: { name: true } },
      serviceItem: { select: { name: true } },
    },
  },
  installation: true,
  maintenance: true,
  termination: true,
  pemeliharaan: true,
  workActivities: {
    orderBy: { createdAt: "asc" },
    include: {
      createdBy: { select: { name: true } },
    },
  },
};

export async function getTicketNotificationSnapshot(
  ticketId,
  client = prisma
) {
  if (!ticketId) return null;
  return client.ticket.findUnique({
    where: { id: ticketId },
    include: TICKET_NOTIFICATION_INCLUDE,
  });
}
