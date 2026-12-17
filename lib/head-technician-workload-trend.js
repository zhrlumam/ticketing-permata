// Tren beban teknisi untuk dashboard Kepala Teknisi.
// Beban pada hari ke-i = penugasan yang status aktif
// (DITUGASKAN / DIAMBIL) dan mulai (acceptedAt, fallback assignedAt)
// sebelum atau pada akhir hari ke-i.

import { getJakartaDayStart, getJakartaDateInputValue } from "@/lib/ticket-period";

export const WORKLOAD_TREND_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
});

export function isAssignmentActive(assignment) {
  return Boolean(
    assignment &&
      (assignment.status === "DITUGASKAN" || assignment.status === "DIAMBIL")
  );
}

function assignmentStartAt(assignment) {
  if (!assignment) return null;
  if (assignment.acceptedAt) return assignment.acceptedAt;
  if (assignment.assignedAt) return assignment.assignedAt;
  return null;
}

/**
 * assignments: [{ status, acceptedAt?, assignedAt? }]
 * days: jumlah hari (default 7). Hari-hari terakhir `days` berakhir
 * di hari ini (batas Jakarta).
 *
 * Setiap bucket: { key: "YYYY-MM-DD", label: "dd MMM", active: jumlah
 * penugasan aktif yang mulai sebelum atau pada akhir hari itu }.
 */
export function buildWorkloadTrend({ assignments = [], days = WORKLOAD_TREND_DAYS, now = new Date() }) {
  const windowStart = getJakartaDayStart(now);

  const buckets = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dayStart = new Date(windowStart.getTime() - offset * DAY_MS);
    const dayEnd = new Date(dayStart.getTime() + DAY_MS);

    let active = 0;
    for (const assignment of assignments) {
      if (!isAssignmentActive(assignment)) continue;
      const startAt = assignmentStartAt(assignment);
      if (startAt && startAt.getTime() <= dayEnd.getTime()) {
        active += 1;
      }
    }

    buckets.push({
      key: getJakartaDateInputValue(dayStart),
      label: DAY_LABEL_FORMATTER.format(dayStart),
      active,
    });
  }

  return buckets;
}
