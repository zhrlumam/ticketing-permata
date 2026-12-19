import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import {
  buildOperationalReportWorkbook,
  EXCEL_NUMBER_FORMATS,
} from "@/lib/operational-report-excel";
import { getOperationalReport } from "@/lib/operational-report-service";
import { prisma } from "@/lib/prisma";

function buildFixtureReport() {
  return {
    periodKey: "2026-12",
    periodLabel: "Desember 2026",
    status: "DONE",
    summary: {
      totalTickets: 18,
      instalasiBaru: 8,
      laporanKhusus: 4,
      gangguan: 5,
      terminasi: 1,
      mitraCount: 2,
      salesFeeTotal: 425000,
    },
    instalasi: {
      sales: [
        { name: "Sales A", count: 3, totalFee: 275000 },
        { name: "Sales B", count: 2, totalFee: 150000 },
      ],
      salesTotal: 5,
      salesTotalFee: 425000,
      packages: [
        { name: "Paket 15 Mbps", count: 2, fee: 35000, totalFee: 70000 },
        { name: "Paket 100 Mbps", count: 1, fee: 120000, totalFee: 120000 },
      ],
      packageTotal: 5,
      packageTotalFee: 425000,
      statuses: [{ name: "Instalasi Baru", count: 5 }],
      statusTotal: 5,
      feeSchedule: [
        { speedMbps: 15, fee: 35000 },
        { speedMbps: 100, fee: 120000 },
      ],
      mitra: [
        {
          id: "m1",
          name: "Mitra Satu",
          instalasiBaru: 3,
          customers: 10,
          percentage: 30,
          percentageLabel: "30,00%",
        },
      ],
      mitraTotal: {
        instalasiBaru: 3,
        customers: 10,
        percentage: 30,
        percentageLabel: "30,00%",
      },
      totalTickets: 5,
    },
    laporanKhusus: {
      types: [{ name: "Upgrade", count: 4 }],
      total: 4,
      mitra: [{ id: "m1", name: "Mitra Satu", total: 4, counts: { Upgrade: 4 } }],
      mitraTotal: { total: 4, counts: { Upgrade: 4 } },
      totalTickets: 4,
    },
    gangguan: {
      types: [{ name: "Internet Mati", count: 5, byMitra: [5] }],
      mitraColumns: [{ id: "m1", name: "Mitra Satu" }],
      total: 5,
      mitra: [
        {
          id: "m1",
          name: "Mitra Satu",
          gangguan: 5,
          customers: 20,
          percentage: 25,
          percentageLabel: "25,00%",
        },
      ],
      mitraTotal: {
        gangguan: 5,
        customers: 20,
        percentage: 25,
        percentageLabel: "25,00%",
      },
      categories: [{ key: "TINGGI", name: "Tinggi", count: 5 }],
      categoryTotal: 5,
      totalTickets: 5,
    },
    terminasi: {
      odpTypes: [{ name: "ODP 1:8", count: 1 }],
      total: 1,
      totalTickets: 1,
    },
  };
}

function sheetRows(worksheet) {
  const rows = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    rows.push(row.values.slice(1));
  });
  return rows;
}

function findCell(worksheet, predicate) {
  let found = null;
  worksheet.eachRow({ includeEmpty: true }, (row) => {
    row.eachCell({ includeEmpty: true }, (cell) => {
      if (!found && predicate(cell)) found = cell;
    });
  });
  return found;
}

test.after(async () => {
  await prisma.$disconnect();
});

test("export operasional memisahkan jenis laporan ke worksheet masing-masing", async () => {
  const report = buildFixtureReport();
  const workbook = buildOperationalReportWorkbook(report);
  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    ["Ringkasan", "Instalasi Baru", "Laporan Khusus", "Gangguan", "Terminasi"]
  );

  const buffer = await workbook.xlsx.writeBuffer();
  const loaded = new ExcelJS.Workbook();
  await loaded.xlsx.load(buffer);

  // Subtitle memuat periode terpilih (filter mengikuti halaman laporan).
  const ringkasan = loaded.getWorksheet("Ringkasan");
  const subtitle = ringkasan.getCell(2, 1).value;
  assert.match(String(subtitle), /Desember 2026 \(2026-12\)/);
  assert.match(String(subtitle), /20 November 2026 s\.d\. 19 Desember 2026/);

  // Tanggal periode dan tanggal export adalah sel tanggal asli dengan format baku.
  const startCell = findCell(ringkasan, (cell) => cell.value instanceof Date);
  assert.ok(startCell, "tanggal periode harus berupa sel tanggal");
  assert.equal(startCell.numFmt, EXCEL_NUMBER_FORMATS.date);

  // Ringkasan: jumlah per jenis dan total sesuai data laporan.
  const ringkasanValues = sheetRows(ringkasan).flat().filter(Boolean).map(String);
  assert.ok(ringkasanValues.includes("Instalasi"));
  assert.ok(ringkasanValues.includes("Total"));

  // Instalasi: header Bahasa Indonesia, fee sebagai angka Rupiah, persentase numerik.
  const instalasi = loaded.getWorksheet("Instalasi Baru");
  const instalasiValues = sheetRows(instalasi).flat().filter(Boolean).map(String);
  for (const header of ["Sales", "Jumlah Tiket", "Total Fee", "Nama Paket", "Fee per Tiket"]) {
    assert.ok(instalasiValues.includes(header), `header "${header}" wajib ada`);
  }

  const feeCell = findCell(
    instalasi,
    (cell) => cell.value === 275000
  );
  assert.ok(feeCell, "total fee harus tertulis sebagai angka, bukan teks");
  assert.equal(feeCell.numFmt, EXCEL_NUMBER_FORMATS.currency);

  const percentCell = findCell(
    instalasi,
    (cell) => typeof cell.value === "number" && Math.abs(cell.value - 0.3) < 1e-9
  );
  assert.ok(percentCell, "persentase harus tertulis sebagai pecahan numerik");
  assert.equal(percentCell.numFmt, EXCEL_NUMBER_FORMATS.percent);

  // Gangguan: matriks per mitra tidak tertukar dengan tabel lain di sheet yang sama.
  const gangguan = loaded.getWorksheet("Gangguan");
  const gangguanValues = sheetRows(gangguan).flat().filter(Boolean).map(String);
  assert.ok(gangguanValues.includes("Jenis Gangguan"));
  assert.ok(gangguanValues.includes("Mitra Mitra Satu"));
  assert.ok(gangguanValues.includes("Kategori Gangguan"));

  const terminasi = loaded.getWorksheet("Terminasi");
  const terminasiValues = sheetRows(terminasi).flat().filter(Boolean).map(String);
  assert.ok(terminasiValues.includes("Tipe ODP"));
  assert.ok(terminasiValues.includes("ODP 1:8"));
});

test("export operasional konsisten dengan data laporan dari database", async () => {
  const report = await getOperationalReport({});
  const workbook = buildOperationalReportWorkbook(report);
  const buffer = await workbook.xlsx.writeBuffer();

  const loaded = new ExcelJS.Workbook();
  await loaded.xlsx.load(buffer);

  const ringkasan = loaded.getWorksheet("Ringkasan");
  // Total pada sheet Ringkasan harus sama dengan total tiket pada service
  // (service yang sama dipakai halaman laporan, jadi tidak ada selisih).
  const totalCell = findCell(
    ringkasan,
    (cell) =>
      cell.value === report.summary.totalTickets &&
      ringkasan.getRow(cell.row).getCell(2).value === "Total"
  );
  assert.ok(totalCell, "total ringkasan Excel harus sama dengan total tiket DONE di database");

  const expectedTypes = report.gangguan.mitraColumns.length;
  const gangguan = loaded.getWorksheet("Gangguan");
  const headerRow = findCell(gangguan, (cell) => cell.value === "Jenis Gangguan");
  assert.ok(headerRow, "header matriks gangguan wajib ada");
  // Lebar matriks gangguan = No + Jenis + Jumlah + satu kolom per mitra.
  let headerCount = 0;
  gangguan.getRow(headerRow.row).eachCell({ includeEmpty: true }, () => {
    headerCount += 1;
  });
  assert.ok(
    headerCount >= 3 + expectedTypes,
    `matriks gangguan harus memuat ${expectedTypes} kolom mitra`
  );
});
