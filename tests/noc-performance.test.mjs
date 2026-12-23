import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  PERMISSIONS,
  ROLE_PERMISSIONS_MAP,
  ROLES,
} from "@/lib/rbac-constants";
import { buildNocTeamPerformance } from "@/lib/noc-performance-data";
import { buildPreviousPerformancePeriodRange } from "@/lib/performance-period";

test.after(async () => {
  await prisma.$disconnect();
});

function makeReport({
  id,
  createdAt,
  updatedAt = createdAt,
  revisionNote = null,
}) {
  return {
    id,
    workDescription: `Pekerjaan ${id}`,
    ipAddresses: [],
    devices: [],
    revisionNote,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt),
  };
}

function makeActivity({
  id,
  createdById,
  activityDate,
  status = "BERLANGSUNG",
  reports = [],
  createdAt,
  title = `Kegiatan ${id}`,
}) {
  return {
    id,
    activityDate,
    title,
    location: "Lokasi Uji",
    description: null,
    status,
    createdById,
    createdAt: new Date(
      createdAt || `${activityDate}T08:00:00+07:00`
    ),
    createdBy: {
      id: createdById,
      name: createdById === "noc-1" ? "Nadia" : "Bima",
    },
    reports,
  };
}

test("permission performa NOC tahap awal hanya untuk SUPER ADMIN", () => {
  assert.equal(PERMISSIONS.NOC_PERFORMANCE_VIEW, "noc.performance.view");
  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN].includes(
      PERMISSIONS.NOC_PERFORMANCE_VIEW
    )
  );
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.NOC].includes(PERMISSIONS.NOC_PERFORMANCE_VIEW),
    false
  );
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.TEKNISI].includes(
      PERMISSIONS.NOC_PERFORMANCE_VIEW
    ),
    false
  );
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.HELPDESK].includes(
      PERMISSIONS.NOC_PERFORMANCE_VIEW
    ),
    false
  );
});

test("kinerja tim NOC mengambil data dari kegiatan dan pekerjaan Aktivitas", () => {
  const range = {
    start: new Date("2026-12-01T00:00:00+07:00"),
    end: new Date("2026-12-07T23:59:59+07:00"),
    days: 7,
  };
  const previousRange = buildPreviousPerformancePeriodRange(range);

  const nocUsers = [
    { id: "noc-1", name: "Nadia", email: "nadia@example.com", isActive: true },
    { id: "noc-2", name: "Bima", email: "bima@example.com", isActive: true },
  ];

  const activities = [
    makeActivity({
      id: "a1",
      createdById: "noc-1",
      activityDate: "2026-12-02",
      status: "SELESAI",
      reports: [
        makeReport({
          id: "r1",
          createdAt: "2026-12-02T08:10:00+07:00",
        }),
        makeReport({
          id: "r2",
          createdAt: "2026-12-02T08:20:00+07:00",
          updatedAt: "2026-12-02T09:00:00+07:00",
        }),
        makeReport({
          id: "r3",
          createdAt: "2026-12-02T08:30:00+07:00",
          revisionNote: "Koreksi IP Address",
        }),
      ],
    }),
    makeActivity({
      id: "a2",
      createdById: "noc-2",
      activityDate: "2026-12-03",
      status: "BERLANGSUNG",
      reports: [
        makeReport({
          id: "r4",
          createdAt: "2026-12-03T10:00:00+07:00",
        }),
      ],
    }),
    makeActivity({
      id: "a3",
      createdById: "noc-1",
      activityDate: "2026-12-05",
      status: "SELESAI",
      reports: [
        makeReport({
          id: "r5",
          createdAt: "2026-12-05T09:00:00+07:00",
          revisionNote: "Perbaikan konfigurasi VLAN",
        }),
        makeReport({
          id: "r6",
          createdAt: "2026-12-05T11:00:00+07:00",
        }),
      ],
    }),
    makeActivity({
      id: "a4",
      createdById: "noc-2",
      activityDate: "2026-12-07",
      status: "BERLANGSUNG",
      reports: [],
    }),
  ];

  const previousActivities = [
    makeActivity({
      id: "p1",
      createdById: "noc-1",
      activityDate: "2026-11-28",
      status: "SELESAI",
      reports: [
        makeReport({
          id: "pr1",
          createdAt: "2026-11-28T08:00:00+07:00",
        }),
        makeReport({
          id: "pr2",
          createdAt: "2026-11-28T09:00:00+07:00",
        }),
      ],
    }),
    makeActivity({
      id: "p2",
      createdById: "noc-2",
      activityDate: "2026-11-29",
      status: "BERLANGSUNG",
      reports: [
        makeReport({
          id: "pr3",
          createdAt: "2026-11-29T08:00:00+07:00",
        }),
      ],
    }),
  ];

  const result = buildNocTeamPerformance({
    nocUsers,
    activities,
    previousActivities,
    range,
    previousRange,
  });

  assert.equal(result.summary.activeNoc, 2);
  assert.equal(result.summary.reportingNoc, 2);
  assert.equal(result.summary.totalActivities, 4);
  assert.equal(result.summary.completedActivities, 2);
  assert.equal(result.summary.activeActivities, 2);
  assert.equal(result.summary.completionRate, 50);
  assert.equal(result.summary.totalWorks, 6);
  assert.equal(result.summary.averageWorksPerActivity, 1.5);
  assert.equal(result.summary.revisedWorks, 3);
  assert.equal(result.summary.previousCompletedActivities, 1);
  assert.equal(result.summary.completedChangePercent, 100);
  assert.equal(result.summary.previousTotalWorks, 3);
  assert.equal(result.summary.worksChangePercent, 100);

  const day2 = result.trend.find((bucket) => bucket.key === "2026-12-02");
  assert.equal(day2.activities, 1);
  assert.equal(day2.works, 3);

  const selesai = result.statusDistribution.find(
    (item) => item.type === "SELESAI"
  );
  const berlangsung = result.statusDistribution.find(
    (item) => item.type === "BERLANGSUNG"
  );
  assert.equal(selesai.count, 2);
  assert.equal(berlangsung.count, 2);

  const nadia = result.nocUsers.find((row) => row.id === "noc-1");
  const bima = result.nocUsers.find((row) => row.id === "noc-2");
  assert.equal(nadia.activities, 2);
  assert.equal(nadia.activeActivities, 0);
  assert.equal(nadia.completedActivities, 2);
  assert.equal(nadia.completionRate, 100);
  assert.equal(nadia.works, 5);
  assert.equal(nadia.averageWorksPerActivity, 2.5);
  assert.equal(nadia.revisedWorks, 3);
  assert.equal(nadia.lastActivityDate, "2026-12-05");

  assert.equal(bima.activities, 2);
  assert.equal(bima.activeActivities, 2);
  assert.equal(bima.completedActivities, 0);
  assert.equal(bima.works, 1);
  assert.equal(bima.averageWorksPerActivity, 0.5);
  assert.equal(bima.revisedWorks, 0);
  assert.equal(bima.lastActivityDate, "2026-12-07");

  assert.equal(result.nocUsers[0].id, "noc-1");
  assert.equal(result.activeActivities.length, 2);
  assert.equal(result.activeActivities[0].id, "a4");
  assert.equal(result.recentWorks.length, 6);
  assert.equal(result.recentWorks[0].id, "r6");
  assert.equal(result.recentWorks[0].activityTitle, "Kegiatan a3");
});

test("performa tiket NOC dihitung dari penugasan tiket akun NOC dan digabung di data performa NOC", () => {
  const range = {
    start: new Date("2026-12-01T00:00:00+07:00"),
    end: new Date("2026-12-07T23:59:59+07:00"),
    days: 7,
  };
  const previousRange = buildPreviousPerformancePeriodRange(range);
  const nocUsers = [
    { id: "noc-1", name: "Nadia", email: "nadia@example.com", isActive: true },
    { id: "noc-2", name: "Bima", email: "bima@example.com", isActive: true },
  ];
  const makeAssignment = ({
    id,
    technicianId,
    status,
    acceptedAt,
    completedAt = null,
    type,
  }) => ({
    id,
    technicianId,
    status,
    acceptedAt: new Date(acceptedAt),
    completedAt: completedAt ? new Date(completedAt) : null,
    ticket: {
      id: `ticket-${id}`,
      ticketNumber: `T-${id}`,
      type,
    },
  });

  const ticketAssignments = [
    makeAssignment({
      id: "a1",
      technicianId: "noc-1",
      status: "SELESAI",
      acceptedAt: "2026-12-02T08:00:00+07:00",
      completedAt: "2026-12-02T09:00:00+07:00",
      type: "MAINTENANCE",
    }),
    makeAssignment({
      id: "a2",
      technicianId: "noc-1",
      status: "DIAMBIL",
      acceptedAt: "2026-12-06T10:00:00+07:00",
      type: "INSTALASI",
    }),
    makeAssignment({
      id: "a3",
      technicianId: "noc-2",
      status: "SELESAI",
      acceptedAt: "2026-12-03T10:00:00+07:00",
      completedAt: "2026-12-03T12:30:00+07:00",
      type: "LAPORAN_KHUSUS",
    }),
    makeAssignment({
      id: "a4",
      technicianId: "noc-1",
      status: "DIBATALKAN",
      acceptedAt: "2026-12-04T10:00:00+07:00",
      completedAt: "2026-12-04T11:00:00+07:00",
      type: "TERMINASI",
    }),
  ];

  const result = buildNocTeamPerformance({
    nocUsers,
    activities: [],
    previousActivities: [],
    ticketAssignments,
    range,
    previousRange,
  });

  assert.deepEqual(result.ticketSummary, {
    taken: 3,
    completed: 2,
    active: 1,
    completionRate: 67,
    averageDurationMinutes: 105,
  });
  assert.equal(
    result.ticketTrend.reduce((total, day) => total + day.ticketsTaken, 0),
    3
  );
  assert.equal(
    result.ticketTrend.reduce((total, day) => total + day.ticketsCompleted, 0),
    2
  );
  assert.equal(
    result.ticketTypeDistribution.find((item) => item.type === "MAINTENANCE")
      .count,
    1
  );
  assert.equal(
    result.ticketTypeDistribution.find((item) => item.type === "INSTALASI")
      .count,
    1
  );
  const nadia = result.nocUsers.find((row) => row.id === "noc-1");
  const bima = result.nocUsers.find((row) => row.id === "noc-2");
  assert.equal(nadia.ticketsTaken, 2);
  assert.equal(nadia.ticketsCompleted, 1);
  assert.equal(nadia.ticketsActive, 1);
  assert.equal(nadia.ticketCompletionRate, 50);
  assert.equal(nadia.averageTicketDurationMinutes, 60);
  assert.equal(bima.ticketsTaken, 1);
  assert.equal(bima.ticketsCompleted, 1);
  assert.equal(bima.ticketsActive, 0);
  assert.equal(bima.ticketCompletionRate, 100);
});

test("tim NOC tanpa data Aktivitas mengembalikan ringkasan nol", () => {
  const range = {
    start: new Date("2026-12-01T00:00:00+07:00"),
    end: new Date("2026-12-07T23:59:59+07:00"),
    days: 7,
  };
  const previousRange = buildPreviousPerformancePeriodRange(range);

  const result = buildNocTeamPerformance({
    nocUsers: [],
    activities: [],
    previousActivities: [],
    range,
    previousRange,
  });

  assert.equal(result.summary.activeNoc, 0);
  assert.equal(result.summary.reportingNoc, 0);
  assert.equal(result.summary.totalActivities, 0);
  assert.equal(result.summary.completionRate, 0);
  assert.equal(result.summary.totalWorks, 0);
  assert.equal(result.summary.averageWorksPerActivity, 0);
  assert.equal(result.nocUsers.length, 0);
  assert.equal(result.activeActivities.length, 0);
  assert.equal(result.recentWorks.length, 0);
  assert.deepEqual(
    result.statusDistribution.map((item) => item.count),
    [0, 0]
  );
});
