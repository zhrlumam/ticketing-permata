import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getInventoryStockExportRows,
  getInventoryTransactionExportRows,
} from "@/lib/inventory-report-service";

function styleHeaderRow(row) {
  row.font = { bold: true };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE8EEF9" },
  };
  row.alignment = { vertical: "middle" };
}

function formatDateTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

function buildStockSheet(workbook, rows) {
  const worksheet = workbook.addWorksheet("Persediaan Material");
  worksheet.columns = [
    { header: "Kode", key: "code", width: 16 },
    { header: "Material", key: "name", width: 28 },
    { header: "Kategori", key: "categoryName", width: 18 },
    { header: "Satuan", key: "unit", width: 10 },
    { header: "Total Stok", key: "totalStock", width: 14 },
    { header: "Stok per Gudang", key: "stockPerLocation", width: 32 },
    { header: "Minimum Stok", key: "minimumStock", width: 14 },
    { header: "Serial Number", key: "serialNumber", width: 24 },
    { header: "Status", key: "status", width: 12 },
  ];

  const headerRow = worksheet.getRow(1);
  styleHeaderRow(headerRow);
  headerRow.alignment = { vertical: "middle", wrapText: true };

  if (rows.length === 0) {
    worksheet.addRow({ code: "-", name: "Belum ada material" });
  }

  for (const row of rows) {
    const stockPerLocation = (row.balances || [])
      .map((balance) => `${balance.locationName}: ${balance.quantity}`)
      .join("; ") || "-";
    worksheet.addRow({
      code: row.code || "-",
      name: row.name,
      categoryName: row.categoryName || "-",
      unit: row.unit || "-",
      totalStock: row.totalStock || "0",
      stockPerLocation,
      minimumStock: row.minimumStock || "0",
      serialNumber: row.serialNumber || "-",
      status: row.isActive ? "Aktif" : "Tidak aktif",
    });
  }

  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: worksheet.columnCount } };
}

function buildTransactionSheet(workbook, rows) {
  const worksheet = workbook.addWorksheet("Riwayat Transaksi Stok");
  worksheet.columns = [
    { header: "Tanggal", key: "createdAt", width: 24 },
    { header: "Jenis", key: "typeLabel", width: 22 },
    { header: "Material", key: "material", width: 32 },
    { header: "Jumlah", key: "quantity", width: 14 },
    { header: "Asal", key: "fromLocation", width: 20 },
    { header: "Tujuan", key: "toLocation", width: 20 },
    { header: "Pengguna", key: "createdBy", width: 20 },
    { header: "Catatan", key: "notes", width: 36 },
  ];

  const headerRow = worksheet.getRow(1);
  styleHeaderRow(headerRow);
  headerRow.alignment = { vertical: "middle", wrapText: true };

  if (rows.length === 0) {
    worksheet.addRow({ createdAt: "-", typeLabel: "Belum ada transaksi" });
  }

  for (const row of rows) {
    const item = row.item || {};
    const material = [item.code, item.name].filter(Boolean).join(" · ") || "-";
    const fromLocation = row.fromLocation?.name || "-";
    const toLocation = row.toLocation?.name || "-";
    const createdBy = row.createdBy?.name || "-";
    worksheet.addRow({
      createdAt: formatDateTime(row.createdAt),
      typeLabel: row.typeLabel || row.type || "-",
      material,
      quantity: row.quantity ?? "-",
      fromLocation,
      toLocation,
      createdBy,
      notes: row.notes || "-",
    });
  }

  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: worksheet.columnCount } };
}

export async function GET(request) {
  const { user, error } = await authorizeApi(
    PERMISSIONS.REPORTS_MATERIAL_EXPORT,
    "reports-inventory-stock"
  );
  if (error) {
    return error;
  }

  const params = request.nextUrl.searchParams;
  const search = (params.get("search") || "").trim().slice(0, 100);
  const type = params.get("type") || "all";

  try {
    const [stockRows, transactionRows] = await Promise.all([
      getInventoryStockExportRows({ search }),
      getInventoryTransactionExportRows({ search, type }),
    ]);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PermataOps";
    workbook.created = new Date();

    buildStockSheet(workbook, stockRows);
    buildTransactionSheet(workbook, transactionRows);

    const buffer = await workbook.xlsx.writeBuffer();

    try {
      const meta = getRequestMeta(request);
      await recordAuditLog(prisma, {
        userId: user.id,
        action: "INVENTORY_STOCK_REPORT_EXPORTED",
        entity: "InventoryStockReport",
        entityId: search || null,
        newData: {
          search: search || null,
          type,
          stockRows: stockRows.length,
          transactionRows: transactionRows.length,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    } catch (auditError) {
      console.error("Gagal mencatat audit export laporan persediaan material:", auditError);
    }

    const filename = `laporan-persediaan-material-${new Date().toISOString().slice(0, 10)}.xlsx`;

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
    return handleApiError(err, "Gagal membuat export laporan persediaan material.");
  }
}
