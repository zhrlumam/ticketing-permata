import { ROLES } from "./rbac-constants.js";

/**
 * Performance per akun hanya untuk petugas lapangan/operasional yang
 * menerima penugasan tiket: TEKNISI dan NOC.
 * Role lain (Direktur, Kepala Teknisi, Helpdesk, Super Admin) melihat
 * ringkasan seluruh tiket untuk pemantauan.
 */
export function isPersonalPerformanceRole(roleName) {
  return roleName === ROLES.TEKNISI || roleName === ROLES.NOC;
}
