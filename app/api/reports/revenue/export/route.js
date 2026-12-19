import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handleApiError } from "@/lib/api-response";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import { authorizeApi } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getRevenueEntriesForExport,
  getRevenueReport,
} from "@/lib/revenue-service";
import { isValidPeriodKey } from "@/lib/ticket-period";

const BORDER_COLOR = "FFD5DEEA";
const HEADER_FILL = "FFE8EEF9";

function applyBorder(cell) {
  cell.border = {
    top: { style: "thin", color: { argb: BORDER_COLOR } },
    left: { style: "thin", color: { argb: BORDER_COLOR } },
    bottom: { style: "thin", color: { argb: BORDER_COLOR } },
    right: { style: "thin", color: { argb: BORDER_COLOR } },
  };
}

function writeHeader(worksheet, row, headers) {
  headers.forEach((header, index) => {
    const cell = worksheet.getCell(row, index + 1);
    cell.value = header;
    cell.font = { bold: true, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    applyBorder(cell);
  });
  worksheet.getRow(row).height = 30;
  return row + 1;
}

function writeRow(worksheet, row, values, { bold = false } = {}) {
  values.forEach((value, index) => {
    const cell = worksheet.getCell(row, index + 1);
    cell.value = value;
    cell.font = { size: 10, bold };
    cell.alignment = { vertical: "middle" };
    applyBorder(cell);
  });
  return row + 1;
}

export async function GET(request) {
  const { user, error } = await authorizeApi(
    PERMISSIONS.REPORTS_REVENUE_EXPORT,
    "reports-revenue"
  );
  if (error) {
    return error;
  }

  const periodKey = request.nextUrl.searchParams.get("period");
  if (!isValidPeriodKey(periodKey)) {
    return NextResponse.json(
      { success: false, message: "Periode tidak valid." },
      { status: 400 }
    );
  }

  try {
    const report = await getRevenueReport({ periodKey });
    const entries = await getRevenueEntriesForExport(periodKey);

    if (!report.hasData || !entries) {
      return NextResponse.json(
        { success: false, message: "Belum ada data omset untuk periode ini." },
        { status: 404 }
      );
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PermataOps";
    workbook.created = new Date();

    // Sheet 1: Rekap per reseller
    const summary = workbook.addWorksheet("Rekap Reseller");
    [6, 26, 14, 20, 14].forEach((width, index) => {
      summary.getColumn(index + 1).width = width;
    });
    summary.getCell(1, 1).value = `OMSET PERIODE ${report.periodLabel.toUpperCase()}`;
    summary.mergeCells(1, 1, 1, 5);
    summary.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF1F4E78" } };
    summary.getRow(1).height = 26;

    let row = 3;
    row = writeHeader(summary, row, [
      "No",
      "Reseller",
      "Pelanggan Bayar",
      "Omset (Rp)",
      "Kontribusi",
    ]);
    report.byReseller.forEach((item, index) => {
      row = writeRow(summary, row, [
        index + 1,
        item.name,
        item.count,
        item.total,
        `${item.share.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`,
      ]);
      summary.getCell(row - 1, 4).numFmt = '#,##0';
    });
    row = writeRow(
      summary,
      row,
      ["", "Total", report.summary.entryCount, report.summary.totalAmount, "100%"],
      { bold: true }
    );
    summary.getCell(row - 1, 4).numFmt = '#,##0';

    // Sheet 2: Rekap per paket
    const byPackage = workbook.addWorksheet("Rekap Paket");
    [6, 34, 14, 20].forEach((width, index) => {
      byPackage.getColumn(index + 1).width = width;
    });
    let pkgRow = 1;
    pkgRow = writeHeader(byPackage, pkgRow, ["No", "Paket", "Pelanggan", "Omset (Rp)"]);
    report.byPackage.forEach((item, index) => {
      pkgRow = writeRow(byPackage, pkgRow, [index + 1, item.name, item.count, item.total]);
      byPackage.getCell(pkgRow - 1, 4).numFmt = '#,##0';
    });

    // Sheet 3: Rekap per area
    const byArea = workbook.addWorksheet("Rekap Area");
    [6, 26, 14, 20, 14, 20].forEach((width, index) => {
      byArea.getColumn(index + 1).width = width;
    });
    let areaRow = 1;
    areaRow = writeHeader(byArea, areaRow, [
      "No",
      "Area",
      "Pelanggan",
      "Omset (Rp)",
      "Kontribusi",
      "Δ vs Periode Sebelumnya (Rp)",
    ]);
    report.byArea.forEach((item, index) => {
      areaRow = writeRow(byArea, areaRow, [
        index + 1,
        item.name,
        item.count,
        item.total,
        `${item.share.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`,
        item.deltaAmount ?? "-",
      ]);
      byArea.getCell(areaRow - 1, 4).numFmt = '#,##0';
      if (typeof item.deltaAmount === "number") {
        byArea.getCell(areaRow - 1, 6).numFmt = '#,##0';
      }
    });

    // Sheet 4: Pelanggan tidak bayar vs periode sebelumnya
    if (report.customerComparison) {
      const lost = workbook.addWorksheet("Tidak Bayar");
      [6, 32, 28, 24, 12, 28, 20].forEach((width, index) => {
        lost.getColumn(index + 1).width = width;
      });
      let lostRow = 1;
      lostRow = writeHeader(lost, lostRow, [
        "No",
        "Nama Pelanggan",
        "Username",
        "Reseller",
        "Area",
        "Paket",
        `Bayar Terakhir ${report.customerComparison.previousPeriodLabel} (Rp)`,
      ]);
      report.customerComparison.lostCustomers.forEach((customer, index) => {
        lostRow = writeRow(lost, lostRow, [
          index + 1,
          customer.customerName,
          customer.username || "-",
          customer.resellerName,
          customer.areaCode,
          customer.packageName || "-",
          customer.amount,
        ]);
        lost.getCell(lostRow - 1, 7).numFmt = '#,##0';
      });
    }

    // Sheet 5: Detail pelanggan
    const detail = workbook.addWorksheet("Detail");
    [6, 12, 32, 28, 24, 28, 12, 18, 20].forEach((width, index) => {
      detail.getColumn(index + 1).width = width;
    });
    let detailRow = 1;
    detailRow = writeHeader(detail, detailRow, [
      "No",
      "Baris File",
      "Nama Pelanggan",
      "Username",
      "Reseller",
      "Paket",
      "Area",
      "Harga Jual (Rp)",
      "Duplikat Username",
    ]);
    entries.forEach((entry, index) => {
      detailRow = writeRow(detail, detailRow, [
        index + 1,
        entry.rowNumber,
        entry.customerName,
        entry.username || "-",
        entry.resellerName,
        entry.packageName || "-",
        entry.areaCode || "-",
        Number(entry.amount),
        entry.isDuplicateUsername ? "Ya" : "-",
      ]);
      detail.getCell(detailRow - 1, 8).numFmt = '#,##0';
    });
    detail.freezeViews = { state: "frozen", ySplit: 1 };

    const buffer = await workbook.xlsx.writeBuffer();

    try {
      const meta = getRequestMeta(request);
      await recordAuditLog(prisma, {
        userId: user.id,
        action: "REVENUE_EXPORTED",
        entity: "RevenueImport",
        entityId: periodKey,
        newData: {
          periodKey,
          periodLabel: report.periodLabel,
          totalAmount: report.summary.totalAmount,
          entryCount: report.summary.entryCount,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    } catch (auditError) {
      console.error("Gagal mencatat audit export omset:", auditError);
    }

    const filename = `omset-${periodKey}.xlsx`;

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
    return handleApiError(err, "Gagal membuat export omset.");
  }
}
