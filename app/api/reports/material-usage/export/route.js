import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handleApiError } from "@/lib/api-response";
import {
  getMaterialUsageExportRows,
  getResellerMaterialSummary,
} from "@/lib/material-report-service";
import { authorizeApi } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getCurrentPeriodKey,
  getPeriodLabel,
  isValidPeriodKey,
} from "@/lib/ticket-period";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";

function styleHeaderRow(row) {
  row.font = { bold: true };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE8EEF9" },
  };
  row.alignment = { vertical: "middle" };
}

function buildResellerSheets(workbook, summary, periodLabel) {
  const resellerSheet = workbook.addWorksheet("Rekap per Reseller");
  resellerSheet.columns = [
    { header: "Mitra (Reseller)", key: "name", width: 24 },
    { header: "Tiket", key: "tickets", width: 10 },
    { header: "Baris Pemakaian", key: "lines", width: 16 },
    { header: "Baris Kantor", key: "officeLines", width: 14 },
    { header: "Baris Reseller", key: "resellerLines", width: 14 },
    { header: "Total per Satuan", key: "totals", width: 20 },
    { header: "Material yang Dipakai", key: "materials", width: 60 },
  ];
  styleHeaderRow(resellerSheet.getRow(1));

  if (summary.resellers.length === 0) {
    resellerSheet.addRow({ name: "Belum ada pemakaian material mitra" });
  } else {
    for (const reseller of summary.resellers) {
      resellerSheet.addRow({
        name: reseller.name,
        tickets: reseller.ticketCount,
        lines: reseller.lineCount,
        officeLines: reseller.officeLineCount ?? 0,
        resellerLines: reseller.resellerLineCount ?? 0,
        totals:
          reseller.totalByUnit
            .map((entry) => `${entry.totalLabel} ${entry.unit}`)
            .join(", ") || "-",
        materials: reseller.items
          .map(
            (item) =>
              `${item.name} ${item.quantityLabel} ${item.unit}` +
              (item.returnedTotal > 0 ? ` (retur ${item.returnedLabel})` : "")
          )
          .join("; "),
      });
    }
    resellerSheet.addRow({
      name: "Total",
      tickets: summary.totals.ticketCount,
      lines: summary.totals.lineCount,
      officeLines: summary.totals.officeLineCount ?? 0,
      resellerLines: summary.totals.resellerLineCount ?? 0,
      totals:
        summary.totals.totalByUnit
          .map((entry) => `${entry.totalLabel} ${entry.unit}`)
          .join(", ") || "-",
      materials: `${summary.totals.materialCount} jenis material`,
    });
    resellerSheet.lastRow.font = { bold: true };
  }

  resellerSheet.views = [{ state: "frozen", ySplit: 1 }];

  const matrixSheet = workbook.addWorksheet("Matriks Material");
  matrixSheet.columns = [
    { header: "Kode", key: "code", width: 14 },
    { header: "Material", key: "name", width: 28 },
    { header: "Satuan", key: "unit", width: 10 },
    { header: "Total", key: "total", width: 12 },
    ...summary.resellerColumns.map((column) => ({
      header: column.name,
      key: `reseller_${column.key}`,
      width: 18,
    })),
  ];
  styleHeaderRow(matrixSheet.getRow(1));
  matrixSheet.getRow(1).alignment = { vertical: "middle", wrapText: true };

  if (summary.materials.length === 0) {
    matrixSheet.addRow({ name: "Belum ada pemakaian material mitra" });
  } else {
    for (const material of summary.materials) {
      const row = {
        code: material.code || "-",
        name: material.name,
        unit: material.unit,
        total: material.totalLabel,
      };
      for (const column of summary.resellerColumns) {
        row[`reseller_${column.key}`] =
          material.byReseller[column.key] || "-";
      }
      matrixSheet.addRow(row);
    }
    const totalRow = {
      name: "Total",
      total: summary.totals.totalByUnit
        .map((entry) => `${entry.totalLabel} ${entry.unit}`)
        .join(", "),
    };
    for (const column of summary.resellerColumns) {
      const reseller = summary.resellers.find(
        (item) => item.key === column.key
      );
      totalRow[`reseller_${column.key}`] =
        reseller?.totalByUnit
          .map((entry) => `${entry.totalLabel} ${entry.unit}`)
          .join(", ") || "-";
    }
    const row = matrixSheet.addRow(totalRow);
    row.font = { bold: true };
  }

  matrixSheet.views = [{ state: "frozen", ySplit: 1 }];
  matrixSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: matrixSheet.columnCount },
  };

  // Catatan periode di baris terakhir agar judul/header tetap rapi.
  const noteRow = resellerSheet.addRow([`Periode: ${periodLabel}`]);
  noteRow.font = { italic: true, color: { argb: "FF6B7280" } };
}

export async function GET(request) {
  const { user, error } = await authorizeApi(
    PERMISSIONS.REPORTS_MATERIAL_EXPORT,
    "reports-material"
  );
  if (error) {
    return error;
  }

  const params = request.nextUrl.searchParams;
  const requestedPeriod = params.get("period");
  const periodKey = isValidPeriodKey(requestedPeriod)
    ? requestedPeriod
    : getCurrentPeriodKey();
  const type = params.get("type") || "all";
  const source = params.get("source") || "all";
  const search = (params.get("search") || "").trim().slice(0, 100);

  try {
    await carryOverUnfinishedTickets();

    const [rows, resellerSummary] = await Promise.all([
      getMaterialUsageExportRows({
        periodKey,
        type,
        search,
        source,
      }),
      getResellerMaterialSummary({ periodKey, type, search, source }),
    ]);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PermataOps";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Penggunaan Material");
    const periodLabel = getPeriodLabel(periodKey);

    worksheet.columns = [
      { header: "Tanggal", key: "dateLabel", width: 22 },
      { header: "Periode", key: "periodLabel", width: 18 },
      { header: "Nomor Tiket", key: "ticketNumber", width: 16 },
      { header: "Jenis Tiket", key: "ticketTypeLabel", width: 16 },
      { header: "Pelanggan / Aktivitas", key: "customerName", width: 32 },
      { header: "Teknisi", key: "technicians", width: 24 },
      { header: "Kode Material", key: "itemCode", width: 16 },
      { header: "Nama Material", key: "itemName", width: 28 },
      { header: "Kategori", key: "categoryName", width: 18 },
      { header: "Gudang", key: "locationName", width: 20 },
      { header: "Sumber", key: "sourceLabel", width: 18 },
      { header: "Reseller", key: "resellerName", width: 20 },
      { header: "Jumlah", key: "quantity", width: 12 },
      { header: "Satuan", key: "itemUnit", width: 10 },
      { header: "Status Stok", key: "status", width: 18 },
      { header: "Catatan", key: "notes", width: 32 },
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE8EEF9" },
    };
    headerRow.alignment = { vertical: "middle" };

    for (const row of rows) {
      worksheet.addRow({
        dateLabel: row.dateLabel || "-",
        periodLabel,
        ticketNumber: row.ticketNumber,
        ticketTypeLabel: row.ticketTypeLabel,
        customerName: row.customerName || "-",
        technicians:
          row.technicians.length > 0
            ? row.technicians.join(", ")
            : "Belum diambil",
        itemCode: row.itemCode || "-",
        itemName: row.itemName,
        categoryName:
          row.categoryName ||
          (row.resellerName ? `Reseller: ${row.resellerName}` : "-"),
        locationName: row.locationName || "-",
        sourceLabel: row.sourceLabel || "-",
        resellerName: row.resellerName || "-",
        quantity: row.quantity,
        itemUnit: row.itemUnit,
        status:
          row.source === "RESELLER"
            ? "Material Reseller"
            : row.isDeducted
              ? "Sudah dikurangi"
              : "Belum dikurangi",
        notes: row.notes || "-",
      });
    }

    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    worksheet.autoFilter = {
      from: "A1",
      to: "P1",
    };

    buildResellerSheets(workbook, resellerSummary, periodLabel);

    const buffer = await workbook.xlsx.writeBuffer();

    try {
      const meta = getRequestMeta(request);
      await recordAuditLog(prisma, {
        userId: user.id,
        action: "MATERIAL_USAGE_EXPORTED",
        entity: "MaterialUsageReport",
        entityId: periodKey,
        newData: { periodKey, periodLabel, type, source, search: search || null, rows: rows.length },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    } catch (auditError) {
      console.error("Gagal mencatat audit export laporan material:", auditError);
    }

    const filename = `laporan-material-${periodKey}.xlsx`;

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
    return handleApiError(err, "Gagal membuat export laporan material.");
  }
}
