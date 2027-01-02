import ExcelJS from "exceljs";
import { getPeriodRange } from "@/lib/ticket-period";

// Workbook export Laporan Operasional. Setiap jenis laporan memiliki
// worksheet sendiri dengan tabel-tabel tersusun vertikal (tidak berdampingan),
// sehingga tidak ada kolom yang tertimpa antar-tabel.

const BORDER_COLOR = "FFD5DEEA";
const HEADER_FILL = "FFE8EEF9";
const SECTION_FILL = "FFD9E2F3";
const ZEBRA_FILL = "FFF8FAFC";
const TOTAL_FILL = "FFEEF2F7";
const TITLE_FILL = "FFF0F4FA";

export const EXCEL_NUMBER_FORMATS = {
  integer: "#,##0",
  mbps: "#,##0.##",
  currency: '"Rp"#,##0',
  percent: "0.00%",
  date: "dd-mm-yyyy",
  dateTime: "dd-mm-yyyy hh:mm",
};

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function formatPeriodRangeText(periodKey) {
  try {
    const { start, end } = getPeriodRange(periodKey);
    const lastDay = new Date(end.getTime() - 1);
    return `${DATE_FORMATTER.format(start)} s.d. ${DATE_FORMATTER.format(lastDay)}`;
  } catch {
    return periodKey || "-";
  }
}

function applyBorder(cell) {
  cell.border = {
    top: { style: "thin", color: { argb: BORDER_COLOR } },
    left: { style: "thin", color: { argb: BORDER_COLOR } },
    bottom: { style: "thin", color: { argb: BORDER_COLOR } },
    right: { style: "thin", color: { argb: BORDER_COLOR } },
  };
}

function percentageFraction(item) {
  if (item && Number.isFinite(item.percentage)) {
    return item.percentage / 100;
  }
  const parsed = Number.parseFloat(String(item?.percentageLabel ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed / 100 : 0;
}

function createSheet(workbook, name, title, subtitle) {
  const worksheet = workbook.addWorksheet(name);
  worksheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };
  worksheet.views = [{ state: "frozen", ySplit: 3 }];

  worksheet.getCell(1, 1).value = title;
  worksheet.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF1F4E78" } };
  worksheet.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: TITLE_FILL } };
  worksheet.getCell(1, 1).alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(1).height = 28;

  worksheet.getCell(2, 1).value = subtitle;
  worksheet.getCell(2, 1).font = { italic: true, size: 10, color: { argb: "FF4B5563" } };
  worksheet.getCell(2, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: TITLE_FILL } };
  worksheet.getCell(2, 1).alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(2).height = 20;

  return { worksheet, maxColumns: 1 };
}

/**
 * Menulis satu tabel: baris judul bagian, header kolom, baris data, dan
 * (opsional) baris total. Mengembalikan baris kosong berikutnya.
 * columns: [{ header, width, format?, align?: "left"|"center"|"right" }]
 */
function addTable(sheet, startRow, { title, columns, rows, total = null }) {
  const { worksheet } = sheet;
  const columnCount = columns.length;
  sheet.maxColumns = Math.max(sheet.maxColumns, columnCount);

  columns.forEach((column, index) => {
    const excelColumn = worksheet.getColumn(index + 1);
    excelColumn.width = Math.max(excelColumn.width || 0, column.width || 14);
  });

  let row = startRow;

  // Judul bagian
  worksheet.mergeCells(row, 1, row, columnCount);
  const titleCell = worksheet.getCell(row, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 11, color: { argb: "FF1F4E78" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SECTION_FILL } };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  for (let index = 0; index < columnCount; index += 1) {
    const cell = worksheet.getCell(row, index + 1);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SECTION_FILL } };
    applyBorder(cell);
  }
  worksheet.getRow(row).height = 20;
  row += 1;

  // Header kolom (Bahasa Indonesia, konsisten di semua sheet)
  columns.forEach((column, index) => {
    const cell = worksheet.getCell(row, index + 1);
    cell.value = column.header;
    cell.font = { bold: true, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    applyBorder(cell);
  });
  worksheet.getRow(row).height = 32;
  row += 1;

  const writeDataRow = (values, { bold = false, isZebra = false, isTotal = false } = {}) => {
    const isNumericFormat = (fmt) =>
      fmt === EXCEL_NUMBER_FORMATS.integer ||
      fmt === EXCEL_NUMBER_FORMATS.currency ||
      fmt === EXCEL_NUMBER_FORMATS.percent;

    values.forEach((value, index) => {
      const column = columns[index];
      const cell = worksheet.getCell(row, index + 1);
      cell.value = value ?? null;
      cell.font = { size: 10, bold, color: { argb: isTotal ? "FF1F4E78" : "FF111827" } };
      if (isTotal) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TOTAL_FILL } };
      } else if (isZebra) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_FILL } };
      }
      if (column.format) cell.numFmt = column.format;
      cell.alignment = {
        vertical: "middle",
        horizontal:
          column.align === "center"
            ? "center"
            : column.align === "right"
              ? "right"
              : "left",
        wrapText: !isNumericFormat(column.format),
      };
      applyBorder(cell);
    });
    worksheet.getRow(row).height = isTotal ? 22 : 20;
    row += 1;
  };

  if (!rows || rows.length === 0) {
    worksheet.mergeCells(row, 1, row, columnCount);
    const cell = worksheet.getCell(row, 1);
    cell.value = "Belum ada data pada periode ini.";
    cell.font = { italic: true, size: 10, color: { argb: "FF6B7280" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    for (let index = 0; index < columnCount; index += 1) {
      applyBorder(worksheet.getCell(row, index + 1));
    }
    worksheet.getRow(row).height = 20;
    row += 1;
  } else {
    rows.forEach((values, rowIndex) => {
      writeDataRow(values, { isZebra: rowIndex % 2 === 1 });
    });
  }

  if (total) {
    writeDataRow(total, { bold: true, isTotal: true });
  }

  return row + 1;
}

function numbered(rows) {
  return rows.map((row, index) => [index + 1, ...row]);
}

const col = {
  no: { header: "No", width: 6, format: EXCEL_NUMBER_FORMATS.integer, align: "center" },
  label: (header, width = 30) => ({ header, width, align: "left" }),
  count: (header = "Jumlah Tiket") => ({
    header,
    width: 16,
    format: EXCEL_NUMBER_FORMATS.integer,
    align: "right",
  }),
  mbps: (header = "Total Mbps") => ({
    header,
    width: 14,
    format: EXCEL_NUMBER_FORMATS.mbps,
    align: "right",
  }),
  currency: (header, width = 18) => ({
    header,
    width,
    format: EXCEL_NUMBER_FORMATS.currency,
    align: "right",
  }),
  percent: (header = "Persentase") => ({
    header,
    width: 14,
    format: EXCEL_NUMBER_FORMATS.percent,
    align: "right",
  }),
};

function finishSheet(sheet) {
  const { worksheet } = sheet;
  for (let colIndex = 1; colIndex <= sheet.maxColumns; colIndex += 1) {
    const titleCell = worksheet.getCell(1, colIndex);
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TITLE_FILL } };
    const subtitleCell = worksheet.getCell(2, colIndex);
    subtitleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TITLE_FILL } };
    subtitleCell.border = {
      bottom: { style: "medium", color: { argb: "FF1F4E78" } },
    };
  }
  worksheet.mergeCells(1, 1, 1, sheet.maxColumns);
  worksheet.mergeCells(2, 1, 2, sheet.maxColumns);
}

function buildRingkasanSheet(workbook, report, subtitle) {
  const sheet = createSheet(
    workbook,
    "Ringkasan",
    "LAPORAN OPERASIONAL — RINGKASAN",
    subtitle
  );
  const { worksheet } = sheet;
  let row = 4;

  const { start, end } = getPeriodRange(report.periodKey);
  const infoRows = [
    ["Periode", `${report.periodLabel} (${report.periodKey})`],
    ["Tanggal Mulai Periode", start],
    ["Tanggal Selesai Periode", new Date(end.getTime() - 1)],
    ["Tanggal Export", new Date()],
    ["Kriteria", "Hanya tiket berstatus selesai (DONE)"],
    ["Total Mbps Sales", report.summary.salesMbpsTotal ?? 0],
    ["Total Fee Sales", report.summary.salesFeeTotal ?? 0],
  ];

  worksheet.mergeCells(row, 1, row, 2);
  const infoTitle = worksheet.getCell(row, 1);
  infoTitle.value = "Informasi Laporan";
  infoTitle.font = { bold: true, size: 11, color: { argb: "FF1F4E78" } };
  infoTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SECTION_FILL } };
  applyBorder(worksheet.getCell(row, 1));
  applyBorder(worksheet.getCell(row, 2));
  row += 1;

  for (const [label, value] of infoRows) {
    const labelCell = worksheet.getCell(row, 1);
    labelCell.value = label;
    labelCell.font = { size: 10, bold: true };
    labelCell.alignment = { vertical: "middle" };
    applyBorder(labelCell);

    const valueCell = worksheet.getCell(row, 2);
    valueCell.value = value;
    valueCell.font = { size: 10 };
    valueCell.alignment = { vertical: "middle", wrapText: true };
    if (value instanceof Date) {
      valueCell.numFmt =
        label === "Tanggal Export"
          ? EXCEL_NUMBER_FORMATS.dateTime
          : EXCEL_NUMBER_FORMATS.date;
    } else if (label === "Total Fee Sales") {
      valueCell.numFmt = EXCEL_NUMBER_FORMATS.currency;
      valueCell.alignment = { vertical: "middle", horizontal: "right" };
    } else if (label === "Total Mbps Sales") {
      valueCell.numFmt = EXCEL_NUMBER_FORMATS.mbps;
      valueCell.alignment = { vertical: "middle", horizontal: "right" };
    }
    applyBorder(valueCell);
    row += 1;
  }

  worksheet.getColumn(1).width = 24;
  worksheet.getColumn(2).width = 42;
  sheet.maxColumns = Math.max(sheet.maxColumns, 2);
  row += 1;

  row = addTable(sheet, row, {
    title: "Jumlah Tiket Selesai per Jenis Laporan",
    columns: [col.no, col.label("Jenis Laporan", 34), col.count("Jumlah Tiket Selesai")],
    rows: numbered([
      ["Instalasi", report.instalasi.totalTickets],
      ["Laporan Khusus", report.laporanKhusus.total],
      ["Gangguan (Maintenance)", report.gangguan.total],
      ["Pemeliharaan", report.pemeliharaan?.total ?? 0],
      ["Terminasi", report.terminasi.total],
    ]),
    total: ["", "Total", report.summary.totalTickets],
  });

  finishSheet(sheet);
  return row;
}

function buildInstalasiSheet(workbook, report, subtitle) {
  const sheet = createSheet(workbook, "Instalasi Baru", "LAPORAN OPERASIONAL — INSTALASI BARU", subtitle);
  const data = report.instalasi;
  let row = 4;

  row = addTable(sheet, row, {
    title: "Rekap per Sales",
    columns: [
      col.no,
      col.label("Sales", 30),
      col.count("Jumlah Tiket"),
      col.mbps("Total Mbps"),
      col.currency("Total Fee"),
    ],
    rows: numbered(
      data.sales.map((item) => [
        item.name,
        item.count,
        item.totalMbps ?? 0,
        item.totalFee,
      ])
    ),
    total: [
      "",
      "Total",
      data.salesTotal,
      data.salesTotalMbps ?? 0,
      data.salesTotalFee,
    ],
  });

  row = addTable(sheet, row, {
    title: "Rekap Fee Sales per Kecepatan (Mbps)",
    columns: [
      col.no,
      col.label("Kecepatan", 20),
      col.currency("Fee per Tiket"),
      col.count("Jumlah Tiket"),
      col.currency("Total Fee"),
    ],
    rows: numbered(
      (data.speeds || []).map((item) => [
        item.label,
        item.feeMixed ? "Beragam" : item.fee !== null ? item.fee : "-",
        item.count,
        item.totalFee,
      ])
    ),
    total: [
      "",
      "Total",
      null,
      data.speedTotal ?? 0,
      data.speedTotalFee ?? 0,
    ],
  });

  row = addTable(sheet, row, {
    title: "Rekap per Paket",
    columns: [
      col.no,
      col.label("Nama Paket", 30),
      col.count("Jumlah Tiket"),
      col.currency("Fee per Tiket"),
      col.currency("Total Fee"),
    ],
    rows: numbered(
      data.packages.map((item) => [
        item.name,
        item.count,
        item.feeMixed ? "Beragam" : item.fee ? item.fee : "-",
        item.totalFee,
      ])
    ),
    total: ["", "Total", data.packageTotal, null, data.packageTotalFee],
  });

  row = addTable(sheet, row, {
    title: "Status Pelanggan Baru",
    columns: [col.no, col.label("Status Pelanggan Baru", 30), col.count("Jumlah Tiket")],
    rows: numbered(data.statuses.map((item) => [item.name, item.count])),
    total: ["", "Total", data.statusTotal],
  });

  row = addTable(sheet, row, {
    title: "Nilai Fee Sales",
    columns: [
      col.no,
      col.label("Paket Internet", 30),
      col.currency("Fee per Tiket"),
    ],
    rows: numbered(
      data.feeSchedule.map((item) => [
        item.name ||
          (item.speedMbps !== null && item.speedMbps !== undefined
            ? `${item.speedMbps} Mbps`
            : "-"),
        item.fee,
      ])
    ),
  });

  row = addTable(sheet, row, {
    title: "Rekap per Mitra (Reseller)",
    columns: [
      col.no,
      col.label("Mitra (Reseller)", 30),
      col.count("Jumlah Instalasi Baru"),
      col.mbps("Total Mbps"),
      col.currency("Total Fee"),
      col.count("Jumlah Pelanggan"),
      col.percent("Persentase"),
    ],
    rows: numbered(
      data.mitra.map((item) => [
        item.name,
        item.instalasiBaru,
        item.totalMbps ?? 0,
        item.totalFee ?? 0,
        item.customers,
        percentageFraction(item),
      ])
    ),
    total: [
      "",
      "Total",
      data.mitraTotal.instalasiBaru,
      data.mitraTotal.totalMbps ?? 0,
      data.mitraTotal.totalFee ?? 0,
      data.mitraTotal.customers,
      percentageFraction(data.mitraTotal),
    ],
  });

  const matrix = data.mitraPackages || {
    columns: [],
    rows: [],
    totals: { counts: {}, fees: {}, total: 0, totalFee: 0 },
  };
  row = addTable(sheet, row, {
    title: "Rekap Tiket Instalasi Baru per Mitra per Paket",
    columns: [
      col.no,
      col.label("Mitra (Reseller)", 30),
      ...matrix.columns.map((column) => ({
        header: column.name,
        width: 16,
        format: EXCEL_NUMBER_FORMATS.integer,
        align: "right",
      })),
      col.count("Jumlah"),
      col.currency("Total Fee"),
    ],
    rows: numbered(
      matrix.rows.map((item) => [
        item.name,
        ...matrix.columns.map((column) => item.counts[column.key] || 0),
        item.total,
        item.totalFee ?? 0,
      ])
    ),
    total: [
      "",
      "Total",
      ...matrix.columns.map((column) => matrix.totals.counts[column.key] || 0),
      matrix.totals.total ?? 0,
      matrix.totals.totalFee ?? 0,
    ],
  });

  row = addTable(sheet, row, {
    title: "Rekap Fee Sales Instalasi Baru per Mitra per Paket",
    columns: [
      col.no,
      col.label("Mitra (Reseller)", 30),
      ...matrix.columns.map((column) => ({
        header: `Fee ${column.name}`,
        width: 18,
        format: EXCEL_NUMBER_FORMATS.currency,
        align: "right",
      })),
      col.currency("Total Fee"),
    ],
    rows: numbered(
      matrix.rows.map((item) => [
        item.name,
        ...matrix.columns.map((column) => item.fees?.[column.key] || 0),
        item.totalFee ?? 0,
      ])
    ),
    total: [
      "",
      "Total",
      ...matrix.columns.map((column) => matrix.totals.fees?.[column.key] || 0),
      matrix.totals.totalFee ?? 0,
    ],
  });

  finishSheet(sheet);
  return row;
}

function buildLaporanKhususSheet(workbook, report, subtitle) {
  const sheet = createSheet(
    workbook,
    "Laporan Khusus",
    "LAPORAN OPERASIONAL — LAPORAN KHUSUS",
    subtitle
  );
  const data = report.laporanKhusus;
  let row = 4;

  row = addTable(sheet, row, {
    title: "Rekap per Jenis",
    columns: [col.no, col.label("Jenis Laporan Khusus", 34), col.count("Jumlah Laporan")],
    rows: numbered(data.types.map((item) => [item.name, item.count])),
    total: ["", "Total", data.total],
  });

  row = addTable(sheet, row, {
    title: "Rekap per Mitra (Reseller)",
    columns: [
      col.no,
      col.label("Mitra (Reseller)", 30),
      col.count("Jumlah Laporan Khusus"),
      ...data.types.map((type) => col.count(type.name)),
    ],
    rows: numbered(
      data.mitra.map((item) => [
        item.name,
        item.total,
        ...data.types.map((type) => item.counts[type.name] || 0),
      ])
    ),
    total: [
      "",
      "Total",
      data.mitraTotal.total,
      ...data.types.map((type) => data.mitraTotal.counts[type.name] || 0),
    ],
  });

  finishSheet(sheet);
  return row;
}

function buildGangguanSheet(workbook, report, subtitle) {
  const sheet = createSheet(workbook, "Gangguan", "LAPORAN OPERASIONAL — GANGGUAN", subtitle);
  const data = report.gangguan;
  let row = 4;

  const mitraHeaders = data.mitraColumns.map((column) =>
    column.name === "Tanpa Mitra" ? column.name : `Mitra ${column.name}`
  );

  row = addTable(sheet, row, {
    title: "Rekap Gangguan per Mitra (Reseller)",
    columns: [
      col.no,
      col.label("Jenis Gangguan", 32),
      col.count("Jumlah Gangguan"),
      ...mitraHeaders.map((header) => col.count(header)),
    ],
    rows: numbered(
      data.types.map((item) => [item.name, item.count, ...item.byMitra])
    ),
    total: [
      "",
      "Total",
      data.total,
      ...data.mitraColumns.map((_, columnIndex) =>
        data.types.reduce((sum, item) => sum + (item.byMitra[columnIndex] || 0), 0)
      ),
    ],
  });

  row = addTable(sheet, row, {
    title: "Gangguan per Mitra (Reseller)",
    columns: [
      col.no,
      col.label("Mitra (Reseller)", 30),
      col.count("Jumlah Gangguan"),
      col.count("Jumlah Pelanggan"),
      col.percent("Persentase"),
    ],
    rows: numbered(
      data.mitra.map((item) => [
        item.name,
        item.gangguan,
        item.customers,
        percentageFraction(item),
      ])
    ),
    total: [
      "",
      "Total",
      data.mitraTotal.gangguan,
      data.mitraTotal.customers,
      percentageFraction(data.mitraTotal),
    ],
  });

  row = addTable(sheet, row, {
    title: "Kategori Gangguan",
    columns: [col.no, col.label("Kategori Gangguan", 30), col.count("Jumlah Gangguan")],
    rows: numbered(data.categories.map((item) => [item.name, item.count])),
    total: ["", "Total", data.categoryTotal],
  });

  finishSheet(sheet);
  return row;
}

function buildPemeliharaanSheet(workbook, report, subtitle) {
  const sheet = createSheet(
    workbook,
    "Pemeliharaan",
    "LAPORAN OPERASIONAL — PEMELIHARAAN",
    subtitle
  );
  const data = report.pemeliharaan || {
    total: 0,
    byJobType: [],
    byObject: [],
    byLocation: [],
    byPriority: [],
    rows: [],
  };
  let row = 4;

  row = addTable(sheet, row, {
    title: "Rekap Pemeliharaan per Jenis Pekerjaan",
    columns: [col.no, col.label("Jenis Pekerjaan", 32), col.count("Jumlah")],
    rows: numbered(data.byJobType.map((item) => [item.name, item.count])),
    total: ["", "Total", data.total],
  });

  row = addTable(sheet, row, {
    title: "Rekap Pemeliharaan per Objek",
    columns: [col.no, col.label("Objek", 32), col.count("Jumlah")],
    rows: numbered(data.byObject.map((item) => [item.name, item.count])),
    total: ["", "Total", data.total],
  });

  row = addTable(sheet, row, {
    title: "Rekap Pemeliharaan per Lokasi",
    columns: [col.no, col.label("Lokasi", 32), col.count("Jumlah")],
    rows: numbered(
      (data.byLocation || []).map((item) => [item.name, item.count])
    ),
    total: ["", "Total", data.total],
  });

  row = addTable(sheet, row, {
    title: "Rekap Pemeliharaan per Prioritas",
    columns: [col.no, col.label("Prioritas", 32), col.count("Jumlah")],
    rows: numbered(
      (data.byPriority || []).map((item) => [item.name, item.count])
    ),
    total: ["", "Total", data.total],
  });

  row = addTable(sheet, row, {
    title: "Daftar Tiket Pemeliharaan Selesai",
    columns: [
      col.no,
      col.label("No Tiket", 16),
      col.label("Jenis Pekerjaan", 26),
      col.label("Objek", 24),
      col.label("Nama / ID Objek", 26),
      col.label("Lokasi", 26),
      col.label("Prioritas", 12),
      col.label("Teknisi", 24),
      col.label("Status", 12),
    ],
    rows: numbered(
      data.rows.map((item) => [
        item.ticketNumber,
        item.jenisPemeliharaan,
        item.objek,
        item.namaObjek,
        item.lokasi,
        item.prioritas,
        item.teknisi,
        item.status,
      ])
    ),
  });

  finishSheet(sheet);
  return row;
}

function buildTerminasiSheet(workbook, report, subtitle) {
  const sheet = createSheet(workbook, "Terminasi", "LAPORAN OPERASIONAL — TERMINASI", subtitle);
  const data = report.terminasi;
  let row = 4;

  row = addTable(sheet, row, {
    title: "Rekap Terminasi per Tipe ODP",
    columns: [col.no, col.label("Tipe ODP", 30), col.count("Jumlah Terminasi")],
    rows: numbered(data.odpTypes.map((item) => [item.name, item.count])),
    total: ["", "Total", data.total],
  });

  finishSheet(sheet);
  return row;
}

/**
 * Membangun workbook Laporan Operasional dari hasil getOperationalReport().
 * Data yang ditulis persis sama dengan yang ditampilkan halaman laporan
 * untuk periode yang sama (service yang sama dipakai halaman dan export).
 */
export function buildOperationalReportWorkbook(report) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PermataOps";
  workbook.created = new Date();

  const rangeText = formatPeriodRangeText(report.periodKey);
  const printedAt = DATE_FORMATTER.format(new Date());
  const subtitle = `Periode: ${report.periodLabel} (${report.periodKey}) · ${rangeText} · Hanya tiket berstatus selesai (DONE) · Dicetak: ${printedAt}`;

  buildRingkasanSheet(workbook, report, subtitle);
  buildInstalasiSheet(workbook, report, subtitle);
  buildLaporanKhususSheet(workbook, report, subtitle);
  buildGangguanSheet(workbook, report, subtitle);
  buildPemeliharaanSheet(workbook, report, subtitle);
  buildTerminasiSheet(workbook, report, subtitle);

  return workbook;
}
