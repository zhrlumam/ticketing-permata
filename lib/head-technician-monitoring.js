// Logika murni monitoring tiket Kepala Teknisi (pantau saja):
// ringkasan 6 indikator + filter daftar monitoring.
// Dipisah dari query Prisma agar dapat diuji tanpa database.

export const HANDOVER_ACTION = "SERAH_TERIMA_TIKET";
export const MONITORING_STATUSES = [
  "BARU",
  "PROSES",
  "PENDING",
  "MENUNGGU_VERIFIKASI",
  "DITOLAK",
  "DONE",
];

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Sanitasi parameter filter dari query string dashboard.
 * Nilai status di luar BARU/PROSES/DONE dan id non-UUID diabaikan
 * (diperlakukan sebagai "semua") agar tidak bocor ke query Prisma.
 */
export function parseMonitoringFilters(raw = {}) {
  const status = String(firstValue(raw.status) || "").toUpperCase();
  const technicianId = String(firstValue(raw.technicianId) || "");
  const areaId = String(firstValue(raw.areaId) || "");
  const handover = String(firstValue(raw.handover) || "");

  return {
    status: MONITORING_STATUSES.includes(status) ? status : "all",
    technicianId: UUID_PATTERN.test(technicianId) ? technicianId : "all",
    areaId: UUID_PATTERN.test(areaId) ? areaId : "all",
    handoverOnly: handover === "1" || handover.toLowerCase() === "true",
  };
}

/**
 * Where Prisma untuk daftar monitoring. Area tiket diambil dari
 * detail instalasi (areaId) atau area pelanggan, sama seperti
 * sumber area pada detail tiket.
 */
export function buildMonitoringWhere(filters = {}) {
  const and = [];

  if (filters.status && filters.status !== "all") {
    and.push({ status: filters.status });
  }
  if (filters.technicianId && filters.technicianId !== "all") {
    and.push({
      assignments: {
        some: {
          technicianId: filters.technicianId,
          status: { not: "DIBATALKAN" },
        },
      },
    });
  }
  if (filters.areaId && filters.areaId !== "all") {
    and.push({
      OR: [
        { installation: { is: { areaId: filters.areaId } } },
        { customer: { is: { areaId: filters.areaId } } },
      ],
    });
  }
  if (filters.handoverOnly) {
    and.push({ activities: { some: { action: HANDOVER_ACTION } } });
  }

  return and.length > 0 ? { AND: and } : {};
}

/**
 * Ringkasan untuk 6 kartu dashboard Kepala Teknisi.
 * "Terlambat / belum ditangani" = tiket BARU tanpa teknisi +
 * tiket BARU ditugaskan >= ambang belum diambil + PROSES macet,
 * mengikuti definisi panel Perlu Perhatian (tanpa beban teknisi).
 */
export function buildMonitoringSummary({ ticketStats, attention, handoverCount } = {}) {
  const counts = attention?.counts || {};
  const lateOrUnhandled =
    (counts.unassignedNew ?? attention?.unassignedNew?.length ?? 0) +
    (counts.assignedNotTaken ?? attention?.assignedNotTaken?.length ?? 0) +
    (counts.staleInProgress ?? attention?.staleInProgress?.length ?? 0);

  return {
    total: ticketStats?.total ?? 0,
    belumDikerjakan: ticketStats?.baru ?? 0,
    proses: ticketStats?.proses ?? 0,
    menungguVerifikasi: ticketStats?.menungguVerifikasi ?? 0,
    done: ticketStats?.done ?? 0,
    handover: handoverCount ?? 0,
    lateOrUnhandled,
  };
}

/** Nama area tiket dari detail instalasi, bila tidak ada dari pelanggan. */
export function getTicketAreaName(ticket) {
  return (
    ticket?.installation?.area?.name ||
    ticket?.customer?.area?.name ||
    null
  );
}

/** PIC aktif tiket (penugasan DITUGASKAN/DIAMBIL), urut nama. */
export function getActivePicNames(ticket) {
  const names = (ticket?.assignments || [])
    .filter(
      (a) =>
        a.status === "DITUGASKAN" ||
        a.status === "DIAMBIL" ||
        a.status === "PENDING"
    )
    .map((a) => a.technician?.name)
    .filter(Boolean);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}
