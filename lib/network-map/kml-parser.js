// Parser KML/KMZ jaringan (dipakai server saat upload & script konversi).
// Mengembalikan { documentName, lines, points, bounds } dengan koordinat [lat, lng].
import { inflateRawSync } from "node:zlib";

export const MAX_NETWORK_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_NETWORK_FILES_PER_UPLOAD = 20;

function decode(value = "") {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : "";
}

// Warna KML berformat aabbggrr -> #rrggbb (urutan KML: alpha, blue, green, red)
function kmlColorToHex(value) {
  if (!value || value.length < 6) return null;
  const bb = value.slice(2, 4);
  const gg = value.slice(4, 6);
  const rr = value.slice(6, 8);
  return `#${rr}${gg}${bb}`.toLowerCase();
}

export function parseKmlText(xml) {
  if (typeof xml !== "string" || !xml.includes("<kml")) {
    throw new Error("File bukan KML yang valid (tag <kml> tidak ditemukan).");
  }

  const styleColors = new Map();
  for (const m of xml.matchAll(/<Style[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/Style>/g)) {
    const color = (m[2].match(/<LineStyle>[\s\S]*?<color>([0-9a-fA-F]{8})<\/color>/) || [])[1];
    if (color) styleColors.set(m[1], kmlColorToHex(color));
  }
  const styleMapNormal = new Map();
  for (const m of xml.matchAll(/<StyleMap[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/StyleMap>/g)) {
    const normal = m[2].match(/<key>normal<\/key>\s*<styleUrl>#([^<]+)<\/styleUrl>/);
    if (normal) styleMapNormal.set(m[1], normal[1]);
  }
  function resolveColor(styleUrl) {
    const id = (styleUrl || "").replace(/^#/, "").split("/").pop();
    if (styleColors.has(id)) return styleColors.get(id);
    const normalId = styleMapNormal.get(id);
    if (normalId && styleColors.has(normalId)) return styleColors.get(normalId);
    return null;
  }

  const documentName =
    tag(xml.slice(0, xml.indexOf("<Placemark")), "name") || null;

  const lines = [];
  const points = [];

  for (const m of xml.matchAll(/<Placemark[^>]*>([\s\S]*?)<\/Placemark>/g)) {
    const block = m[1];
    const name = tag(block, "name") || "(tanpa nama)";
    const description = tag(block, "description");
    const styleUrl = tag(block, "styleUrl");
    // Ambil tiap <coordinates> per geometri agar MultiGeometry tetap terpisah rapi:
    // semua koordinat dalam satu placemark digabung jadi satu jalur (cukup untuk jalur jaringan).
    const coords = [
      ...block.matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/g),
    ].flatMap((c) =>
      c[1]
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((tok) => tok.split(","))
        .filter((p) => p.length >= 2 && Number.isFinite(+p[0]) && Number.isFinite(+p[1]))
        .map((p) => [Number(p[1]), Number(p[0])]) // [lat, lng]
    );
    if (coords.length === 0) continue;

    if (block.includes("<LineString>") || block.includes("<Polygon>")) {
      lines.push({
        name,
        description: description || null,
        color: resolveColor(styleUrl) || "#2563eb",
        coordinates: coords,
      });
    } else if (block.includes("<Point>")) {
      points.push({
        name,
        description: description || null,
        coordinates: coords[0],
      });
    }
  }

  const all = [...lines.flatMap((l) => l.coordinates), ...points.map((p) => p.coordinates)];
  const bounds =
    all.length > 0
      ? [
          [Math.min(...all.map((c) => c[0])), Math.min(...all.map((c) => c[1]))],
          [Math.max(...all.map((c) => c[0])), Math.max(...all.map((c) => c[1]))],
        ]
      : null;

  return { documentName, lines, points, bounds };
}

/** Ambil teks KML dari buffer KMZ (zip berisi .kml). */
export function extractKmlFromKmz(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const entries = [];

  // Jalur utama: baca central directory (ukuran & offset selalu benar di sana,
  // termasuk KMZ Google Earth yang memakai data descriptor).
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 66000; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd >= 0) {
    const cdOffset = buf.readUInt32LE(eocd + 16);
    const cdCount = buf.readUInt16LE(eocd + 10);
    let p = cdOffset;
    for (let i = 0; i < cdCount && p + 46 <= buf.length; i++) {
      if (buf.readUInt32LE(p) !== 0x02014b50) break;
      const method = buf.readUInt16LE(p + 10);
      const compressedSize = buf.readUInt32LE(p + 20);
      const nameLen = buf.readUInt16LE(p + 28);
      const extraLen = buf.readUInt16LE(p + 30);
      const commentLen = buf.readUInt16LE(p + 32);
      const localOffset = buf.readUInt32LE(p + 42);
      const name = buf.toString("utf8", p + 46, p + 46 + nameLen);

      // Posisi data mengikuti header lokal di localOffset.
      let data = Buffer.alloc(0);
      if (
        localOffset + 30 <= buf.length &&
        buf.readUInt32LE(localOffset) === 0x04034b50
      ) {
        const lNameLen = buf.readUInt16LE(localOffset + 26);
        const lExtraLen = buf.readUInt16LE(localOffset + 28);
        const dataStart = localOffset + 30 + lNameLen + lExtraLen;
        data = buf.subarray(dataStart, dataStart + compressedSize);
      }
      entries.push({ name, method, data });
      p += 46 + nameLen + extraLen + commentLen;
    }
  }

  // Fallback: pindai header lokal satu per satu.
  if (entries.length === 0) {
    let offset = 0;
    while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
      const method = buf.readUInt16LE(offset + 8);
      const compressedSize = buf.readUInt32LE(offset + 18);
      const nameLen = buf.readUInt16LE(offset + 26);
      const extraLen = buf.readUInt16LE(offset + 28);
      const nameStart = offset + 30;
      const name = buf.toString("utf8", nameStart, nameStart + nameLen);
      const dataStart = nameStart + nameLen + extraLen;
      const data = buf.subarray(dataStart, dataStart + compressedSize);
      entries.push({ name, method, data });
      offset = dataStart + compressedSize;
      if (offset + 4 > buf.length) break;
    }
  }

  const kmlEntry =
    entries.find((e) => /\.kml$/i.test(e.name) && !e.name.includes("/")) ||
    entries.find((e) => /\.kml$/i.test(e.name)) ||
    entries[0];
  if (!kmlEntry) {
    throw new Error("File KMZ tidak berisi file KML.");
  }

  let content;
  if (kmlEntry.method === 0) {
    content = kmlEntry.data;
  } else if (kmlEntry.method === 8) {
    content = inflateRawSync(kmlEntry.data);
  } else {
    throw new Error(`Metode kompresi KMZ tidak didukung (${kmlEntry.method}).`);
  }
  return content.toString("utf8");
}

/** Parse buffer file .kml/.kmz berdasarkan ekstensinya. */
export function parseNetworkFileBuffer(buffer, fileName = "") {
  if (/\.kmz$/i.test(fileName)) {
    return parseKmlText(extractKmlFromKmz(buffer));
  }
  const text = Buffer.isBuffer(buffer) ? buffer.toString("utf8") : String(buffer);
  return parseKmlText(text.replace(/^\uFEFF/, ""));
}

export function isSupportedNetworkFile(fileName = "", mimeType = "") {
  return (
    /\.kml$/i.test(fileName) ||
    /\.kmz$/i.test(fileName) ||
    mimeType.includes("kml") ||
    mimeType.includes("kmz") ||
    mimeType.includes("application/vnd.google-earth")
  );
}
