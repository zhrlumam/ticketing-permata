import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import {
  handleApiError,
  validationErrorResponse,
} from "@/lib/api-response";
import { listInventoryItems } from "@/lib/inventory-service";
import { prisma } from "@/lib/prisma";
import { authorizeInventorySectionApi } from "@/lib/permissions";
import { inventoryItemsQuerySchema } from "@/lib/validations/inventory";
import { getJakartaDateInputValue } from "@/lib/ticket-period";

const EXPORT_ROW_LIMIT = 10000;

function styleHeaderRow(row) {
  row.font = { bold: true };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE8EEF9" },
  };
  row.alignment = { vertical: "middle", wrapText: true };
}

function buildMaterialSheet(workbook, items) {
  const worksheet = workbook.addWorksheet("Data Material");
  worksheet.columns = [
    { header: "Kode Material", key: "code", width: 18 },
    { header: "Nama Material", key: "name", width: 32 },
    { header: "Kategori", key: "category", width: 24 },
    { header: "Merek / Tipe", key: "brand", width: 22 },
    { header: "Satuan", key: "unit", width: 10 },
    { header: "Serial Number", key: "serialNumber", width: 22 },
    { header: "Total Stok", key: "totalStock", width: 14 },
    { header: "Stok per Gudang", key: "stockPerLocation", width: 42 },
    { header: "Minimum Stok", key: "minimumStock", width: 14 },
    { header: "Status", key: "status", width: 12 },
    { header: "Deskripsi", key: "description", width: 32 },
  ];

  styleHeaderRow(worksheet.getRow(1));

  if (items.length === 0) {
    worksheet.addRow({ code: "-", name: "Belum ada material" });
  }

  for (const item of items) {
    const category = item.categoryCode
      ? `${item.categoryCode}${item.categoryName ? ` - ${item.categoryName}` : ""}`
      : item.categoryName || "-";
    const stockPerLocation =
      (item.balances || [])
        .map(
          (balance) =>
            `${balance.locationName || "-"}: ${balance.quantity} ${item.unit || ""}`.trim()
        )
        .join("; ") || "-";

    worksheet.addRow({
      code: item.code || "-",
      name: item.name || "-",
      category,
      brand: item.brand || "-",
      unit: item.unit || "-",
      serialNumber: item.serialNumber || "-",
      totalStock: item.totalStock || "0",
      stockPerLocation,
      minimumStock: item.minimumStock || "0",
      status: item.isActive ? "Aktif" : "Nonaktif",
      description: item.description || "-",
    });
  }

  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: worksheet.columnCount },
  };
}

export async function GET(request) {
  const { user, error } = await authorizeInventorySectionApi(
    "/dashboard/inventory"
  );
  if (error) {
    return error;
  }

  const params = request.nextUrl.searchParams;
  const parsedQuery = inventoryItemsQuerySchema.safeParse({
    search: params.get("search") ?? undefined,
    categoryId: params.get("categoryId") ?? undefined,
    locationId: params.get("locationId") ?? undefined,
    status: params.get("status") ?? undefined,
  });
  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const result = await listInventoryItems({
      ...parsedQuery.data,
      page: 1,
      limit: EXPORT_ROW_LIMIT,
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PermataOps";
    workbook.created = new Date();
    buildMaterialSheet(workbook, result.items);

    const buffer = await workbook.xlsx.writeBuffer();

    try {
      const meta = getRequestMeta(request);
      await recordAuditLog(prisma, {
        userId: user.id,
        action: "INVENTORY_MATERIAL_EXPORTED",
        entity: "InventoryItem",
        entityId: null,
        newData: {
          search: parsedQuery.data.search || null,
          categoryId: parsedQuery.data.categoryId || "all",
          locationId: parsedQuery.data.locationId || "all",
          status: parsedQuery.data.status || "all",
          rowCount: result.items.length,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    } catch (auditError) {
      console.error("Gagal mencatat audit download material:", auditError);
    }

    const date = getJakartaDateInputValue(new Date());
    const filename = `material-${date}.xlsx`;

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
    return handleApiError(err, "Gagal membuat file download material.");
  }
}
