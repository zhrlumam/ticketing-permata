import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  getJakartaDateInputValue,
  getPeriodKey,
  getPeriodLabel,
  getPeriodRange,
  isValidPeriodKey,
} from "@/lib/ticket-period";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";

const RUN_ID = `TEST-PERIOD-${Date.now()}`;
const cleanup = { ticketIds: [] };

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      entityId: { in: cleanup.ticketIds },
      action: "TICKET_HANGING_PERIOD",
    },
  });
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await prisma.$disconnect();
});

test("periode otomatis 20-19 memakai zona Asia/Jakarta dan nama bulan akhir", () => {
  assert.equal(
    getPeriodKey(new Date("2026-12-19T23:59:59+07:00")),
    "2026-12"
  );
  assert.equal(
    getPeriodKey(new Date("2026-12-20T00:00:00+07:00")),
    "2027-01"
  );
  assert.equal(
    getPeriodKey(new Date("2026-12-31T23:59:59+07:00")),
    "2027-01"
  );
  assert.equal(
    getPeriodKey(new Date("2027-01-19T23:59:59+07:00")),
    "2027-01"
  );
  assert.equal(
    getPeriodKey(new Date("2027-01-20T00:00:00+07:00")),
    "2027-02"
  );
  assert.equal(
    getPeriodKey(new Date("2026-12-19T16:59:59Z")),
    "2026-12",
    "19 Des 16:59 UTC = 19 Des 23:59 WIB"
  );
  assert.equal(
    getPeriodKey(new Date("2026-12-19T17:00:00Z")),
    "2027-01",
    "19 Des 17:00 UTC = 20 Des 00:00 WIB"
  );

  assert.equal(isValidPeriodKey("2027-01"), true);
  assert.equal(isValidPeriodKey("2027-13"), false);
  assert.equal(isValidPeriodKey("2027-1"), false);
  assert.equal(getPeriodLabel("2027-01"), "Januari 2027");
});

test("rentang periode otomatis 20 bulan sebelumnya sampai 19 bulan akhir", () => {
  const range = getPeriodRange("2027-01");
  assert.equal(range.start.toISOString(), "2026-12-19T17:00:00.000Z");
  assert.equal(range.end.toISOString(), "2027-01-19T17:00:00.000Z");
  assert.equal(
    getJakartaDateInputValue(range.start),
    "2026-12-20"
  );
  assert.equal(
    getJakartaDateInputValue(new Date(range.end.getTime() - 1)),
    "2027-01-19"
  );
});

test("tiket belum DONE menggantung ke periode berjalan tanpa mengubah nomor dan dicatat di audit", async () => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user untuk pengujian tiket menggantung.");

  const overdue = await prisma.ticket.create({
    data: {
      ticketNumber: "M0",
      periodKey: "2026-12",
      type: "MAINTENANCE",
      status: "PROSES",
      customerName: `${RUN_ID} Overdue`,
      createdById: user.id,
      createdAt: new Date("2026-12-10T08:00:00+07:00"),
    },
    select: { id: true },
  });
  cleanup.ticketIds.push(overdue.id);

  const doneOld = await prisma.ticket.create({
    data: {
      ticketNumber: "M0",
      periodKey: "2026-11",
      type: "MAINTENANCE",
      status: "DONE",
      customerName: `${RUN_ID} Done Lama`,
      createdById: user.id,
      createdAt: new Date("2026-11-10T08:00:00+07:00"),
      completedAt: new Date("2026-11-11T08:00:00+07:00"),
    },
    select: { id: true },
  });
  cleanup.ticketIds.push(doneOld.id);

  const result = await carryOverUnfinishedTickets({
    now: new Date("2026-12-23T08:00:00+07:00"),
  });
  assert.equal(result.currentPeriodKey, "2027-01");
  assert.ok(result.carriedOver >= 1);

  const moved = await prisma.ticket.findUnique({
    where: { id: overdue.id },
    select: {
      periodKey: true,
      ticketNumber: true,
      status: true,
      activities: {
        where: { action: "TIKET_MENGGANTUNG" },
        select: { description: true, actorId: true },
      },
    },
  });
  assert.equal(moved.periodKey, "2027-01");
  assert.equal(moved.ticketNumber, "M0");
  assert.equal(moved.status, "PROSES");
  assert.equal(moved.activities.length, 1);
  assert.ok(moved.activities[0].description.includes("2026-12"));
  assert.ok(moved.activities[0].description.includes("2027-01"));
  assert.ok(moved.activities[0].description.includes("M0"));
  assert.equal(moved.activities[0].actorId, null);

  const audit = await prisma.auditLog.findFirst({
    where: { entityId: overdue.id, action: "TICKET_HANGING_PERIOD" },
    select: { oldData: true, newData: true, userId: true },
  });
  assert.ok(audit);
  assert.equal(audit.userId, null);
  assert.equal(audit.oldData.periodKey, "2026-12");
  assert.equal(audit.newData.periodKey, "2027-01");
  assert.equal(audit.oldData.ticketNumber, "M0");
  assert.equal(audit.newData.ticketNumber, "M0");

  // Tiket yang sudah DONE ditutup buku di periode selesainya dan tidak ikut menggantung.
  const untouched = await prisma.ticket.findUnique({
    where: { id: doneOld.id },
    select: { periodKey: true, ticketNumber: true, status: true },
  });
  assert.equal(untouched.periodKey, "2026-11");
  assert.equal(untouched.ticketNumber, "M0");
  assert.equal(untouched.status, "DONE");

  // Pemanggilan berikutnya untuk periode yang sama tidak mengubah tiket lagi.
  const second = await carryOverUnfinishedTickets({
    now: new Date("2026-12-23T08:00:00+07:00"),
  });
  assert.equal(second.carriedOver, 0);
});
