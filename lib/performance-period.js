import {
  getJakartaDateParts,
  getJakartaDayStart,
} from "@/lib/ticket-period";

export const PERFORMANCE_PERIODS = [
  { value: "7d", label: "7 Hari", days: 7 },
  { value: "30d", label: "30 Hari", days: 30 },
  { value: "90d", label: "90 Hari", days: 90 },
  { value: "month", label: "Bulan Ini", days: null },
];

export function normalizePerformancePeriod(value) {
  return PERFORMANCE_PERIODS.some((period) => period.value === value)
    ? value
    : "30d";
}

export function buildPerformancePeriodRange(period, now = new Date()) {
  const todayStart = getJakartaDayStart(now);

  if (period === "month") {
    const { year, month } = getJakartaDateParts(now);
    const start = new Date(
      Date.UTC(year, month - 1, 1) - 7 * 60 * 60 * 1000
    );
    const days =
      Math.floor((todayStart.getTime() - start.getTime()) / 86400000) + 1;
    return { start, end: now, days };
  }

  const option =
    PERFORMANCE_PERIODS.find((item) => item.value === period) ||
    PERFORMANCE_PERIODS[1];
  const days = option.days || 30;
  const start = new Date(
    todayStart.getTime() - (days - 1) * 86400000
  );

  return { start, end: now, days };
}

/**
 * Rentang pembanding dengan durasi sama tepat sebelum periode berjalan.
 * Dipakai untuk indikator perubahan performa dibanding periode sebelumnya.
 */
export function buildPreviousPerformancePeriodRange({ start, end }) {
  const duration = Math.max(0, end.getTime() - start.getTime());
  const previousEnd = new Date(start.getTime());
  const previousStart = new Date(previousEnd.getTime() - duration);
  return { start: previousStart, end: previousEnd };
}
