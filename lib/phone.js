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

/**
 * Memvalidasi nomor WhatsApp dari database.
 * status: "valid" | "empty" | "invalid". `message` adalah keterangan
 * yang ditampilkan ke pengguna bila nomor tidak dapat digunakan.
 */
export function resolveWhatsappContact(value) {
  const phone =
    value === null || value === undefined ? "" : String(value).trim();

  if (!phone) {
    return {
      phone: null,
      normalized: "",
      status: "empty",
      message: "Nomor WhatsApp belum terisi.",
    };
  }

  const normalized = normalizeWhatsappNumber(phone);
  const isValid = /^62\d{8,13}$/.test(normalized);

  if (!isValid) {
    return {
      phone,
      normalized: "",
      status: "invalid",
      message: "Nomor WhatsApp tidak valid.",
    };
  }

  return { phone, normalized, status: "valid", message: null };
}

export function buildWhatsappUrl(normalizedNumber, message) {
  return `https://wa.me/${normalizedNumber}?text=${encodeURIComponent(message)}`;
}

export function buildPaymentReminderMessage(customerName) {
  const name = String(customerName ?? "").trim();
  return `Halo Kak ${name}, kami dari Permata Fiber. Apakah pembayaran internet bulan ini sudah dilakukan? Jika belum, apakah ingin menunda berlangganan dulu? Mohon konfirmasinya. Terima kasih.`;
}
