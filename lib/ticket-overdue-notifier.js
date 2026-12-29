import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/rbac-constants";
import {
  ATTENTION_THRESHOLDS,
  buildAttentionItems,
} from "@/lib/head-technician-attention";
import {
  getActiveUserIdsByRoles,
  notifyUsers,
} from "@/lib/notification-service";

/**
 * Mengecek tiket yang terlambat / melewati ambang di ATTENTION_THRESHOLDS
 * (sumber kebenaran tunggal yang sudah dipakai dashboard Kepala Teknisi),
 * lalu mengirim notifikasi topbar + Web Push ke HELPDESK & SUPER ADMIN
 * dengan deduplikasi per tiket + jenis keterlambatan.
 */
export async function checkAndNotifyOverdueTickets({ now = new Date() } = {}) {
  const tickets = await prisma.ticket.findMany({
    where: {
      status: { in: ["BARU", "PROSES", "DITOLAK"] },
    },
    select: {
      id: true,
      ticketNumber: true,
      type: true,
      status: true,
      customerName: true,
      createdAt: true,
      ticketDate: true,
      assignments: {
        select: {
          status: true,
          assignedAt: true,
          technician: { select: { name: true } },
        },
      },
    },
  });

  if (tickets.length === 0) {
    return { checked: 0, notified: 0 };
  }

  const attention = buildAttentionItems({
    tickets,
    technicianWorkload: [],
    now,
  });

  const recipients = await getActiveUserIdsByRoles(prisma, [
    ROLES.HELPDESK,
    ROLES.SUPER_ADMIN,
  ]);

  if (recipients.length === 0) {
    return { checked: tickets.length, notified: 0 };
  }

  let notified = 0;

  for (const item of attention.assignedNotTaken) {
    const sent = await notifyUsers(prisma, recipients, {
      ticketId: item.id,
      title: "Tiket Terlambat: Belum Diambil",
      message: `${item.ticketNumber} · ${item.customerName} berstatus BARU dan belum diambil selama ${item.ageHours} jam (batas ${ATTENTION_THRESHOLDS.ASSIGNED_NOT_TAKEN_HOURS} jam).`,
      url: `/dashboard/tickets/${item.id}`,
      tag: `ticket-overdue-untaken-${item.id}`,
      sendPush: true,
    });
    if (sent.length > 0) notified += 1;
  }

  for (const item of attention.staleInProgress) {
    const sent = await notifyUsers(prisma, recipients, {
      ticketId: item.id,
      title: "Tiket Terlambat: Melewati Batas PROSES",
      message: `${item.ticketNumber} · ${item.customerName} berstatus ${item.status} selama ${item.ageHours} jam (batas ${ATTENTION_THRESHOLDS.STALE_IN_PROGRESS_HOURS} jam).`,
      url: `/dashboard/tickets/${item.id}`,
      tag: `ticket-overdue-stale-${item.id}`,
      sendPush: true,
    });
    if (sent.length > 0) notified += 1;
  }

  return {
    checked: tickets.length,
    notified,
    counts: attention.counts,
  };
}
