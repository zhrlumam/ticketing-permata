import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handleApiError } from "@/lib/api-response";
import { getOperationalReport } from "@/lib/operational-report-service";
import { prisma } from "@/lib/prisma";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getCurrentPeriodKey,
  isValidPeriodKey,
} from "@/lib/ticket-period";

const BORDER_COLOR = "FFD5DEEA";
const HEADER_FILL = "FFE8EEF9";
const TITLE_FILL = "FF1F4E78";

function applyBorder(cell) {
  cell.border = {
    top: { style: "thin", color: { argb: BORDER_COLOR } },
    left: { style: "thin", color: { argb: BORDER_COLOR } },
    bottom: { style: "thin", color: { argb: BORDER_COLOR } },
    right: { style: "thin", color: { argb: BORDER_COLOR } },
  };
}

function writeTitle(worksheet, row, col, span, text) {
  const cell = worksheet.getCell(row, col);
  cell.value = text;
  worksheet.mergeCells(row, col, row, col + span - 1);
  cell.font = { bold: true, size: 12, color: { argb: "FFFFFFFF" } };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: TITLE_FILL },
  };
  cell.alignment = { vertical: "middle", horizontal: "left" };

  for (let index = 0; index < span; index += 1) {
    applyBorder(worksheet.getCell(row, col + index));
  }

  worksheet.getRow(row).height = 22;
  return row + 1;
}

function writeHeader(worksheet, row, col, headers) {
  headers.forEach((header, index) => {
    const cell = worksheet.getCell(row, col + index);
    cell.value = header;
    cell.font = { bold: true, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true,
    };
    applyBorder(cell);
  });

  worksheet.getRow(row).height = 32;
  return row + 1;
}

function writeValues(worksheet, row, col, values, { bold = false, center = [] } = {}) {
  values.forEach((value, index) => {
    const cell = worksheet.getCell(row, col + index);
    cell.value = value;
    cell.font = { size: 10, bold };
    cell.alignment = {
      vertical: "middle",
      horizontal: center.includes(index) ? "center" : "left",
      wrapText: false,
    };
    applyBorder(cell);
  });

  return row + 1;
}

function writeTable(worksheet, row, col, { headers, rows, total, center = [] }) {
  let currentRow = writeHeader(worksheet, row, col, headers);

  for (const values of rows) {
    currentRow = writeValues(worksheet, currentRow, col, values, { center });
  }

  if (total) {
    currentRow = writeValues(worksheet, currentRow, col, total, {
      bold: true,
      center,
    });
  }

  return currentRow;
}

function numberedRows(rows) {
  return rows.map((row, index) => [index + 1, ...row]);
}

export async function GET(request) {
  const { user, error } = await authorizeApi(
    PERMISSIONS.REPORTS_OPERATIONAL_EXPORT
  );
  if (error) {
    return error;
  }

  const params = request.nextUrl.searchParams;
  const requestedPeriod = params.get("period");
  const periodKey = isValidPeriodKey(requestedPeriod)
    ? requestedPeriod
    : getCurrentPeriodKey();

  try {
    const report = await getOperationalReport({ periodKey });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PermataOps";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Laporan Operasional");

    const widths = [6, 30, 11, 12, 24, 12, 20, 14, 14, 14, 14, 14, 14, 14, 14];
    widths.forEach((width, index) => {
      worksheet.getColumn(index + 1).width = width;
    });

    worksheet.getCell(1, 1).value = "LAPORAN OPERASIONAL";
    worksheet.mergeCells(1, 1, 1, 12);
    worksheet.getCell(1, 1).font = {
      bold: true,
      size: 14,
      color: { argb: "FF1F4E78" },
    };
    worksheet.getCell(1, 1).alignment = {
      vertical: "middle",
      horizontal: "center",
    };
    worksheet.getRow(1).height = 26;

    worksheet.getCell(2, 1).value = `Periode: ${report.periodLabel} (${report.periodKey}) · Hanya tiket berstatus selesai (DONE)`;
    worksheet.mergeCells(2, 1, 2, 12);
    worksheet.getCell(2, 1).font = {
      italic: true,
      size: 10,
      color: { argb: "FF6B7280" },
    };
    worksheet.getCell(2, 1).alignment = { horizontal: "center" };

    let row = 4;
    row = writeTitle(worksheet, row, 1, 12, "Laporan Instalasi Baru");

    const sectionStart = row;

    let salesRow = writeTable(worksheet, row, 1, {
      headers: ["No", "Sales", "Jumlah", "Total Fee"],
      rows: numberedRows(
        report.instalasi.sales.map((item) => [
          item.name,
          item.count,
          item.totalFee,
        ])
      ),
      total: [
        "",
        "Total",
        report.instalasi.salesTotal,
        report.instalasi.salesTotalFee,
      ],
      center: [0, 2, 3],
    });

    let packageRow = writeTable(worksheet, salesRow + 1, 1, {
      headers: ["No", "Paket", "Jumlah", "Fee/Tiket", "Total Fee"],
      rows: numberedRows(
        report.instalasi.packages.map((item) => [
          item.name,
          item.count,
          item.fee,
          item.totalFee,
        ])
      ),
      total: [
        "",
        "Total",
        report.instalasi.packageTotal,
        "",
        report.instalasi.packageTotalFee,
      ],
      center: [0, 2, 3, 4],
    });

    let feeRow = writeTitle(worksheet, row, 8, 2, "Nilai Fee Sales");
    feeRow = writeTable(worksheet, feeRow, 8, {
      headers: ["Kecepatan", "Fee Sales"],
      rows: report.instalasi.feeSchedule.map((item) => [
        `${item.speedMbps} Mbps`,
        item.fee,
      ]),
      center: [0, 1],
    });

    let statusRow = writeTable(worksheet, row, 5, {
      headers: ["Status Pelanggan Baru", "Jumlah"],
      rows: report.instalasi.statuses.map((item) => [item.name, item.count]),
      total: ["Total", report.instalasi.statusTotal],
      center: [1],
    });

    let mitraRow = writeTable(worksheet, statusRow + 1, 5, {
      headers: ["Mitra", "Instalasi Baru", "Pelanggan", "Persentase"],
      rows: report.instalasi.mitra.map((item) => [
        item.name,
        item.instalasiBaru,
        item.customers,
        item.percentageLabel,
      ]),
      total: [
        "Total",
        report.instalasi.mitraTotal.instalasiBaru,
        report.instalasi.mitraTotal.customers,
        report.instalasi.mitraTotal.percentageLabel,
      ],
      center: [1, 2, 3],
    });

    row = Math.max(packageRow, mitraRow, feeRow, sectionStart) + 1;

    row = writeTitle(worksheet, row, 1, 12, "Laporan Khusus");

    row = writeTable(worksheet, row, 1, {
      headers: ["No", "Jenis", "Jumlah"],
      rows: numberedRows(
        report.laporanKhusus.types.map((item) => [item.name, item.count])
      ),
      total: ["", "Total", report.laporanKhusus.total],
      center: [0, 2],
    });

    row += 1;

    const lkTypes = report.laporanKhusus.types;
    const lkCenter = [
      0,
      2,
      ...lkTypes.map((type, index) => 3 + index),
    ];

    row = writeTable(worksheet, row, 1, {
      headers: [
        "No",
        "Mitra",
        "Jumlah Laporan Khusus",
        ...lkTypes.map((type) => type.name),
      ],
      rows: report.laporanKhusus.mitra.map((item, index) => [
        index + 1,
        item.name,
        item.total,
        ...lkTypes.map((type) => item.counts[type.name] || 0),
      ]),
      total: [
        "",
        "Total",
        report.laporanKhusus.mitraTotal.total,
        ...lkTypes.map(
          (type) => report.laporanKhusus.mitraTotal.counts[type.name] || 0
        ),
      ],
      center: lkCenter,
    });

    row += 1;

    row = writeTitle(worksheet, row, 1, 12, "Laporan Gangguan");

    const mitraHeaders = report.gangguan.mitraColumns.map((column) =>
      column.name === "Tanpa Mitra" ? column.name : `Mitra ${column.name}`
    );
    const matrixCenter = [0, 2, ...mitraHeaders.map((_, index) => 3 + index)];

    row = writeTable(worksheet, row, 1, {
      headers: ["No", "Gangguan", "Jumlah", ...mitraHeaders],
      rows: numberedRows(
        report.gangguan.types.map((item) => [
          item.name,
          item.count,
          ...item.byMitra,
        ])
      ),
      total: [
        "",
        "Total",
        report.gangguan.total,
        ...report.gangguan.mitraColumns.map((_, columnIndex) =>
          report.gangguan.types.reduce(
            (sum, item) => sum + (item.byMitra[columnIndex] || 0),
            0
          )
        ),
      ],
      center: matrixCenter,
    });

    row += 1;

    const summaryStart = row;

    let summaryRow = writeTable(worksheet, summaryStart, 1, {
      headers: ["No", "Mitra", "Gangguan", "Pelanggan", "Persentase"],
      rows: numberedRows(
        report.gangguan.mitra.map((item) => [
          item.name,
          item.gangguan,
          item.customers,
          item.percentageLabel,
        ])
      ),
      total: [
        "",
        "Total",
        report.gangguan.mitraTotal.gangguan,
        report.gangguan.mitraTotal.customers,
        report.gangguan.mitraTotal.percentageLabel,
      ],
      center: [0, 2, 3, 4],
    });

    let categoryRow = writeTable(worksheet, summaryStart, 7, {
      headers: ["Kategori Gangguan", "Jumlah"],
      rows: report.gangguan.categories.map((item) => [item.name, item.count]),
      total: ["Total", report.gangguan.categoryTotal],
      center: [1],
    });

    row = Math.max(summaryRow, categoryRow) + 1;

    row = writeTitle(worksheet, row, 1, 12, "Laporan Terminasi");

    row = writeTable(worksheet, row, 1, {
      headers: ["No", "Terminasi", "Jumlah"],
      rows: numberedRows(
        report.terminasi.odpTypes.map((item) => [item.name, item.count])
      ),
      total: ["", "Total", report.terminasi.total],
      center: [0, 2],
    });

    row += 1;
    worksheet.getCell(row, 1).value =
      "Catatan: Mitra pada laporan ini adalah data reseller. Persentase dihitung dari jumlah tiket dibanding total pelanggan mitra.";
    worksheet.mergeCells(row, 1, row, 12);
    worksheet.getCell(row, 1).font = {
      italic: true,
      size: 9,
      color: { argb: "FF6B7280" },
    };
    worksheet.getCell(row, 1).alignment = { vertical: "middle" };

    worksheet.pageSetup = {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.5,
        bottom: 0.5,
        header: 0.2,
        footer: 0.2,
      },
    };

    const buffer = await workbook.xlsx.writeBuffer();

    try {
      const meta = getRequestMeta(request);
      await recordAuditLog(prisma, {
        userId: user.id,
        action: "OPERATIONAL_REPORT_EXPORTED",
        entity: "OperationalReport",
        entityId: periodKey,
        newData: { periodKey, periodLabel: report.periodLabel },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    } catch (auditError) {
      console.error("Gagal mencatat audit export laporan operasional:", auditError);
    }

    const filename = `laporan-operasional-${periodKey}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal membuat export laporan operasional.");
  }
}
