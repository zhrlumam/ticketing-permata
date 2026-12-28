import { PERMISSIONS, ROLES } from "./rbac-constants.js";
import { TICKET_CANCELLED_STATUS, TICKET_CLOSED_STATUS } from "./ticket-constants.js";

/**
 * Hanya HELPDESK (dengan permission verifikasi/update tiket) atau SUPER_ADMIN
 * yang boleh membatalkan tiket. Teknisi dan role lain tidak boleh.
 */
export function canCancelTicket(user) {
  if (!user) return false;
  if (user.roleName === ROLES.SUPER_ADMIN) return true;
  if (user.roleName !== ROLES.HELPDESK) return false;
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return (
    perms.includes(PERMISSIONS.TICKETS_VERIFY) ||
    perms.includes(PERMISSIONS.TICKETS_UPDATE)
  );
}

export function isCancellableTicketStatus(status) {
  if (!status) return false;
  return status !== TICKET_CANCELLED_STATUS && status !== TICKET_CLOSED_STATUS;
}

export function validateCancelReason(reason) {
  const trimmed = typeof reason === "string" ? reason.trim() : "";
  if (!trimmed) {
    return {
      valid: false,
      message: "Alasan pembatalan wajib diisi.",
    };
  }
  if (trimmed.length < 3) {
    return {
      valid: false,
      message: "Alasan pembatalan minimal 3 karakter.",
    };
  }
  if (trimmed.length > 500) {
    return {
      valid: false,
      message: "Alasan pembatalan maksimal 500 karakter.",
    };
  }
  return { valid: true, value: trimmed };
}
