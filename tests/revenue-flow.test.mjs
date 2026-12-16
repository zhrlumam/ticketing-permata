import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import {
  analyzeRevenueRows,
  compareRevenueCustomers,
  deleteRevenuePeriod,
  deriveRevenueAreaCode,
  extractAreaCodeFromName,
  getRevenueReport,
  importRevenueFromExcel,
  parseRevenueFile,
} from "@/lib/revenue-service";
import {
  PERMISSION_DEFINITIONS,
  PERMISSIONS,
  ROLE_PERMISSIONS_MAP,
  ROLES,
} from "@/lib/rbac-constants";

async function buildWorkbookBuffer() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Worksheet");
  sheet.addRow(["No", "Name", "NIK", "Username", "Reseller", "Paket", "Harga Jual", "Area", "Address"]);
  sheet.addRow([1, "RAM - WIWIN", "`", "BABAT WIWIN", "dicky Kurniawan", "PAKET 15 MBPS", 125000, "RAM", "DSN BABAT"]);
  sheet.addRow([2, "RAM - AJI", "`", "BABATKAJI", "dicky Kurniawan", "PAKET 15 MBPS", 125000, "RAM", "DSN BABAT"]);
  sheet.addRow([3, "SUK - SEDAP MALAM", "`", "sedapmalam@pdn.id", "HERKIS", "PAKET 15 MBPS", 125000, "DEFAULT", "RANGGE"]);
  sheet.addRow([4, "SUK - SEDAP MALAM COPY", "`", "sedapmalam@pdn.id", "HERKIS", "PAKET 15 MBPS", 5001, "DEFAULT", "RANGGE"]);
  sheet.addRow([5, "BARU - ORANG BARU", "`", "orangbaru", "RESELLER BARU", "PAKET 10 MBPS", 100000, "BAR", "SOMEWHERE"]);
  sheet.addRow([6, "", "`", "bbrragil1@pdn.id", "HERKIS", "PAKET 25 MBPS", 167000, "BBR", "SOMEWHERE"]);
  sheet.addRow(["No", "", "", "", "", "", 647001, "", ""]);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

async function buildSubsetWorkbookBuffer() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Worksheet");
  sheet.addRow(["No", "Name", "NIK", "Username", "Reseller", "Paket", "Harga Jual", "Area", "Address"]);
  sheet.addRow([1, "SUK - SEDAP MALAM", "`", "sedapmalam@pdn.id", "HERKIS", "PAKET 15 MBPS", 125000, "DEFAULT", "RANGGE"]);
  sheet.addRow([2, "BARU - ORANG BARU", "`", "orangbaru", "RESELLER BARU", "PAKET 10 MBPS", 100000, "BAR", "SOMEWHERE"]);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

test("permission hapus omset: hanya SUPER ADMIN & DIREKTUR KEUANGAN", async () => {
  assert.ok(
    PERMISSION_DEFINITIONS.some((d) => d.key === PERMISSIONS.REPORTS_REVENUE_DELETE)
  );
  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN].includes(PERMISSIONS.REPORTS_REVENUE_DELETE)
  );
  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.DIREKTUR_KEUANGAN].includes(
      PERMISSIONS.REPORTS_REVENUE_DELETE
    )
  );
  assert.ok(
    !ROLE_PERMISSIONS_MAP[ROLES.DIREKTUR_OPERASIONAL].includes(
      PERMISSIONS.REPORTS_REVENUE_DELETE
    )
  );
});

test("compare: pelanggan hilang/baru/bertahan terdeteksi per username", async () => {
  const prev = [
    { customerName: "RAM - A", username: "a", resellerName: "R1", packageName: "P", areaCode: "RAM", amount: 100000 },
    { customerName: "RAM - B", username: "b", resellerName: "R1", packageName: "P", areaCode: "RAM", amount: 50000 },
    { customerName: "RAM - B COPY", username: "b", resellerName: "R1", packageName: "P", areaCode: "RAM", amount: 50000 },
  ];
  const curr = [
    { customerName: "RAM - B", username: "b", resellerName: "R1", packageName: "P", areaCode: "RAM", amount: 100000 },
    { customerName: "SUK - C", username: "c", resellerName: "R2", packageName: "P", areaCode: "SUK", amount: 75000 },
  ];
  const result = compareRevenueCustomers(curr, prev);
  assert.equal(result.lostCount, 1);
  assert.equal(result.lostCustomers[0].username, "a");
  assert.equal(result.lostAmount, 100000);
  assert.equal(result.newCount, 1);
  assert.equal(result.newAmount, 75000);
  assert.equal(result.retainedCount, 1);
  assert.equal(result.retainedAmount, 100000);
});

test("reseller: nama disesuaikan ke master Reseller, fallback lewat master pelanggan", async () => {
  const fakeDb = {
    reseller: {
      findMany: async () => [
        { id: "r-herkis", name: "HERKIS" },
        { id: "r-dicky", name: "dicky Kurniawan" },
      ],
    },
    servicePackage: { findMany: async () => [{ id: "p15", name: "15 MBPS" }] },
    area: { findMany: async () => [{ code: "RAM" }] },
    customer: {
      findMany: async () => [
        {
          name: "RAM - KHUROTUL AINI",
          area: { code: "RAM" },
          reseller: { id: "r-dicky", name: "dicky Kurniawan" },
        },
      ],
    },
  };
  const rows = [
    { rowNumber: 2, no: "1", name: "RAM - HERKIS FAN", username: "fan1", reseller: "  herkis ", packageName: "PAKET 15 MBPS", area: "RAM", amount: 100000 },
    { rowNumber: 3, no: "2", name: "RAM - KHUROTUL AINI", username: "ramaini", reseller: "DIKI", packageName: "PAKET 15 MBPS", area: "RAM", amount: 125000 },
    { rowNumber: 4, no: "3", name: "RAM - BARU", username: "baru1", reseller: "RESELLER ASING", packageName: "PAKET 15 MBPS", area: "RAM", amount: 100000 },
  ];
  const analysis = await analyzeRevenueRows({ db: fakeDb, rows });
  // Cocok ternormalisasi -> nama persis seperti di master.
  assert.equal(analysis.validRows[0].resellerName, "HERKIS");
  assert.equal(analysis.validRows[0].resellerId, "r-herkis");
  // Tidak ada di master -> disesuaikan lewat master pelanggan.
  assert.equal(analysis.validRows[1].resellerName, "dicky Kurniawan");
  assert.equal(analysis.validRows[1].resellerId, "r-dicky");
  assert.ok(analysis.rows[1].messages.some((m) => m.includes("disesuaikan")));
  // Tetap tidak ketemu -> snapshot dipertahankan & ditandai.
  assert.equal(analysis.validRows[2].resellerName, "RESELLER ASING");
  assert.equal(analysis.validRows[2].resellerId, null);
  assert.deepEqual(analysis.summary.unknownResellers, ["RESELLER ASING"]);
});

test("parse: baris footer total dibuang, data terbaca", async () => {
  const buffer = await buildWorkbookBuffer();
  const parsed = await parseRevenueFile(buffer);
  assert.equal(parsed.skippedFooter, 1);
  assert.equal(parsed.rows.length, 6);
  assert.equal(parsed.rows[0].amount, 125000);
});

test("area: kode diturunkan dari prefix nama bila kolom Area kosong/tak dikenal", async () => {
  assert.equal(extractAreaCodeFromName("RAM - JIJAH"), "RAM");
  assert.equal(extractAreaCodeFromName("KERAMAT KANDANG AYAM"), null);

  // Kolom Area eksplisit selalu menang.
  assert.equal(
    deriveRevenueAreaCode({ area: "suk", name: "RAM - JIJAH" }),
    "SUK"
  );
  // Kode billing belum ada di master tetap diterima dari prefix.
  assert.equal(
    deriveRevenueAreaCode({
      name: "MOD - SMK MUHAMMADIYAH 6 MODO",
      knownAreaCodes: new Set(["RAM"]),
    }),
    "MOD"
  );
  // Tanpa prefix: cocokkan ke master pelanggan.
  const byName = new Map([["keramat kandang ayam", "SUK"]]);
  assert.equal(
    deriveRevenueAreaCode({
      name: "KERAMAT KANDANG AYAM",
      customerAreaByName: byName,
    }),
    "SUK"
  );
  assert.equal(deriveRevenueAreaCode({ name: "seseorang@pdn.id" }), null);
});

test("parse+analyze: header 'Kode Area' terbaca sebagai area", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Worksheet");
  sheet.addRow(["No", "Name", "Username", "Reseller", "Paket", "Harga Jual", "Kode Area"]);
  sheet.addRow([1, "TANPA PREFIX CUSTOMER", "user1", "HERKIS", "PAKET 15 MBPS", 125000, "GPN"]);
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const parsed = await parseRevenueFile(buffer);
  assert.equal(parsed.rows[0].area, "GPN");

  const fakeDb = {
    reseller: { findMany: async () => [{ id: "r1", name: "HERKIS" }] },
    servicePackage: { findMany: async () => [{ id: "p1", name: "15 MBPS" }] },
    area: { findMany: async () => [{ code: "GPN" }] },
    customer: { findMany: async () => [] },
  };
  const analysis = await analyzeRevenueRows({ db: fakeDb, rows: parsed.rows });
  assert.equal(analysis.validRows[0].areaCode, "GPN");
});

test("analyze: duplikat username & reseller tak dikenal ditandai", async () => {
  const buffer = await buildWorkbookBuffer();
  const parsed = await parseRevenueFile(buffer);

  const fakeDb = {
    reseller: {
      findMany: async () => [{ id: "r-herkis", name: "HERKIS" }],
    },
    servicePackage: {
      findMany: async () => [
        { id: "p15", name: "15 MBPS" },
        { id: "p10", name: "10 MBPS" },
      ],
    },
  };

  const analysis = await analyzeRevenueRows({ db: fakeDb, rows: parsed.rows });
  assert.equal(analysis.summary.valid, 6);
  assert.equal(analysis.summary.duplicates, 1);
  assert.deepEqual(analysis.summary.duplicateUsernames, [
    "sedapmalam@pdn.id",
  ]);
  assert.equal(analysis.summary.totalAmount, 647001);
  assert.ok(analysis.summary.unknownResellers.includes("RESELLER BARU"));
  assert.ok(analysis.summary.unknownResellers.includes("dicky Kurniawan"));
});

test("import: tersimpan, grafik per reseller benar, upload ulang menggantikan", async () => {
  const role = await prisma.role.findUnique({
    where: { name: "DIREKTUR KEUANGAN" },
  });
  assert.ok(role, "Role DIREKTUR KEUANGAN harus ada (jalankan seed)");

  const actor = await prisma.user.create({
    data: {
      name: "Revenue Test",
      email: `revenue-test-${Date.now()}@test.local`,
      password: "not-a-real-hash",
      roleId: role.id,
    },
    select: { id: true },
  });

  const periodKey = "2099-01";
  const meta = { ipAddress: null, userAgent: "revenue-test" };

  try {
    const buffer = await buildWorkbookBuffer();

    const first = await importRevenueFromExcel({
      actor,
      buffer,
      fileName: "billing-test.xlsx",
      periodKey,
      meta,
    });
    assert.equal(first.replaced, false);
    assert.equal(first.summary.imported, 6);
    assert.equal(first.summary.totalAmount, 647001);

    const report = await getRevenueReport({ periodKey });
    assert.equal(report.hasData, true);
    assert.equal(report.summary.totalAmount, 647001);
    assert.equal(report.summary.entryCount, 6);
    assert.equal(report.byReseller[0].name, "HERKIS");
    assert.equal(report.byReseller[0].total, 297001);
    assert.ok(report.byArea.length > 1);
    // Baris periode ini sendiri tidak boleh "Tanpa Data" (baris Δ −100% dari
    // periode sebelumnya di database asli dikecualikan — totalnya 0).
    assert.ok(
      report.byArea
        .filter((row) => row.total > 0)
        .every((row) => row.name !== "Tanpa Data")
    );
    assert.equal(
      report.byArea.reduce((sum, row) => sum + row.total, 0),
      647001
    );
    assert.equal(report.entries.length, 6);
    assert.equal(report.entries[0].rowNumber, 2);
    assert.equal(report.entries[0].customerName, "RAM - WIWIN");
    assert.equal(report.entries[0].amount, 125000);
    assert.equal(typeof report.entries[0].amount, "number");

    const second = await importRevenueFromExcel({
      actor,
      buffer,
      fileName: "billing-test-2.xlsx",
      periodKey,
      meta,
    });
    assert.equal(second.replaced, true);

    const reportAfter = await getRevenueReport({ periodKey });
    assert.equal(reportAfter.summary.entryCount, 6);
    assert.equal(reportAfter.summary.totalAmount, 647001);

    // Periode berikut (2099-03; 2099-02 sengaja bolong) hanya 2 pelanggan lama.
    await importRevenueFromExcel({
      actor,
      buffer: await buildSubsetWorkbookBuffer(),
      fileName: "billing-test-3.xlsx",
      periodKey: "2099-03",
      meta,
    });
    const reportNext = await getRevenueReport({ periodKey: "2099-03" });
    assert.equal(reportNext.customerComparison.lostCount, 3);
    assert.equal(reportNext.customerComparison.lostAmount, 417000);
    assert.equal(reportNext.customerComparison.retainedCount, 2);
    assert.equal(reportNext.customerComparison.newCount, 0);
    assert.ok(
      reportNext.customerComparison.lostCustomers.every((c) => c.username !== "sedapmalam@pdn.id")
    );
    assert.ok(
      reportNext.missingPeriods.some((p) => p.periodKey === "2099-02")
    );
    const herkis = reportNext.byReseller.find((row) => row.name === "HERKIS");
    assert.equal(herkis.total, 125000);
    assert.equal(herkis.deltaAmount, 125000 - 297001);
    assert.ok(herkis.deltaPercent < 0);
    const ram = reportNext.byArea.find((row) => row.name === "RAM");
    assert.equal(ram.total, 0);
    assert.equal(ram.deltaAmount, -250000);
    assert.equal(ram.deltaPercent, -100);

    // Hapus periode 2099-03: entries ikut hilang (cascade), audit tercatat.
    const deleted = await deleteRevenuePeriod({ actor, periodKey: "2099-03", meta });
    assert.equal(deleted.entryCount, 2);
    assert.equal(deleted.totalAmount, 225000);
    // Baris RESELLER BARU milik 2099-01 tidak ikut terhapus (cascade per periode).
    assert.equal(
      await prisma.revenueEntry.count({ where: { resellerName: "RESELLER BARU" } }),
      1
    );
    const fallback = await getRevenueReport({ periodKey: "2099-03" });
    assert.equal(fallback.periodKey, "2099-01");
    await assert.rejects(
      deleteRevenuePeriod({ actor, periodKey: "2099-03", meta }),
      (err) => err.statusCode === 404
    );
  } finally {
    await prisma.revenueImport.deleteMany({
      where: { periodKey: { in: [periodKey, "2099-03"] } },
    });
    await prisma.auditLog.deleteMany({ where: { userId: actor.id } });
    await prisma.user.delete({ where: { id: actor.id } });
  }
});
