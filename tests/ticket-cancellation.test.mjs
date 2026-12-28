import test from "node:test";
import assert from "node:assert/strict";
import {
  canCancelTicket,
  isCancellableTicketStatus,
  validateCancelReason,
} from "../lib/ticket-cancellation.js";
import { PERMISSIONS, ROLES } from "../lib/rbac-constants.js";

test("canCancelTicket hanya mengizinkan SUPER_ADMIN dan HELPDESK berizin", () => {
  assert.equal(
    canCancelTicket({ roleName: ROLES.SUPER_ADMIN, permissions: [] }),
    true
  );
  assert.equal(
    canCancelTicket({
      roleName: ROLES.HELPDESK,
      permissions: [PERMISSIONS.TICKETS_VERIFY],
    }),
    true
  );
  assert.equal(
    canCancelTicket({
      roleName: ROLES.HELPDESK,
      permissions: [PERMISSIONS.TICKETS_UPDATE],
    }),
    true
  );
  assert.equal(
    canCancelTicket({ roleName: ROLES.HELPDESK, permissions: [] }),
    false
  );
  assert.equal(
    canCancelTicket({
      roleName: ROLES.TEKNISI,
      permissions: [PERMISSIONS.TICKETS_UPDATE],
    }),
    false
  );
  assert.equal(canCancelTicket(null), false);
});

test("validateCancelReason menolak alasan kosong/spasi dan menerima alasan valid", () => {
  assert.equal(validateCancelReason("").valid, false);
  assert.equal(validateCancelReason("    ").valid, false);
  assert.equal(validateCancelReason("ab").valid, false);
  const ok = validateCancelReason("  Pelanggan membatalkan permintaan  ");
  assert.equal(ok.valid, true);
  assert.equal(ok.value, "Pelanggan membatalkan permintaan");
});

test("isCancellableTicketStatus memblokir DONE dan DIBATALKAN", () => {
  assert.equal(isCancellableTicketStatus("BARU"), true);
  assert.equal(isCancellableTicketStatus("PROSES"), true);
  assert.equal(isCancellableTicketStatus("MENUNGGU_VERIFIKASI"), true);
  assert.equal(isCancellableTicketStatus("DITOLAK"), true);
  assert.equal(isCancellableTicketStatus("DONE"), false);
  assert.equal(isCancellableTicketStatus("DIBATALKAN"), false);
});
