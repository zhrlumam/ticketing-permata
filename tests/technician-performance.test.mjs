import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  PERMISSIONS,
  ROLE_PERMISSIONS_MAP,
  ROLES,
} from "@/lib/rbac-constants";
import {
  ACTIVE_TASK_ATTENTION_MINUTES,
  buildTechnicianPerformanceDetail,
  buildTechnicianTeamPerformance,
  summarizeAssignmentMetrics,
} from "@/lib/technician-team-performance-data";

test.after(async () => {
  await prisma.$disconnect();
});

function makeAssignment({
  id,
  technicianId = "tech-1",
  status = "SELESAI",
  acceptedAt,
  completedAt,
  ticketId,
  ticketNumber,
  type = "INSTALASI",
  customerName = "Pelanggan Uji",
}) {
  return {
    id,
    technicianId,
    status,
    acceptedAt: acceptedAt ? new Date(acceptedAt) : null,
    completedAt: completedAt ? new Date(completedAt) : null,
    ticket: {
      id: ticketId,
      ticketNumber,
      type,
      customerName,
    },
  };
}

test("permission performa teknisi hanya untuk role yang disetujui", () => {
  assert.equal(
    PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW,
    "technicians.performance.view"
  );

  const allowedRoles = [
    ROLES.SUPER_ADMIN,
    ROLES.DIREKTUR_KEUANGAN,
    ROLES.DIREKTUR_OPERASIONAL,
    ROLES.HELPDESK,
    ROLES.KEPALA_TEKNISI,
  ];
  const deniedRoles = [ROLES.NOC, ROLES.TEKNISI];

  for (const role of allowedRoles) {
    assert.ok(
      ROLE_PERMISSIONS_MAP[role].includes(
        PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW
      ),
      `${role} harus memiliki permission performa teknisi`
    );
  }

  for (const role of deniedRoles) {
    assert.equal(
      ROLE_PERMISSIONS_MAP[role].includes(
        PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW
      ),
      false,
      `${role} tidak boleh memiliki permission performa teknisi secara default`
    );
  }
});

test("ringkasan penugasan menghitung durasi, tingkat penyelesaian, dan mengabaikan pembatalan", () => {
  const start = new Date("2026-12-01T00:00:00+07:00");
  const end = new Date("2026-12-07T23:59:59+07:00");
  const assignments = [
    makeAssignment({
      id: "a",
      acceptedAt: "2026-12-02T08:00:00+07:00",
      completedAt: "2026-12-02T08:30:00+07:00",
      ticketId: "t1",
      ticketNumber: "T-001",
      type: "INSTALASI",
    }),
    makeAssignment({
      id: "b",
      acceptedAt: "2026-12-03T08:00:00+07:00",
      completedAt: "2026-12-04T09:30:00+07:00",
      ticketId: "t2",
      ticketNumber: "T-002",
      type: "MAINTENANCE",
    }),
    makeAssignment({
      id: "c",
      status: "DIAMBIL",
      acceptedAt: "2026-12-05T08:00:00+07:00",
      completedAt: null,
      ticketId: "t3",
      ticketNumber: "T-003",
      type: "LAPORAN_KHUSUS",
    }),
    makeAssignment({
      id: "d",
      status: "DIBATALKAN",
      acceptedAt: "2026-12-04T08:00:00+07:00",
      completedAt: "2026-12-04T09:00:00+07:00",
      ticketId: "t4",
      ticketNumber: "T-004",
    }),
  ];

  const result = summarizeAssignmentMetrics(assignments, {
    start,
    end,
    days: 7,
  });

  assert.deepEqual(result.summary, {
    taken: 3,
    completed: 2,
    completionRate: 67,
    averageDurationMinutes: 780,
  });
  assert.equal(
    result.trend.reduce((total, day) => total + day.taken, 0),
    3
  );
  assert.equal(
    result.trend.reduce((total, day) => total + day.done, 0),
    2
  );
  assert.equal(
    result.typeDistribution.find((item) => item.type === "INSTALASI").count,
    1
  );
  assert.equal(
    result.typeDistribution.find((item) => item.type === "MAINTENANCE").count,
    1
  );
  assert.equal(result.recentCompleted[0].ticketNumber, "T-002");
  assert.equal(result.recentCompleted[0].durationMinutes, 1530);
  assert.equal(result.recentCompleted[1].ticketNumber, "T-001");
});

test("performa tim menghitung tiket unik, kredit per teknisi, beban aktif, dan pembanding periode", () => {
  const start = new Date("2026-12-01T00:00:00+07:00");
  const end = new Date("2026-12-07T23:59:59+07:00");
  const previousRange = {
    start: new Date("2026-11-24T00:00:00+07:00"),
    end: start,
  };
  const now = new Date("2026-12-07T12:00:00+07:00");

  const technicians = [
    { id: "tech-1", name: "Andi", email: "andi@test.local", isActive: true },
    { id: "tech-2", name: "Budi", email: "budi@test.local", isActive: true },
    { id: "tech-3", name: "Cici", email: "cici@test.local", isActive: false },
    { id: "tech-4", name: "Dedi", email: "dedi@test.local", isActive: true },
  ];

  const assignments = [
    makeAssignment({
      id: "a1",
      technicianId: "tech-1",
      acceptedAt: "2026-12-02T08:00:00+07:00",
      completedAt: "2026-12-02T09:00:00+07:00",
      ticketId: "ticketA",
      ticketNumber: "T-A",
      type: "INSTALASI",
    }),
    makeAssignment({
      id: "a2",
      technicianId: "tech-2",
      acceptedAt: "2026-12-02T08:10:00+07:00",
      completedAt: "2026-12-02T09:00:00+07:00",
      ticketId: "ticketA",
      ticketNumber: "T-A",
      type: "INSTALASI",
    }),
    makeAssignment({
      id: "b1",
      technicianId: "tech-1",
      acceptedAt: "2026-12-03T10:00:00+07:00",
      completedAt: "2026-12-03T12:00:00+07:00",
      ticketId: "ticketB",
      ticketNumber: "T-B",
      type: "INSTALASI",
    }),
    makeAssignment({
      id: "c1",
      technicianId: "tech-3",
      acceptedAt: "2026-12-04T10:00:00+07:00",
      completedAt: "2026-12-04T11:00:00+07:00",
      ticketId: "ticketC",
      ticketNumber: "T-C",
      type: "MAINTENANCE",
    }),
    makeAssignment({
      id: "g1",
      technicianId: "tech-2",
      acceptedAt: "2026-11-30T23:00:00+07:00",
      completedAt: "2026-12-01T01:00:00+07:00",
      ticketId: "ticketG",
      ticketNumber: "T-G",
      type: "LAPORAN_KHUSUS",
    }),
    makeAssignment({
      id: "d1",
      technicianId: "tech-2",
      status: "DIAMBIL",
      acceptedAt: "2026-12-07T10:30:00+07:00",
      completedAt: null,
      ticketId: "ticketD",
      ticketNumber: "T-D",
      type: "MAINTENANCE",
    }),
    makeAssignment({
      id: "e1",
      technicianId: "tech-1",
      status: "DIAMBIL",
      acceptedAt: "2026-12-06T10:00:00+07:00",
      completedAt: null,
      ticketId: "ticketE",
      ticketNumber: "T-E",
      type: "MAINTENANCE",
    }),
    makeAssignment({
      id: "f1",
      technicianId: "tech-1",
      status: "DIAMBIL",
      acceptedAt: "2026-12-07T11:59:00+07:00",
      completedAt: null,
      ticketId: "ticketF",
      ticketNumber: "T-F",
      type: "TERMINASI",
    }),
    makeAssignment({
      id: "x1",
      technicianId: "tech-4",
      status: "DIBATALKAN",
      acceptedAt: "2026-12-05T08:00:00+07:00",
      completedAt: "2026-12-05T09:00:00+07:00",
      ticketId: "ticketX",
      ticketNumber: "T-X",
      type: "TERMINASI",
    }),
  ];

  const activeAssignments = assignments.filter(
    (assignment) => assignment.status === "DIAMBIL"
  );

  const previousCompletedAssignments = [
    makeAssignment({
      id: "p1",
      technicianId: "tech-1",
      acceptedAt: "2026-11-25T08:00:00+07:00",
      completedAt: "2026-11-25T09:00:00+07:00",
      ticketId: "prevA",
      ticketNumber: "P-A",
    }),
    makeAssignment({
      id: "p2",
      technicianId: "tech-1",
      acceptedAt: "2026-11-26T08:00:00+07:00",
      completedAt: "2026-11-26T08:30:00+07:00",
      ticketId: "prevB",
      ticketNumber: "P-B",
    }),
  ];

  const result = buildTechnicianTeamPerformance({
    technicians,
    assignments,
    activeAssignments,
    previousCompletedAssignments,
    range: { start, end, days: 7 },
    previousRange,
    now,
  });

  assert.equal(result.attentionThresholdMinutes, ACTIVE_TASK_ATTENTION_MINUTES);
  assert.equal(result.summary.activeTechnicians, 3);
  assert.equal(result.summary.busyTechnicians, 2);
  assert.equal(result.summary.takenTickets, 6);
  assert.equal(result.summary.completedTickets, 4);
  assert.equal(result.summary.completionRate, 50);
  assert.equal(result.summary.averageDurationMinutes, 82);
  assert.equal(result.summary.activeAssignments, 3);
  assert.equal(result.summary.attentionCount, 1);
  assert.equal(result.summary.previousCompletedTickets, 2);
  assert.equal(result.summary.completedChangePercent, 100);
  assert.equal(result.summary.previousAverageDurationMinutes, 45);
  assert.equal(result.summary.averageDurationChangePercent, 82);

  assert.equal(result.technicians.length, 4);
  const andi = result.technicians.find((row) => row.id === "tech-1");
  assert.equal(andi.taken, 4);
  assert.equal(andi.completed, 2);
  assert.equal(andi.completionRate, 50);
  assert.equal(andi.averageDurationMinutes, 90);
  assert.equal(andi.activeCount, 2);
  assert.equal(andi.attentionCount, 1);
  assert.equal(andi.longestActiveMinutes, 1560);
  assert.deepEqual(andi.topType, {
    type: "INSTALASI",
    label: "Instalasi",
    count: 2,
  });

  const budi = result.technicians.find((row) => row.id === "tech-2");
  assert.equal(budi.taken, 2);
  assert.equal(budi.completed, 2);
  assert.equal(budi.completionRate, 50);
  assert.equal(budi.averageDurationMinutes, 85);
  assert.equal(budi.activeCount, 1);

  const cici = result.technicians.find((row) => row.id === "tech-3");
  assert.equal(cici.isActive, false);
  assert.equal(cici.completed, 1);

  const dedi = result.technicians.find((row) => row.id === "tech-4");
  assert.equal(dedi.taken, 0);
  assert.equal(dedi.completed, 0);
  assert.equal(dedi.activeCount, 0);

  assert.equal(result.attentionAssignments.length, 1);
  assert.equal(result.attentionAssignments[0].ticketNumber, "T-E");
  assert.equal(result.attentionAssignments[0].technicianName, "Andi");
  assert.equal(result.attentionAssignments[0].activeMinutes, 1560);
  assert.equal(result.attentionAssignments[0].isAttention, true);

  assert.equal(
    result.trend.reduce((total, day) => total + day.taken, 0),
    6
  );
  assert.equal(
    result.trend.reduce((total, day) => total + day.done, 0),
    4
  );

  assert.equal(
    result.typeDistribution.find((item) => item.type === "INSTALASI").count,
    2
  );
  assert.equal(
    result.typeDistribution.find((item) => item.type === "MAINTENANCE").count,
    1
  );
  assert.equal(
    result.typeDistribution.find((item) => item.type === "LAPORAN_KHUSUS")
      .count,
    1
  );
  assert.equal(
    result.typeDistribution.find((item) => item.type === "TERMINASI").count,
    0
  );
});

test("detail teknisi menampilkan ringkasan, tugas aktif, dan riwayat selesai", () => {
  const start = new Date("2026-12-01T00:00:00+07:00");
  const end = new Date("2026-12-07T23:59:59+07:00");
  const now = new Date("2026-12-07T12:00:00+07:00");

  const assignments = [
    makeAssignment({
      id: "a1",
      technicianId: "tech-1",
      acceptedAt: "2026-12-02T08:00:00+07:00",
      completedAt: "2026-12-02T09:00:00+07:00",
      ticketId: "ticketA",
      ticketNumber: "T-A",
      type: "INSTALASI",
    }),
    makeAssignment({
      id: "b1",
      technicianId: "tech-1",
      acceptedAt: "2026-12-03T10:00:00+07:00",
      completedAt: "2026-12-03T12:00:00+07:00",
      ticketId: "ticketB",
      ticketNumber: "T-B",
      type: "MAINTENANCE",
    }),
  ];
  const activeAssignments = [
    makeAssignment({
      id: "e1",
      technicianId: "tech-1",
      status: "DIAMBIL",
      acceptedAt: "2026-12-06T10:00:00+07:00",
      completedAt: null,
      ticketId: "ticketE",
      ticketNumber: "T-E",
      type: "MAINTENANCE",
    }),
    makeAssignment({
      id: "f1",
      technicianId: "tech-1",
      status: "DIAMBIL",
      acceptedAt: "2026-12-07T11:00:00+07:00",
      completedAt: null,
      ticketId: "ticketF",
      ticketNumber: "T-F",
      type: "TERMINASI",
    }),
  ];

  const result = buildTechnicianPerformanceDetail({
    technician: {
      id: "tech-1",
      name: "Andi",
      email: "andi@test.local",
      isActive: true,
    },
    assignments,
    activeAssignments,
    range: { start, end, days: 7 },
    now,
  });

  assert.equal(result.technician.name, "Andi");
  assert.equal(result.summary.taken, 2);
  assert.equal(result.summary.completed, 2);
  assert.equal(result.summary.completionRate, 100);
  assert.equal(result.summary.averageDurationMinutes, 90);
  assert.equal(result.summary.activeCount, 2);
  assert.equal(result.summary.attentionCount, 1);
  assert.equal(result.summary.longestActiveMinutes, 1560);
  assert.equal(result.recentCompleted[0].ticketNumber, "T-B");
  assert.equal(result.recentCompleted[1].ticketNumber, "T-A");
  assert.equal(result.activeAssignments[0].ticketNumber, "T-E");
  assert.equal(result.activeAssignments[0].isAttention, true);
  assert.equal(result.activeAssignments[1].isAttention, false);
});
