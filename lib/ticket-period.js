const TIME_ZONE = "Asia/Jakarta";
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const PERIOD_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function pad2(value) {
  return String(value).padStart(2, "0");
}

export function getJakartaDateParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);

  return { year, month, day };
}

/**
 * Periode operasional: tanggal 20 bulan ini s/d tanggal 19 bulan berikutnya.
 * Key periode memakai bulan akhir, contoh 20 Des 2026 - 19 Jan 2027 => "2027-01".
 */
export function getPeriodKey(date = new Date()) {
  const { year, month, day } = getJakartaDateParts(date);

  if (day >= 20) {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    return `${nextYear}-${pad2(nextMonth)}`;
  }

  return `${year}-${pad2(month)}`;
}

export function getCurrentPeriodKey() {
  return getPeriodKey(new Date());
}

export function isValidPeriodKey(value) {
  return typeof value === "string" && PERIOD_KEY_PATTERN.test(value);
}

export function getPeriodLabel(periodKey) {
  if (!isValidPeriodKey(periodKey)) return periodKey;

  const [year, month] = periodKey.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function getPeriodRange(periodKey) {
  if (!isValidPeriodKey(periodKey)) {
    throw new Error("Format periode tidak valid.");
  }

  const [year, month] = periodKey.split("-").map(Number);

  // start = tanggal 20 bulan sebelumnya, 00:00 Asia/Jakarta
  const start = new Date(
    Date.UTC(year, month - 2, 20, 0, 0, 0) - JAKARTA_OFFSET_MS
  );

  // end (exclusive) = tanggal 20 bulan periode, 00:00 Asia/Jakarta
  const end = new Date(
    Date.UTC(year, month - 1, 20, 0, 0, 0) - JAKARTA_OFFSET_MS
  );

  return { start, end };
}

export function getJakartaDateInputValue(date = new Date()) {
  const { year, month, day } = getJakartaDateParts(date);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function getJakartaDayStart(date = new Date()) {
  const { year, month, day } = getJakartaDateParts(date);
  return new Date(
    Date.UTC(year, month - 1, day, 0, 0, 0) - JAKARTA_OFFSET_MS
  );
}

export function parseJakartaDateInput(value) {
  if (typeof value !== "string") return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const parsed = new Date(
    Date.UTC(year, month - 1, day, 0, 0, 0) - JAKARTA_OFFSET_MS
  );

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
