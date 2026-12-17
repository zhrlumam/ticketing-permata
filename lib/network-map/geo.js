export function haversineMeters(a, b) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function routeDistanceMeters(points = []) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Parse teks latitude/longitude manual -> [lat, lng] atau null jika tidak valid.
 * Input kosong menghasilkan null (bukan 0), menerima pemisah desimal koma.
 */
export function parseLatLngTexts(latText, lngText) {
  const parseOne = (value) => {
    if (typeof value !== "string") return NaN;
    const text = value.trim().replace(/\s+/g, "").replace(",", ".");
    if (text === "" || text === "-" || text === ".") return NaN;
    return Number(text);
  };
  const lat = parseOne(latText);
  const lng = parseOne(lngText);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return [lat, lng];
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return "-";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2).replace(".", ",")} km`;
}

function escapeXml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function hexToKmlColor(hex, fallback = "ff0000ff") {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return fallback;
  const [, rgb] = m;
  return `ff${rgb.slice(4, 6)}${rgb.slice(2, 4)}${rgb.slice(0, 2)}`.toLowerCase();
}

/** Bangun file KML utuh dari banyak jalur + titik (hasil upload / gabungan). */
export function buildDocumentKml({ name, lines = [], points = [] }) {
  const placemarks = [
    ...lines.map((line) => {
      const coords = (line.coordinates || []).map(([lat, lng]) => `${lng},${lat},0`).join("\n");
      const desc = line.description
        ? `\n\t\t<description>${escapeXml(line.description)}</description>`
        : "";
      return `\t\t<Placemark>
\t\t\t<name>${escapeXml(line.name)}</name>${desc}
\t\t\t<Style><LineStyle><color>${hexToKmlColor(line.color)}</color><width>3</width></LineStyle></Style>
\t\t\t<LineString><tessellate>1</tessellate><coordinates>${coords}</coordinates></LineString>
\t\t</Placemark>`;
    }),
    ...points.map((pt) => {
      const desc = pt.description
        ? `\n\t\t<description>${escapeXml(pt.description)}</description>`
        : "";
      return `\t\t<Placemark>
\t\t\t<name>${escapeXml(pt.name)}</name>${desc}
\t\t\t<Point><coordinates>${pt.coordinates[1]},${pt.coordinates[0]},0</coordinates></Point>
\t\t</Placemark>`;
    }),
  ].join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
\t<Document>
\t\t<name>${escapeXml(name)}</name>
${placemarks}
\t</Document>
</kml>
`;
}

/** Bangun file KML dari satu jalur ([lat,lng], ...) agar bisa dibuka di Google Earth. */
export function buildRouteKml({ name, description, color, points }) {
  const coords = points.map(([lat, lng]) => `${lng},${lat},0`).join("\n");
  const desc = description ? `\n\t\t<description>${escapeXml(description)}</description>` : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
\t<Document>
\t\t<name>${escapeXml(name)}</name>${desc}
\t\t<Placemark>
\t\t\t<name>${escapeXml(name)}</name>
\t\t\t<Style><LineStyle><color>${hexToKmlColor(color)}</color><width>3</width></LineStyle></Style>
\t\t\t<LineString>
\t\t\t\t<tessellate>1</tessellate>
\t\t\t\t<coordinates>${coords}</coordinates>
\t\t\t</LineString>
\t\t</Placemark>
\t</Document>
</kml>
`;
}
