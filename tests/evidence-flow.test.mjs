import "dotenv/config";
import assert from "node:assert/strict";
import { access, unlink } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  deleteTicketEvidence,
  getTicketEvidenceFile,
  saveTicketEvidence,
} from "@/lib/ticket-evidence-service";
import { getTicketDetail } from "@/lib/ticket-service";
import { getPeriodKey } from "@/lib/ticket-period";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

const RUN_ID = `TEST-EV-${Date.now()}`;
const cleanup = { ticketIds: [], userId: null };
let savedEvidence = null;
let storageAbsolutePath = null;

function technicianActor(userId) {
  return {
    id: userId,
    name: "Test Technician",
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
      PERMISSIONS.TICKETS_COMPLETE,
    ],
  };
}

test.after(async () => {
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  if (storageAbsolutePath) {
    await unlink(storageAbsolutePath).catch(() => {});
  }
  await prisma.$disconnect();
});

test("foto bukti tiket: simpan, tampil di detail, unduh, hapus", async () => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user di database untuk pengujian.");
  cleanup.userId = user.id;

  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-1`,
      periodKey: getPeriodKey(new Date()),
      type: "LAPORAN_KHUSUS",
      status: "PROSES",
      customerName: "Test Customer",
      createdById: user.id,
    },
    select: { id: true },
  });
  cleanup.ticketIds.push(ticket.id);

  await prisma.ticketAssignment.create({
    data: {
      ticketId: ticket.id,
      technicianId: user.id,
      status: "DIAMBIL",
      acceptedAt: new Date(),
    },
  });

  const actor = technicianActor(user.id);
  const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

  savedEvidence = await saveTicketEvidence({
    actor,
    ticketId: ticket.id,
    file: { buffer: fakeJpeg, mimeType: "image/jpeg", name: "rumah.jpg" },
    category: "RUMAH_CUSTOMER",
    meta: {},
  });

  assert.ok(savedEvidence.id);
  assert.equal(savedEvidence.ticketId, ticket.id);
  assert.equal(savedEvidence.mimeType, "image/jpeg");
  assert.equal(savedEvidence.fileSize, fakeJpeg.length);
  assert.match(
    savedEvidence.fileUrl,
    new RegExp(`/api/tickets/${ticket.id}/evidence/${savedEvidence.id}/file`)
  );

  const row = await prisma.ticketEvidence.findUnique({
    where: { id: savedEvidence.id },
  });
  assert.ok(row, "Baris TicketEvidence harus tersimpan.");
  storageAbsolutePath = path.join(process.cwd(), "storage", row.storagePath);
  await access(storageAbsolutePath);

  const detail = await getTicketDetail({ user: actor, ticketId: ticket.id });
  assert.equal(detail.evidences.length, 1);
  assert.equal(detail.evidences[0].id, savedEvidence.id);
  assert.equal(detail.evidences[0].uploadedById, user.id);

  const file = await getTicketEvidenceFile({
    user: actor,
    ticketId: ticket.id,
    evidenceId: savedEvidence.id,
  });
  assert.equal(file.mimeType, "image/jpeg");
  assert.deepEqual(Buffer.from(file.buffer), fakeJpeg);

  await deleteTicketEvidence({
    actor,
    ticketId: ticket.id,
    evidenceId: savedEvidence.id,
    meta: {},
  });

  assert.equal(
    await prisma.ticketEvidence.count({ where: { id: savedEvidence.id } }),
    0
  );
  await assert.rejects(access(storageAbsolutePath));
  storageAbsolutePath = null;
});
