const FILLER_WORDS = new Set([
  "test",
  "testing",
  "tes",
  "coba",
  "cobain",
  "dummy",
  "ngawur",
  "asd",
  "asdf",
  "asdfg",
  "qwe",
  "qwerty",
  "xxx",
  "xxxx",
  "lorem",
  "ipsum",
  "tidak tahu",
  "gatau",
  "ga tau",
  "entah",
  "random",
  "none",
  "null",
  "undefined",
  "todo",
  "tba",
  "n a",
  "na",
  "ok",
  "oke",
  "ya",
  "yap",
  "kerja",
  "pekerjaan",
]);

const KEYBOARD_SEQUENCES = [
  "qwerty",
  "asdf",
  "sdfg",
  "dfgh",
  "fghj",
  "zxcv",
  "xcvb",
  "cvbn",
  "vbnm",
  "qazwsx",
  "123456",
  "abcdef",
];

export function normalizeNocText(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

export function isNocGibberish(value) {
  const text = normalizeNocText(value);
  if (!text) return false;

  const lower = text.toLowerCase();
  if (lower === "-" || lower === "_" || /^[.\-_,;:!?]+$/.test(text)) {
    return true;
  }

  // Alamat IP/CIDR dan kode perangkat numerik/hex adalah konten teknis valid.
  if (
    /^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(text) ||
    (/^[0-9a-f:]+$/i.test(text) && text.includes(":") && text.length >= 3)
  ) {
    return false;
  }

  const words = lower.split(/[^a-z0-9]+/i).filter(Boolean);
  const wordGroups = lower
    .split(/[^a-z\s]+/i)
    .map((part) => part.trim())
    .filter(Boolean);
  const letterWords = words.filter((word) => /[a-z]/i.test(word));
  if (letterWords.length === 0) return true;

  // Tolak bila seluruh teks hanya berisi kata pengisi/placeholder.
  if (letterWords.every((word) => FILLER_WORDS.has(word))) return true;
  if (FILLER_WORDS.has(letterWords.join(" "))) return true;
  if (wordGroups.length > 0 && wordGroups.every((group) => FILLER_WORDS.has(group))) {
    return true;
  }

  // Kode teknis like "CRS328-24G", "Gi0/1/2", atau "VLAN513" adalah input valid.
  const compact = text.replace(/\s+/g, "");
  if (
    /\d/.test(compact) &&
    /[a-z]/i.test(compact) &&
    /^[a-z0-9._:\/+@#-]+$/i.test(compact) &&
    !/([a-z])\1{2,}/i.test(compact) &&
    !KEYBOARD_SEQUENCES.some((sequence) => lower.includes(sequence))
  ) {
    return false;
  }

  if (/([a-z])\1{2,}/i.test(text)) return true;
  if (KEYBOARD_SEQUENCES.some((sequence) => lower.includes(sequence))) {
    return true;
  }
  if (/[bcdfghjklmnpqrstvwxyz]{5,}/i.test(text)) return true;

  const lettersOnly = text.replace(/[^a-z]/gi, "").toLowerCase();
  if (lettersOnly.length > 0 && new Set(lettersOnly).size < 2) {
    return true;
  }

  return false;
}

export function getNocTextQualityError(
  value,
  { label = "Teks", minLength = 3, required = true, guidance = "" } = {}
) {
  const text = normalizeNocText(value);
  if (!text) {
    return required ? `${label} wajib diisi.` : null;
  }

  if (text.length < minLength) {
    const suffix = guidance ? ` ${guidance}` : "";
    return `${label} minimal ${minLength} karakter.${suffix}`;
  }

  if (isNocGibberish(text)) {
    return `${label} terlihat tidak jelas atau hanya berisi kata contoh. Tulis dengan kalimat singkat yang menjelaskan pekerjaan secara nyata.`;
  }

  return null;
}

export function getNocDevicesQualityError(devices = []) {
  const list = Array.isArray(devices) ? devices : [];
  for (const rawDevice of list) {
    const device = normalizeNocText(rawDevice);
    if (!device) continue;
    const error = getNocTextQualityError(device, {
      label: `Perangkat "${device}"`,
      minLength: 2,
    });
    if (error) return error;
  }
  return null;
}
