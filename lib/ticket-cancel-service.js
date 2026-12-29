import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";
import {
  canCancelTicket,
  isCancellableTicketStatus,
  validateCancelReason,
} from "@/lib/ticket-cancellation";
import { TICKET_CANCELLED_STATUS } from "@/lib/ticket-constants";
import { sendPushNotificationToUsers } from "@/lib/web-push-service";
import { notifyTicketAction } from "@/lib/ticket-telegram-notifier";
import { getTicketNotificationSnapshot } from "@/lib/ticket-notification-snapshot";

/**
 * Membatalkan tiket secara transaksional:
 * - Memvalidasi hak akses (HELPDESK berizin / SUPER_ADMIN; bukan TEKNISI).
 * - Menyimpan arsip pembatalan (alasan, pelaku, waktu, status sebelumnya).
 * - Tidak menghapus record tiket sehingga nomor tiket tetap berurutan.
 * - Jika ada transaksi pengeluaran stok PEMAKAIAN_TIKET yang belum di-reversal,
 *   lakukan retur otomatis (PENYESUAIAN_MASUK) secara idempoten.
 * - Mengirim notifikasi in-app + Web Push ke teknisi yang ditugaskan.
 */
export async function cancelTicketWithAudit({
  actor,
  ticketId,
  reason,
  meta,
}) {
  if (!canCancelTicket(actor)) {
    throw new ServiceError(
      403,
      "Akses ditolak. Hanya Helpdesk atau Super Admin yang dapat membatalkan tiket."
    );
  }

  const reasonCheck = validateCancelReason(reason);
  if (!reasonCheck.valid) {
    throw new ServiceError(400, reasonCheck.message);
  }
  const cleanReason = reasonCheck.value;
  const now = new Date();
  let cancelledNotificationTicket = null;

  const result = await prisma.$transaction(async (tx) => {
    // Kunci baris tiket agar cancel berurutan dengan complete/verify/cancel lain.
    const lockedRows = await tx.$queryRaw`
      SELECT "id"
      FROM "Ticket"
      WHERE "id" = ${ticketId}::uuid
      FOR UPDATE
    `;
    if (!lockedRows[0]) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        status: true,
        customerName: true,
        assignments: {
          select: {
            id: true,
            technicianId: true,
            status: true,
          },
        },
        pemeliharaan: {
          select: { lokasi: true, namaObjek: true },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status === TICKET_CANCELLED_STATUS) {
      throw new ServiceError(409, "Tiket sudah berstatus DIBATALKAN.");
    }

    if (!isCancellableTicketStatus(ticket.status)) {
      throw new ServiceError(
        409,
        "Tiket yang sudah DONE tidak dapat dibatalkan."
      );
    }

    const fromStatus = ticket.status;

    // Snapshot diambil sebelum assignment dibatalkan agar nama teknisi
    // terakhir tetap terbaca pada template audit pembatalan.
    const preCancelSnapshot = await getTicketNotificationSnapshot(ticketId, tx);

    const claimed = await tx.ticket.updateMany({
      where: { id: ticketId, status: fromStatus },
      data: {
        status: TICKET_CANCELLED_STATUS,
        cancelledAt: now,
        cancelledById: actor.id,
        cancelledByName: actor.name || "Helpdesk",
        cancelledReason: cleanReason,
        cancelledFromStatus: fromStatus,
      },
    });
    if (claimed.count === 0) {
      throw new ServiceError(
        409,
        "Status tiket sudah berubah. Muat ulang halaman lalu coba lagi."
      );
    }

    const updatedTicket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        status: true,
        customerName: true,
        cancelledAt: true,
        cancelledById: true,
        cancelledByName: true,
        cancelledReason: true,
        cancelledFromStatus: true,
      },
    });

    // Bersihkan metadata pending aktif saat tiket dibatalkan; riwayat tetap
    // tercatat pada TicketActivity dan AuditLog.
    await tx.ticket.update({
      where: { id: ticketId },
      data: {
        pendingAt: null,
        pendingUntil: null,
        pendingReason: null,
        pendingById: null,
        pendingByName: null,
        pendingFromStatus: null,
      },
    });

    // Batalkan assignment yang masih aktif (termasuk yang sedang pending)
    const activeAssignments = ticket.assignments.filter(
      (a) =>
        a.status === "DITUGASKAN" ||
        a.status === "DIAMBIL" ||
        a.status === "PENDING"
    );
    if (activeAssignments.length > 0) {
      await tx.ticketAssignment.updateMany({
        where: {
          id: { in: activeAssignments.map((a) => a.id) },
        },
        data: { status: "DIBATALKAN" },
      });
    }

    // Reversal idempoten HANYA jika ada transaksi PEMAKAIAN_TIKET yang benar-benar sudah mengurangi stok
    const issuedTransactions = await tx.inventoryTransaction.findMany({
      where: {
        ticketId,
        type: "PEMAKAIAN_TIKET",
      },
      select: {
        id: true,
        itemId: true,
        fromLocationId: true,
        quantity: true,
      },
    });

    let reversedCount = 0;
    for (const trx of issuedTransactions) {
      const reversalNote = `Retur otomatis akibat pembatalan tiket ${ticket.ticketNumber} (ref:${trx.id}). Alasan: ${cleanReason}`;
      const existingReversal = await tx.inventoryTransaction.findFirst({
        where: {
          ticketId,
          type: "PENYESUAIAN_MASUK",
          notes: { contains: `ref:${trx.id}` },
        },
        select: { id: true },
      });

      if (existingReversal) {
        continue;
      }

      await tx.inventoryTransaction.create({
        data: {
          type: "PENYESUAIAN_MASUK",
          itemId: trx.itemId,
          toLocationId: trx.fromLocationId,
          quantity: trx.quantity,
          ticketId,
          referenceNumber: `CANCEL-${ticket.ticketNumber}`,
          createdById: actor.id,
          notes: reversalNote,
        },
      });

      if (trx.fromLocationId) {
        await tx.inventoryBalance.upsert({
          where: {
            itemId_locationId: {
              itemId: trx.itemId,
              locationId: trx.fromLocationId,
            },
          },
          update: {
            quantity: { increment: trx.quantity },
          },
          create: {
            itemId: trx.itemId,
            locationId: trx.fromLocationId,
            quantity: trx.quantity,
          },
        });
      }

      reversedCount += 1;
    }

    // Catat riwayat aktivitas tiket
    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus,
        toStatus: TICKET_CANCELLED_STATUS,
        action: "TIKET_DIBATALKAN",
        description: `Tiket dibatalkan oleh ${actor.name || "Helpdesk"}. Alasan: ${cleanReason}`,
      },
    });

    // Catat audit log
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_CANCELLED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: { status: fromStatus, ticketNumber: ticket.ticketNumber },
      newData: {
        status: TICKET_CANCELLED_STATUS,
        ticketNumber: ticket.ticketNumber,
        cancelledReason: cleanReason,
        cancelledByName: actor.name || "Helpdesk",
        reversedInventoryTransactions: reversedCount,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    // Notifikasi in-app ke teknisi yang ditugaskan aktif saat pembatalan.
    const activeAssignmentIds = new Set(activeAssignments.map((a) => a.id));
    const techIds = [
      ...new Set(
        ticket.assignments
          .filter((a) => activeAssignmentIds.has(a.id))
          .map((a) => a.technicianId)
          .filter(Boolean)
      ),
    ];
    const notifTitle = `Tiket ${ticket.ticketNumber} Dibatalkan`;
    const notifMessage = `Tiket ${ticket.ticketNumber} telah dibatalkan oleh ${actor.name || "Helpdesk"}. Alasan: ${cleanReason}`;
    const newRecipientIds = [];

    for (const userId of techIds) {
      const existingNotif = await tx.notification.findFirst({
        where: { userId, ticketId, title: notifTitle },
        select: { id: true },
      });
      if (!existingNotif) {
        await tx.notification.create({
          data: {
            userId,
            ticketId,
            title: notifTitle,
            message: notifMessage,
          },
        });
        newRecipientIds.push(userId);
      }
    }

    cancelledNotificationTicket = preCancelSnapshot
      ? {
          ...preCancelSnapshot,
          status: TICKET_CANCELLED_STATUS,
          cancelledAt: now,
          cancelledById: actor.id,
          cancelledByName: actor.name || "Helpdesk",
          cancelledReason: cleanReason,
          cancelledFromStatus: fromStatus,
          updatedAt: now,
        }
      : {
          id: updatedTicket.id,
          ticketNumber: updatedTicket.ticketNumber,
          type: updatedTicket.type,
          customerName: updatedTicket.customerName,
          status: TICKET_CANCELLED_STATUS,
          cancelledAt: now,
          cancelledByName: actor.name || "Helpdesk",
          cancelledReason: cleanReason,
          cancelledFromStatus: fromStatus,
          updatedAt: now,
        };

    return {
      ticket: updatedTicket,
      reversedCount,
      newRecipientIds,
      notifTitle,
      notifMessage,
    };
  });

  if (result.newRecipientIds.length > 0) {
    sendPushNotificationToUsers({
      userIds: result.newRecipientIds,
      title: result.notifTitle,
      body: result.notifMessage,
      url: `/dashboard/tickets/${ticketId}`,
      tag: `ticket-${ticketId}-cancelled`,
    }).catch(() => {});
  }

  await notifyTicketAction({
    action: "Tiket Dibatalkan",
    ticket: cancelledNotificationTicket,
    actor,
    details: [
      `Material dikembalikan: ${result.reversedCount} transaksi`,
    ],
    occurredAt: now,
  });

  return {
    ...result.ticket,
    cancelledAt: result.ticket.cancelledAt.toISOString(),
    reversedInventoryTransactions: result.reversedCount,
  };
}
