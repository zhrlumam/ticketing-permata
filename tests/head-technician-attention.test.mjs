import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ATTENTION_THRESHOLDS,
  buildAttentionItems,
} from "../lib/head-technician-attention.js";

const NOW = new Date("2026-12-17T12:00:00+07:00");
const hoursAgo = (h) => new Date(NOW.getTime() - h * 60 * 60 * 1000);

function ticket(overrides) {
  return {
    id: "t1",
    ticketNumber: "TKT-001",
    type: "INSTALASI",
    status: "BARU",
    customerName: "Pelanggan A",
    createdAt: hoursAgo(30),
    ticketDate: hoursAgo(30),
    assignments: [],
    ...overrides,
  };
}

describe("panel Perlu Perhatian Kepala Teknisi", () => {
  it("menangkap semua tiket BARU tanpa teknisi, terlama di atas", () => {
    const result = buildAttentionItems({
      now: NOW,
      tickets: [
        ticket({ id: "old", ticketNumber: "OLD", createdAt: hoursAgo(50) }),
        ticket({ id: "young", ticketNumber: "YOUNG", createdAt: hoursAgo(5) }),
        ticket({
          id: "assigned",
          ticketNumber: "ASSIGNED",
          createdAt: hoursAgo(80),
          assignments: [
            { status: "DITUGASKAN", technician: { name: "Teknisi A" } },
          ],
        }),
        ticket({
          id: "cancelled-only",
          ticketNumber: "CANCELLED",
          createdAt: hoursAgo(80),
          assignments: [
            { status: "DIBATALKAN", technician: { name: "Teknisi B" } },
          ],
        }),
      ],
      technicianWorkload: [],
    });

    assert.deepEqual(
      result.unassignedNew.map((t) => t.id),
      ["cancelled-only", "old", "young"] // terlama lebih dulu, yang baru dibuat tetap tercatat
    );
    assert.deepEqual(result.counts, {
      unassignedNew: 3,
      assignedNotTaken: 0,
      staleInProgress: 0,
      overloadedTechnicians: 0,
    });
    assert.equal(result.total, 3);
    assert.equal(result.unassignedNew[0].ageHours, 80);
  });

  it("menangkap tiket BARU ditugaskan >= 24 jam tanpa DIAMBIL", () => {
    const result = buildAttentionItems({
      now: NOW,
      tickets: [
        ticket({
          id: "taken",
          status: "BARU",
          createdAt: hoursAgo(5),
          assignments: [
            {
              status: "DITUGASKAN",
              assignedAt: hoursAgo(26),
              technician: { name: "Teknisi A" },
            },
          ],
        }),
        ticket({
          id: "waiting",
          status: "BARU",
          createdAt: hoursAgo(5),
          assignments: [
            {
              status: "DITUGASKAN",
              assignedAt: hoursAgo(2),
              technician: { name: "Teknisi B" },
            },
          ],
        }),
        ticket({
          id: "taken-and-taken",
          status: "BARU",
          createdAt: hoursAgo(5),
          assignments: [
            {
              status: "DITUGASKAN",
              assignedAt: hoursAgo(30),
              technician: { name: "T1" },
            },
            { status: "DIAMBIL", technician: { name: "T2" } },
          ],
        }),
      ],
      technicianWorkload: [],
    });

    // "waiting" belum 24 jam; "taken-and-taken" sudah diambil; hanya "taken".
    assert.deepEqual(
      result.assignedNotTaken.map((t) => t.id),
      ["taken"]
    );
    assert.deepEqual(result.assignedNotTaken[0].technicians, ["Teknisi A"]);
    assert.equal(result.counts.assignedNotTaken, 1);
    assert.equal(result.unassignedNew.length, 0);
    assert.equal(result.total, 1);
  });

  it("menangkap tiket PROSES macet >= 72 jam dari tanggal tiket", () => {
    const result = buildAttentionItems({
      now: NOW,
      tickets: [
        ticket({
          id: "stale",
          status: "PROSES",
          ticketDate: hoursAgo(100),
          assignments: [
            { status: "DIAMBIL", technician: { name: "Teknisi A" } },
          ],
        }),
        ticket({
          id: "fresh",
          status: "PROSES",
          ticketDate: hoursAgo(10),
          createdAt: hoursAgo(200),
        }),
        ticket({ id: "done-old", status: "BARU", ticketDate: hoursAgo(200) }),
      ],
      technicianWorkload: [],
    });

    // done-old tetap BARU tanpa teknisi, sehingga ikut masuk unassignedNew
    // (semua tiket BARU tanpa teknisi langsung dipantau, tanpa ambang waktu).
    assert.deepEqual(
      result.staleInProgress.map((t) => t.id),
      ["stale"]
    );
    assert.deepEqual(result.staleInProgress[0].technicians, ["Teknisi A"]);
    assert.deepEqual(result.unassignedNew.map((t) => t.id), ["done-old"]);
    assert.equal(result.total, 2);
    assert.equal(result.counts.staleInProgress, 1);
    assert.equal(result.counts.unassignedNew, 1);
  });

  it("menyaring teknisi overload >= 5 tugas aktif, terberat di atas", () => {
    const result = buildAttentionItems({
      now: NOW,
      tickets: [],
      technicianWorkload: [
        { id: "a", name: "A", activeAssignments: 3, inProgressCount: 1 },
        { id: "b", name: "B", activeAssignments: 9, inProgressCount: 4 },
        { id: "c", name: "C", activeAssignments: 5, inProgressCount: 2 },
      ],
    });

    assert.deepEqual(
      result.overloadedTechnicians.map((t) => t.id),
      ["b", "c"]
    );
    assert.equal(result.total, 2);
    assert.equal(result.counts.overloadedTechnicians, 2);
    assert.equal(ATTENTION_THRESHOLDS.OVERLOAD_ASSIGNMENTS, 5);
    assert.equal(ATTENTION_THRESHOLDS.STALE_IN_PROGRESS_HOURS, 72);
  });
});
