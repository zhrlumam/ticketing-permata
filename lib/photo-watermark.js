// Helper client-side untuk memberi watermark (logo Permata + koordinat GPS + waktu WIB)
// pada foto dokumentasi NOC, konsisten dengan format watermark foto teknisi.

const STAMP_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const MAX_DIMENSION = 2560;

let permataLogoPromise = null;

function loadPermataLogo() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!permataLogoPromise) {
    permataLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "/permatadata.png";
    });
  }
  return permataLogoPromise;
}

export function getCurrentCoordinates(timeoutMs = 8000) {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude.toFixed(6),
          lng: position.coords.longitude.toFixed(6),
        });
      },
      () => resolve(null),
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 30000,
      }
    );
  });
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Gagal membaca file gambar."));
    };
    img.src = objectUrl;
  });
}

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStamp(ctx, width, height, { date, coords, label, logo }) {
  const padding = Math.min(Math.max(width * 0.025, 16), 44);
  const titleSize = Math.min(Math.max(Math.round(width * 0.03), 18), 52);
  const lineSize = Math.min(Math.max(Math.round(width * 0.024), 14), 40);
  const lineHeight = Math.round(lineSize * 1.38);

  const lines = [];
  if (label) lines.push(label);
  lines.push(`${STAMP_DATE_FORMATTER.format(date)} WIB`);
  lines.push(
    coords?.lat && coords?.lng
      ? `GPS: ${coords.lat}, ${coords.lng}`
      : "GPS: Tidak tersedia"
  );

  const boxHeight = padding * 1.4 + lineHeight * lines.length + titleSize * 0.2;
  const gradStart = height - boxHeight - padding * 0.8;

  const gradient = ctx.createLinearGradient(0, gradStart, 0, height);
  gradient.addColorStop(0, "rgba(15, 23, 42, 0)");
  gradient.addColorStop(0.35, "rgba(15, 23, 42, 0.65)");
  gradient.addColorStop(1, "rgba(15, 23, 42, 0.88)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, gradStart, width, height - gradStart);

  // Gambar teks di kiri bawah
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "#FFFFFF";
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 4;

  let y = height - padding;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const isTitle = i === 0 && Boolean(label);
    ctx.font = `${isTitle ? "700" : "500"} ${isTitle ? titleSize : lineSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(lines[i], padding, y);
    y -= lineHeight;
  }

  // Gambar logo Permata di kanan bawah dengan badge putih agar selalu jelas terbaca
  if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
    const maxLogoSize = Math.min(Math.max(height * 0.085, 40), 96);
    const ratio = logo.naturalWidth / logo.naturalHeight;
    const drawH = ratio >= 1 ? maxLogoSize / ratio : maxLogoSize;
    const drawW = ratio >= 1 ? maxLogoSize : maxLogoSize * ratio;
    const badgePad = Math.max(Math.round(maxLogoSize * 0.12), 5);
    const badgeW = drawW + badgePad * 2;
    const badgeH = drawH + badgePad * 2;
    const badgeX = width - padding - badgeW;
    const badgeY = height - padding - badgeH;
    const radius = Math.min(Math.round(badgeH * 0.22), 14);

    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, radius);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.drawImage(logo, badgeX + badgePad, badgeY + badgePad, drawW, drawH);
  }

  ctx.shadowBlur = 0;
}

/**
 * Memberi watermark logo Permata + waktu WIB + koordinat GPS ke sebuah File gambar.
 */
export async function watermarkPhotoFile(file, { coords = null, label = "" } = {}) {
  const [img, logo] = await Promise.all([
    loadImageFromFile(file),
    loadPermataLogo(),
  ]);

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (Math.max(width, height) > MAX_DIMENSION) {
    const scale = MAX_DIMENSION / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  if (!width || !height) {
    throw new Error("Dimensi gambar tidak valid.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia untuk memberi watermark.");
  }

  ctx.drawImage(img, 0, 0, width, height);
  drawStamp(ctx, width, height, {
    date: new Date(),
    coords,
    label,
    logo,
  });

  const mimeType =
    file.type === "image/png" || file.type === "image/webp"
      ? file.type
      : "image/jpeg";

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, mimeType, mimeType === "image/png" ? undefined : 0.9)
  );

  if (!blob) {
    throw new Error("Gagal menyimpan hasil watermark.");
  }

  return new File([blob], file.name || "foto-noc.jpg", {
    type: mimeType,
    lastModified: Date.now(),
  });
}
