/**
 * Normalisasi nomor WhatsApp ke format internasional tanpa simbol: 628xxxxxxxxxx.
 * Dipakai untuk membandingkan nomor yang formatnya berbeda-beda.
 */
export function normalizeWhatsappNumber(value) {
  let digits = String(value ?? "").replace(/\D/g, "");

  if (!digits) return "";

  // 6208... -> 628...
  if (digits.startsWith("620")) {
    digits = `62${digits.slice(3)}`;
  } else if (digits.startsWith("0")) {
    // 08... -> 628...
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    // 8... -> 628...
    digits = `62${digits}`;
  }

  return digits;
}
