import assert from "node:assert/strict";
import test from "node:test";
import {
  WORKLOAD_TREND_DAYS,
  buildWorkloadTrend,
  isAssignmentActive,
} from "@/lib/head-technician-workload-trend";

const NOW = new Date("2026-12-17T12:00:00+07:00");

test("isAssignmentActive hanya mengenal DITUGASKAN dan DIAMBIL", () => {
  assert.equal(isAssignmentActive({ status: "DITUGASKAN" }), true);
  assert.equal(isAssignmentActive({ status: "DIAMBIL" }), true);
  assert.equal(isAssignmentActive({ status: "SELESAI" }), false);
  assert.equal(isAssignmentActive({ status: "DIBATALKAN" }), false);
  assert.equal(isAssignmentActive(null), false);
  assert.equal(isAssignmentActive(undefined), false);
});

test("tren beban menghitung penugasan aktif mulai per hari (kumulatif)", () => {
  const assignments = [
    {
      id: "a",
      status: "DIAMBIL",
      acceptedAt: new Date("2026-12-15T09:00:00Z"),
    },
    {
      id: "b",
      status: "SELESAI",
      acceptedAt: new Date("2026-12-12T09:00:00Z"),
      completedAt: new Date("2026-12-13T09:00:00Z"),
    },
    {
      id: "c",
      status: "DITUGASKAN",
      assignedAt: new Date("2026-12-16T10:00:00Z"),
    },
    {
      id: "d",
      status: "DITUGASKAN",
      assignedAt: new Date("2026-12-19T10:00:00Z"),
    },
  ];

  const trend = buildWorkloadTrend({ assignments, days: 7, now: NOW });

  assert.equal(trend.length, 7);
  assert.deepEqual(
    trend.map((day) => [day.key, day.active]),
    [
      ["2026-12-11", 0],
      ["2026-12-12", 0],
      ["2026-12-13", 0],
      ["2026-12-14", 0],
      ["2026-12-15", 1],
      ["2026-12-16", 2],
      ["2026-12-17", 2],
    ]
  );
  for (const day of trend) {
    assert.equal(typeof day.label, "string");
    assert.ok(day.label.length > 0);
  }
});

test("days membatasi jumlah bucket", () => {
  const trend = buildWorkloadTrend({
    assignments: [],
    days: 3,
    now: NOW,
  });
  assert.equal(trend.length, 3);
  assert.deepEqual(trend.map((day) => day.key), [
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
  ]);
});

test("default hari adalah WORKLOAD_TREND_DAYS", () => {
  const trend = buildWorkloadTrend({ assignments: [] });
  assert.equal(trend.length, WORKLOAD_TREND_DAYS);
});
