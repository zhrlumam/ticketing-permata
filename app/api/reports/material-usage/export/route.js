import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handleApiError } from "@/lib/api-response";
import {
  getMaterialUsageExportRows,
} from "@/lib/material-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getCurrentPeriodKey,
  getPeriodLabel,
  isValidPeriodKey,
} from "@/lib/ticket-period";

export async function GET(request) {
  const { error } = await authorizeApi(
    PERMISSIONS.REPORTS_MATERIAL_EXPORT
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
    const rows = await getMaterialUsageExportRows({
      periodKey,
      type,
      search,
      source,
    });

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

    const buffer = await workbook.xlsx.writeBuffer();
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
