import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRouteKml,
  formatDistance,
  parseLatLngTexts,
  routeDistanceMeters,
} from "../lib/network-map/geo.js";
import {
  PERMISSION_DEFINITIONS,
  PERMISSIONS,
  ROLE_PERMISSIONS_MAP,
} from "../lib/rbac-constants.js";
import { ROLES } from "../lib/rbac-constants.js";
import { createNetworkRouteSchema } from "../lib/validations/network-route.js";
import { createNetworkPointSchema } from "../lib/validations/network-point.js";
import { updateNetworkFileSchema } from "../lib/validations/network-file.js";
import {
  extractKmlFromKmz,
  parseKmlText,
  parseNetworkFileBuffer,
} from "../lib/network-map/kml-parser.js";
import { buildDocumentKml } from "../lib/network-map/geo.js";
import { deflateRawSync } from "node:zlib";

function buildStoredZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, data, compress = false } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const payload = compress ? deflateRawSync(data) : Buffer.from(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(compress ? 8 : 0, 8);
    header.writeUInt32LE(payload.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    chunks.push(header, nameBuf, payload);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(compress ? 8 : 0, 10);
    cen.writeUInt32LE(payload.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);

    offset += 30 + nameBuf.length + payload.length;
  }
  const cenStart = offset;
  const cenSize = central.reduce((s, c) => s + c.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenSize, 12);
  end.writeUInt32LE(cenStart, 16);
  return Buffer.concat([...chunks, ...central, end]);
}

const SAMPLE_KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>UJI LINE</name>
<Style id="line1"><LineStyle><color>ff0000ff</color></LineStyle></Style>
<Placemark><name>LINE BARU 1</name><styleUrl>#line1</styleUrl>
<LineString><coordinates>112.4,-7.1,0 112.5,-7.2,0</coordinates></LineString></Placemark>
<Placemark><name>ODP-BARU-1</name><Point><coordinates>112.45,-7.15,0</coordinates></Point></Placemark>
</Document></kml>`;

describe("parser KML/KMZ upload", () => {
  it("memparse jalur (dengan warna) dan titik dari KML", () => {
    const parsed = parseKmlText(SAMPLE_KML);
    assert.equal(parsed.documentName, "UJI LINE");
    assert.equal(parsed.lines.length, 1);
    assert.equal(parsed.lines[0].name, "LINE BARU 1");
    assert.equal(parsed.lines[0].color, "#ff0000");
    assert.deepEqual(parsed.lines[0].coordinates[0], [-7.1, 112.4]);
    assert.equal(parsed.points.length, 1);
    assert.deepEqual(parsed.points[0].coordinates, [-7.15, 112.45]);
  });

  it("menolak teks yang bukan KML", () => {
    assert.throws(() => parseKmlText("bukan kml sama sekali"), /bukan KML/);
  });

  it("membaca file KMZ (zip stored & terkompresi)", () => {
    const stored = buildStoredZip([{ name: "doc.kml", data: SAMPLE_KML }]);
    assert.match(extractKmlFromKmz(stored), /LINE BARU 1/);

    const compressed = buildStoredZip([
      { name: "doc.kml", data: SAMPLE_KML, compress: true },
    ]);
    const parsed = parseNetworkFileBuffer(compressed, "uji.kmz");
    assert.equal(parsed.lines.length, 1);
    assert.equal(parsed.points[0].name, "ODP-BARU-1");
  });

  it("membangun KML dokumen dari hasil upload untuk diunduh ulang", () => {
    const parsed = parseKmlText(SAMPLE_KML);
    const kml = buildDocumentKml({
      name: "UJI LINE",
      lines: parsed.lines,
      points: parsed.points,
    });
    assert.match(kml, /<name>LINE BARU 1<\/name>/);
    assert.match(kml, /112\.4,-7\.1,0/);
    // hasil unduhan bisa diparsing balik
    const reparsed = parseKmlText(kml);
    assert.equal(reparsed.lines.length, 1);
    assert.equal(reparsed.points.length, 1);
  });
});

describe("geo helper", () => {
  it("menghitung jarak garis lurus", () => {
    // 1 derajat lintang ≈ 111,2 km
    const d = routeDistanceMeters([
      [0, 0],
      [1, 0],
    ]);
    assert.ok(d > 110000 && d < 112000);
    assert.equal(formatDistance(500), "500 m");
    assert.equal(formatDistance(1500), "1,50 km");
  });

  it("membangun KML jalur baru dengan urutan lng,lat", () => {
    const kml = buildRouteKml({
      name: "LINE UJI",
      description: null,
      color: "#dc2626",
      points: [
        [-7.1, 112.4],
        [-7.2, 112.5],
      ],
    });
    assert.match(kml, /112\.4,-7\.1,0/);
    assert.match(kml, /<LineString>/);
  });
});

describe("parse koordinat manual", () => {
  it("memparse titik desimal dan koma, menolak kosong & 0,0", () => {
    assert.deepEqual(parseLatLngTexts("-7.120000", "112.400000"), [-7.12, 112.4]);
    assert.deepEqual(parseLatLngTexts("-7,12", "112,4"), [-7.12, 112.4]);
    assert.deepEqual(parseLatLngTexts(" -7.12 ", " 112.4 "), [-7.12, 112.4]);
    assert.equal(parseLatLngTexts("", ""), null);
    assert.equal(parseLatLngTexts("-7.12", ""), null);
    assert.equal(parseLatLngTexts("0", "0"), null);
    assert.equal(parseLatLngTexts("0.000000", "0.000000"), null);
    assert.equal(parseLatLngTexts("-999", "112.4"), null);
    assert.equal(parseLatLngTexts("abc", "112.4"), null);
    assert.equal(parseLatLngTexts("-", "112.4"), null);
  });
});

describe("validasi & permission jalur peta", () => {
  it("menolak jalur kurang dari 2 titik / koordinat di luar rentang", () => {
    assert.equal(
      createNetworkRouteSchema.safeParse({ name: "A", points: [[0, 0]] }).success,
      false
    );
    assert.equal(
      createNetworkRouteSchema.safeParse({
        name: "LINE UJI",
        points: [
          [999, 0],
          [0, 0],
        ],
      }).success,
      false
    );
    assert.equal(
      createNetworkRouteSchema.safeParse({
        name: "LINE UJI",
        color: "#dc2626",
        points: [
          [-7.1, 112.4],
          [-7.2, 112.5],
        ],
      }).success,
      true
    );
  });

  it("menerima titik ODP valid dan menolak koordinat/nama tidak valid", () => {
    const ok = createNetworkPointSchema.safeParse({
      name: "LMG-AA12",
      type: "ODP",
      color: "#2563eb",
      coordinates: [-7.12, 112.4],
    });
    assert.equal(ok.success, true);
    assert.equal(ok.data.type, "ODP");

    const defaulted = createNetworkPointSchema.safeParse({
      name: "ODP BARU 1",
      coordinates: [-7.12, 112.4],
    });
    assert.equal(defaulted.success, true);
    assert.equal(defaulted.data.type, "ODP");

    assert.equal(
      createNetworkPointSchema.safeParse({
        name: "LMG-AA12",
        coordinates: [999, 112.4],
      }).success,
      false
    );
    assert.equal(
      createNetworkPointSchema.safeParse({
        name: "A",
        coordinates: [-7.12, 112.4],
      }).success,
      false
    );
    assert.equal(
      createNetworkPointSchema.safeParse({
        name: "LMG-AA12",
        type: "Sembarang",
        coordinates: [-7.12, 112.4],
      }).success,
      false
    );
  });

  it("validasi edit nama peta menolak nama terlalu pendek/kosong", () => {
    const ok = updateNetworkFileSchema.safeParse({
      label: "  Peta Lamongan Baru  ",
    });
    assert.equal(ok.success, true);
    assert.equal(ok.data.label, "Peta Lamongan Baru");

    assert.equal(
      updateNetworkFileSchema.safeParse({ label: "A" }).success,
      false
    );
    assert.equal(updateNetworkFileSchema.safeParse({}).success, false);
    assert.equal(
      updateNetworkFileSchema.safeParse({ isActive: false }).success,
      true
    );
  });

  it("permission peta hanya diberikan ke SUPER ADMIN", () => {
    assert.ok(
      PERMISSION_DEFINITIONS.some((d) => d.key === PERMISSIONS.NETWORK_MAP_VIEW)
    );
    for (const [role, keys] of Object.entries(ROLE_PERMISSIONS_MAP)) {
      const has = keys.includes(PERMISSIONS.NETWORK_MAP_MANAGE);
      assert.equal(has, role === ROLES.SUPER_ADMIN, role);
    }
  });

  it("Kepala Teknisi hanya memantau tiket, performa, peta, dan performa teknisi", () => {
    const keys = ROLE_PERMISSIONS_MAP[ROLES.KEPALA_TEKNISI];
    assert.ok(keys.includes(PERMISSIONS.DASHBOARD_VIEW));
    assert.ok(keys.includes(PERMISSIONS.TICKETS_VIEW));
    assert.ok(keys.includes(PERMISSIONS.TICKETS_PERFORMANCE_VIEW));
    assert.ok(keys.includes(PERMISSIONS.TECHNICIANS_VIEW));
    assert.ok(keys.includes(PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW));
    assert.ok(keys.includes(PERMISSIONS.NETWORK_MAP_VIEW));
    assert.ok(keys.includes(PERMISSIONS.NOTIFICATIONS_VIEW));

    // Tidak boleh mengubah apa pun: tanpa permission aksi/kelola.
    for (const forbidden of [
      PERMISSIONS.TICKETS_CREATE,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_ASSIGN,
      PERMISSIONS.TICKETS_TAKE,
      PERMISSIONS.TICKETS_COMPLETE,
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
      PERMISSIONS.CUSTOMERS_VIEW,
      PERMISSIONS.CUSTOMERS_MANAGE,
      PERMISSIONS.AREAS_VIEW,
      PERMISSIONS.RESELLERS_VIEW,
      PERMISSIONS.SERVICES_VIEW,
      PERMISSIONS.INVENTORY_VIEW,
      PERMISSIONS.INVENTORY_MANAGE,
      PERMISSIONS.REPORTS_OPERATIONAL_VIEW,
      PERMISSIONS.REPORTS_REVENUE_VIEW,
      PERMISSIONS.AUDIT_LOGS_DELETE,
      PERMISSIONS.USERS_VIEW,
      PERMISSIONS.ROLES_VIEW,
      PERMISSIONS.AUDIT_LOGS_VIEW,
      PERMISSIONS.NETWORK_MAP_MANAGE,
    ]) {
      assert.equal(keys.includes(forbidden), false, forbidden);
    }
  });
});
