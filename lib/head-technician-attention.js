// Logika panel "Perlu Perhatian" untuk dashboard Kepala Teknisi (pantau saja).
// Ambang dibuat eksplisit di sini agar mudah ditinjau/diubah.

export const ATTENTION_THRESHOLDS = {
  // Tiket BARU yang sudah ditugaskan (DITUGASKAN) tapi belum diambil
  // teknisi (DIAMBIL) selama sekian jam sejak ditugaskan.
  // Catatan: tiket BARU tanpa teknisi TIDAK memakai ambang — semua yang
  // mengantre langsung dipantau Kepala Teknisi, terlama di atas.
  ASSIGNED_NOT_TAKEN_HOURS: 24,
  // Tiket PROSES yang tanggal tiketnya sudah berlalu sekian jam.
  STALE_IN_PROGRESS_HOURS: 72,
  // Jumlah penugasan aktif (DITUGASKAN + DIAMBIL) yang dianggap overload.
  OVERLOAD_ASSIGNMENTS: 5,
};

const HOUR_MS = 60 * 60 * 1000;
const MAX_ITEMS_PER_COLUMN = 5;

function ageHours(dateValue, now) {
  const time = new Date(dateValue).getTime();
  if (!Number.isFinite(time)) return 0;
  return Math.max(0, Math.floor((now.getTime() - time) / HOUR_MS));
}

function hasActiveAssignment(ticket) {
  return (ticket.assignments || []).some(
    (a) => a.status === "DITUGASKAN" || a.status === "DIAMBIL"
  );
}

function oldestAssignment(ticket, status) {
  const candidates = (ticket.assignments || [])
    .filter((a) => a.status === status && a.assignedAt)
    .sort((a, b) => new Date(a.assignedAt) - new Date(b.assignedAt));
  return candidates[0] || null;
}

function toTicketItem(ticket, now, ageDateValue) {
  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    type: ticket.type,
    status: ticket.status,
    customerName: ticket.customerName,
    technicians: (ticket.assignments || [])
      .filter((a) => a.status !== "DIBATALKAN")
      .map((a) => a.technician?.name)
      .filter(Boolean),
    ageHours: ageHours(ageDateValue, now),
  };
}

/**
 * tickets: [{ id, ticketNumber, type, status, customerName, createdAt, ticketDate,
 *             assignments: [{ status, assignedAt, technician: { name } }] }]
 * technicianWorkload: [{ id, name, email, activeAssignments, inProgressCount }]
 *
 * Setiap kolom mengembalikan maksimal MAX_ITEMS_PER_COLUMN item untuk
 * tampilan, sedangkan `counts` berisi jumlah asli sebelum dipotong dan
 * `total` adalah jumlah asli seluruh kolom.
 */
export function buildAttentionItems({
  tickets = [],
  technicianWorkload = [],
  now = new Date(),
  limit = MAX_ITEMS_PER_COLUMN,
}) {
  const takeLimit = (list) =>
    Number.isInteger(limit) && limit >= 0 ? list.slice(0, limit) : list;
  const unassignedAll = tickets
    .filter((t) => t.status === "BARU" && !hasActiveAssignment(t))
    .map((t) => toTicketItem(t, now, t.createdAt))
    .sort((a, b) => b.ageHours - a.ageHours);

  const assignedNotTakenAll = tickets
    .filter((t) => {
      if (t.status !== "BARU") return false;
      // Sudah diambil teknisi lain -> bukan kasus ini (harusnya PROSES).
      if ((t.assignments || []).some((a) => a.status === "DIAMBIL")) return false;
      const oldest = oldestAssignment(t, "DITUGASKAN");
      return (
        oldest &&
        ageHours(oldest.assignedAt, now) >=
          ATTENTION_THRESHOLDS.ASSIGNED_NOT_TAKEN_HOURS
      );
    })
    .map((t) => {
      const oldest = oldestAssignment(t, "DITUGASKAN");
      return toTicketItem(t, now, oldest.assignedAt);
    })
    .sort((a, b) => b.ageHours - a.ageHours);

  const staleAll = tickets
    .filter(
      (t) =>
        (t.status === "PROSES" || t.status === "DITOLAK") &&
        ageHours(t.ticketDate, now) >= ATTENTION_THRESHOLDS.STALE_IN_PROGRESS_HOURS
    )
    .map((t) => toTicketItem(t, now, t.ticketDate))
    .sort((a, b) => b.ageHours - a.ageHours);

  const overloadedAll = technicianWorkload
    .filter((tech) => tech.activeAssignments >= ATTENTION_THRESHOLDS.OVERLOAD_ASSIGNMENTS)
    .sort((a, b) => b.activeAssignments - a.activeAssignments);

  const counts = {
    unassignedNew: unassignedAll.length,
    assignedNotTaken: assignedNotTakenAll.length,
    staleInProgress: staleAll.length,
    overloadedTechnicians: overloadedAll.length,
  };

  return {
    unassignedNew: takeLimit(unassignedAll),
    assignedNotTaken: takeLimit(assignedNotTakenAll),
    staleInProgress: takeLimit(staleAll),
    overloadedTechnicians: takeLimit(overloadedAll),
    counts,
    total:
      counts.unassignedNew +
      counts.assignedNotTaken +
      counts.staleInProgress +
      counts.overloadedTechnicians,
  };
}
