// Konversi file KML jaringan Permata menjadi JSON ringan untuk halaman peta.
// Pakai: node scripts/convert-permata-kml.mjs [path-kml] [path-output]
// Default sumber: %USERPROFILE%/Downloads/LAMONGAN LINE.kml
// Default output: lib/network-map/permata-data.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseKmlText } from "../lib/network-map/kml-parser.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src =
  process.argv[2] ||
  join(process.env.USERPROFILE || "", "Downloads", "LAMONGAN LINE.kml");
const out =
  process.argv[3] || join(root, "lib", "network-map", "permata-data.json");

const xml = readFileSync(src, "utf8");
const { lines, points, bounds } = parseKmlText(xml);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  JSON.stringify(
    {
      name: "PERMATA LINE",
      sourceFile: "LAMONGAN LINE.kml",
      bounds,
      lines,
      points,
    },
    null,
    1
  ),
  "utf8"
);

console.log(`Jalur: ${lines.length}, Titik: ${points.length} -> ${out}`);
