/**
 * Validasi input Pending Ticket dan helper perhitungan durasi efektif
 * (tidak menghitung waktu pending).
 */

export const MAX_PENDING_REASON_LENGTH = 500;

export function validatePendingInput({
  reason,
  pendingUntil,
  now = new Date(),
} = {}) {
  const trimmed = typeof reason === "string" ? reason.trim() : "";
  if (!trimmed) {
    return { valid: false, message: "Alasan pending wajib diisi." };
  }
  if (trimmed.length < 3) {
    return {
      valid: false,
      message: "Alasan pending minimal 3 karakter.",
    };
  }
  if (trimmed.length > MAX_PENDING_REASON_LENGTH) {
    return {
      valid: false,
      message: `Alasan pending maksimal ${MAX_PENDING_REASON_LENGTH} karakter.`,
    };
  }

  let until = null;
  const hasUntil =
    pendingUntil !== undefined &&
    pendingUntil !== null &&
    String(pendingUntil).trim() !== "";
  if (hasUntil) {
    const parsed =
      pendingUntil instanceof Date
        ? pendingUntil
        : new Date(pendingUntil);
    if (Number.isNaN(parsed.getTime())) {
      return {
        valid: false,
        message: "Format jadwal lanjut tidak valid.",
      };
    }
    if (parsed.getTime() <= now.getTime()) {
      return {
        valid: false,
        message: "Jadwal lanjut harus di masa depan.",
      };
    }
    until = parsed;
  }

  return {
    valid: true,
    value: {
      reason: trimmed,
      pendingUntil: until,
    },
  };
}

/**
 * Durasi efektif pengerjaan dalam milidetik:
 * (completedAt - acceptedAt) - total waktu pending.
 */
export function calculateEffectiveDurationMs({
  acceptedAt,
  completedAt,
  pendingTotalSeconds = 0,
} = {}) {
  if (!acceptedAt || !completedAt) return 0;
  const start =
    acceptedAt instanceof Date ? acceptedAt : new Date(acceptedAt);
  const end =
    completedAt instanceof Date ? completedAt : new Date(completedAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 0;
  }
  const rawMs = Math.max(0, end.getTime() - start.getTime());
  const pendingMs = Math.max(0, Number(pendingTotalSeconds) || 0) * 1000;
  return Math.max(0, rawMs - pendingMs);
}

export function calculateEffectiveDurationMinutes(params) {
  return Math.max(
    0,
    Math.round(calculateEffectiveDurationMs(params) / 60000)
  );
}
