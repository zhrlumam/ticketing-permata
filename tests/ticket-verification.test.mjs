import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  addTicketMaterial,
  canEditTicket,
  completeTicket,
  listTickets,
  rejectTicketVerification,
  updateTicketNotes,
  verifyTicket,
} from "@/lib/ticket-service";
import { getPeriodKey } from "@/lib/ticket-period";
import { getTechnicianDashboardData } from "@/lib/technician-dashboard-data";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ensureCompletionPrerequisites } from "./helpers/complete-ticket-fixtures.mjs";

const RUN_ID = `TEST-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  userIds: [],
};

function technicianActor(userId) {
  return {
    id: userId,
    name: "Test Technician",
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_COMPLETE,
      PERMISSIONS.INVENTORY_USE_TICKET,
    ],
  };
}

function helpdeskActor(userId) {
  return {
    id: userId,
    name: "Test Helpdesk",
    roleName: ROLES.HELPDESK,
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_VERIFY,
    ],
  };
}

async function createTicketFixture({ withAssignment }) {
  const periodKey = getPeriodKey(new Date());
  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-${Math.random().toString(36).slice(2, 8)}`,
      periodKey,
      type: "LAPORAN_KHUSUS",
      status: "PROSES",
      customerName: "Test Customer",
      createdById: cleanup.userIds[0],
    },
    select: { id: true, ticketNumber: true },
  });
  cleanup.ticketIds.push(ticket.id);
  await ensureCompletionPrerequisites(ticket.id, cleanup.userIds[0]);

  if (withAssignment) {
    await prisma.ticketAssignment.create({
      data: {
        ticketId: ticket.id,
        technicianId: cleanup.userIds[0],
        status: "DIAMBIL",
        acceptedAt: new Date(),
      },
    });
  }

  return ticket;
}

async function ticketActivities(ticketId) {
  return prisma.ticketActivity.findMany({
    where: { ticketId },
    orderBy: { createdAt: "asc" },
  });
}

test.after(async () => {
  if (cleanup.ticketIds.length > 0) {
    await prisma.notification.deleteMany({
      where: {
        OR: [
          { ticketId: { in: cleanup.ticketIds } },
          { userId: { in: cleanup.userIds } },
        ],
      },
    });
    await prisma.auditLog.deleteMany({
      where: {
        entity: "Ticket",
        entityId: { in: cleanup.ticketIds },
      },
    });
    await prisma.ticket.deleteMany({
      where: { id: { in: cleanup.ticketIds } },
    });
  }
  await prisma.$disconnect();
});

test("alur penyelesaian -> menunggu verifikasi -> diverifikasi", async (t) => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user di database untuk pengujian.");
  cleanup.userIds.push(user.id);

  const technician = technicianActor(user.id);
  const helpdesk = helpdeskActor(user.id);

  await t.test("tiket PROSES bisa diedit, setelah submit jadi MENUNGGU_VERIFIKASI", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });

    assert.equal(
      canEditTicket(technician, { status: "MENUNGGU_VERIFIKASI" }),
      false
    );

    const submitted = await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
      generalNotes: "Pekerjaan selesai",
    });
    assert.equal(submitted.status, "MENUNGGU_VERIFIKASI");

    const fresh = await prisma.ticket.findUnique({
      where: { id: ticket.id },
      select: { status: true },
    });
    assert.equal(fresh.status, "MENUNGGU_VERIFIKASI");

    const activities = await ticketActivities(ticket.id);
    assert.ok(
      activities.some((a) => a.action === "PENGAJUAN_VERIFIKASI"),
      "Harus ada aktivitas pengajuan verifikasi"
    );

    await assert.rejects(
      updateTicketNotes({
        actor: technician,
        ticketId: ticket.id,
        generalNotes: "Perubahan tidak boleh",
      }),
      (error) => error.statusCode === 409
    );
  });

  await t.test("verifikasi oleh teknisi tanpa permission ditolak", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });
    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });

    await assert.rejects(
      verifyTicket({ actor: technician, ticketId: ticket.id }),
      (error) => error.statusCode === 403
    );
  });

  await t.test("verifikasi oleh helpdesk dengan permission berjalan", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });
    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });

    const verified = await verifyTicket({
      actor: helpdesk,
      ticketId: ticket.id,
      note: "Sudah dicek",
    });
    assert.equal(verified.status, "DONE");

    const fresh = await prisma.ticket.findUnique({
      where: { id: ticket.id },
      select: { status: true, completedAt: true },
    });
    assert.equal(fresh.status, "DONE");
    assert.ok(fresh.completedAt);

    const activities = await ticketActivities(ticket.id);
    assert.ok(activities.some((a) => a.action === "TIKET_DIVERIFIKASI"));
    assert.ok(activities.some((a) => a.action === "TIKET_SELESAI"));

    const assignments = await prisma.ticketAssignment.findMany({
      where: { ticketId: ticket.id },
      select: { status: true },
    });
    assert.equal(
      assignments.every((a) => a.status === "SELESAI"),
      true
    );

    const notifications = await prisma.notification.findMany({
      where: { ticketId: ticket.id },
    });
    assert.ok(
      notifications.some((n) =>
        String(n.message).includes("diverifikasi Helpdesk")
      ),
      "Teknisi harus mendapat notifikasi tiket diverifikasi"
    );
  });

  await t.test("tolak verifikasi wajib alasan dan status DITOLAK", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });
    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });

    await assert.rejects(
      rejectTicketVerification({
        actor: helpdesk,
        ticketId: ticket.id,
        reason: "   ",
      }),
      (error) => error.statusCode === 400
    );

    const rejected = await rejectTicketVerification({
      actor: helpdesk,
      ticketId: ticket.id,
      reason: "Hasil pekerjaan belum sesuai",
    });
    assert.equal(rejected.status, "DITOLAK");

    const fresh = await prisma.ticket.findUnique({
      where: { id: ticket.id },
      select: { status: true },
    });
    assert.equal(fresh.status, "DITOLAK");

    const activities = await ticketActivities(ticket.id);
    assert.ok(
      activities.some((a) => a.action === "VERIFIKASI_DITOLAK"),
      "Harus ada aktivitas verifikasi ditolak"
    );
    assert.ok(
      activities.some(
        (a) => a.action === "VERIFIKASI_DITOLAK" && a.toStatus === "DITOLAK"
      ),
      "Activity verifikasi ditolak harus menukar status ke DITOLAK"
    );

    const notifications = await prisma.notification.findMany({
      where: { ticketId: ticket.id },
    });
    assert.ok(
      notifications.some((n) =>
        String(n.message).includes("ditolak Helpdesk")
      ),
      "Teknisi pelaksana harus mendapat notifikasi tiket ditolak"
    );
  });

  await t.test("tiket DITOLAK dapat diedit kembali oleh teknisi", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });
    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });
    await rejectTicketVerification({
      actor: helpdesk,
      ticketId: ticket.id,
      reason: "Perlu perbaikan",
    });
    const fresh = await prisma.ticket.findUnique({
      where: { id: ticket.id },
      select: { status: true },
    });
    assert.equal(fresh.status, "DITOLAK");

    const updated = await updateTicketNotes({
      actor: technician,
      ticketId: ticket.id,
      generalNotes: "Catatan setelah tolak",
    });
    assert.equal(updated.status, "DITOLAK");
  });

  await t.test("tiket DITOLAK dapat diajukan verifikasi ulang", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });
    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });
    await rejectTicketVerification({
      actor: helpdesk,
      ticketId: ticket.id,
      reason: "Perlu perbaikan",
    });

    const resubmitted = await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });
    assert.equal(resubmitted.status, "MENUNGGU_VERIFIKASI");
  });

  await t.test("material tidak dapat ditambahkan saat tiket menunggu verifikasi", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });
    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });

    await assert.rejects(
      addTicketMaterial({
        actor: technician,
        ticketId: ticket.id,
        items: [
          {
            source: "GUDANG_KANTOR",
            itemId: "00000000-0000-0000-0000-000000000000",
            locationId: "00000000-0000-0000-0000-000000000000",
            quantity: "1",
          },
        ],
      }),
      (error) => error.statusCode === 409
    );
  });

  await t.test("tiket menunggu verifikasi tetap terlihat sebagai aktif bagi teknisi", async () => {
    const ticket = await createTicketFixture({ withAssignment: true });
    await completeTicket({
      actor: technician,
      ticketId: ticket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });

    const data = await getTechnicianDashboardData({
      id: cleanup.userIds[0],
    });
    assert.ok(
      data.summary.active >= 1,
      "Tiket menunggu verifikasi harus dihitung sebagai aktif teknisi"
    );
  });

  await t.test("rekap tidak menghitung tiket menunggu verifikasi sebagai DONE", async () => {
    const recapTicket = await createTicketFixture({ withAssignment: true });
    await completeTicket({
      actor: technician,
      ticketId: recapTicket.id,
      latitude: -6.2,
      longitude: 106.8,
      confirmNoMaterial: true,
      noMaterialNote: "Tidak menggunakan material",
    });

    const helpdeskList = await listTickets({ user: helpdesk });
    const doneCount = await prisma.ticket.count({
      where: { status: "DONE" },
    });
    const waitingCount = await prisma.ticket.count({
      where: { status: "MENUNGGU_VERIFIKASI" },
    });
    assert.equal(helpdeskList.summary.done, doneCount);
    assert.equal(helpdeskList.summary.menungguVerifikasi, waitingCount);
    assert.ok(waitingCount >= 1, "Harus ada tiket menunggu verifikasi");
  });
});
