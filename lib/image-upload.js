// Aturan upload gambar yang dipakai bersama oleh frontend dan backend.
export const MAX_IMAGE_UPLOAD_SIZE = 10 * 1024 * 1024;
export const MAX_IMAGE_UPLOAD_SIZE_MB = 10;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export const ALLOWED_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

export const IMAGE_UPLOAD_MIME_EXTENSIONS = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};

export const IMAGE_ACCEPT_ATTR =
  "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";

export const IMAGE_FORMAT_ERROR_MESSAGE =
  "Format file tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.";

export const IMAGE_SIZE_ERROR_MESSAGE = `Ukuran file melebihi batas maksimal ${MAX_IMAGE_UPLOAD_SIZE_MB} MB.`;

export function normalizeImageMimeType(value) {
  const raw = String(value || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!raw) return "";
  if (raw === "image/jpg" || raw === "image/pjpeg" || raw === "image/x-jpeg") {
    return "image/jpeg";
  }
  return raw;
}

export function getImageFileExtension(name) {
  const base = String(name || "")
    .trim()
    .toLowerCase();
  const lastDot = base.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === base.length - 1) return "";
  return base.slice(lastDot + 1);
}

/**
 * Validasi format berdasarkan MIME type dan ekstensi file.
 * Mengembalikan pesan error atau null bila valid.
 */
export function validateImageFormat({ name, mimeType }) {
  const normalizedMime = normalizeImageMimeType(mimeType);
  const extension = getImageFileExtension(name);

  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(normalizedMime) ||
    !ALLOWED_IMAGE_EXTENSIONS.includes(extension)
  ) {
    return IMAGE_FORMAT_ERROR_MESSAGE;
  }

  const allowedExtensions = IMAGE_UPLOAD_MIME_EXTENSIONS[normalizedMime];
  if (!allowedExtensions.includes(`.${extension}`)) {
    return "Format file tidak sesuai dengan tipe MIME gambar. Gunakan JPG, JPEG, PNG, atau WEBP.";
  }

  return null;
}

/**
 * Validasi file gambar dari frontend ({ name, type, size }).
 */
export function validateImageUploadFile(
  file,
  { maxSize = MAX_IMAGE_UPLOAD_SIZE } = {}
) {
  const formatError = validateImageFormat({
    name: file?.name,
    mimeType: file?.type,
  });
  if (formatError) {
    return { valid: false, message: formatError };
  }

  const size = Number(file?.size);
  if (!Number.isFinite(size) || size <= 0) {
    return { valid: false, message: "File gambar kosong atau tidak valid." };
  }
  if (size > maxSize) {
    return { valid: false, message: IMAGE_SIZE_ERROR_MESSAGE };
  }

  return {
    valid: true,
    mimeType: normalizeImageMimeType(file?.type),
    extension: getImageFileExtension(file?.name),
  };
}

/**
 * Deteksi tipe gambar dari magic bytes agar file non-gambar yang menyamar
 * sebagai gambar tetap ditolak di backend.
 */
export function detectImageMimeType(bytes) {
  if (!bytes || typeof bytes.length !== "number") return null;
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    b.length >= 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function formatFileSize(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return "0 KB";
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(size >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  }
  if (size >= 1024) {
    return `${Math.round(size / 1024)} KB`;
  }
  return `${size} B`;
}
