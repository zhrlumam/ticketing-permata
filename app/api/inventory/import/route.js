import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import {
  analyzeInventoryImport,
  IMPORT_MAX_FILE_SIZE,
  importInventoryItemsFromExcel,
  parseInventoryImportFile,
} from "@/lib/inventory-import";
import { prisma } from "@/lib/prisma";
import { authorizeInventoryWriteApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidateReportPages } from "@/lib/report-revalidation";

export async function POST(request) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_MANAGE,
    "inventory-data"
  );
  if (error) {
    return error;
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { success: false, message: "Format upload tidak valid." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!file || typeof file.arrayBuffer !== "function") {
    return NextResponse.json(
      { success: false, message: "File Excel wajib dipilih." },
      { status: 400 }
    );
  }

  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return NextResponse.json(
      { success: false, message: "File harus berformat .xlsx." },
      { status: 400 }
    );
  }

  if (file.size > IMPORT_MAX_FILE_SIZE) {
    return NextResponse.json(
      { success: false, message: "Ukuran file maksimal 5 MB." },
      { status: 400 }
    );
  }

  const mode = request.nextUrl.searchParams.get("mode") || "preview";
  const rawLocationId = formData.get("locationId");
  const locationId =
    typeof rawLocationId === "string" && rawLocationId.trim()
      ? rawLocationId.trim()
      : null;

  try {
    const buffer = Buffer.from(await file.arrayBuffer());

    if (mode === "commit") {
      const result = await importInventoryItemsFromExcel({
        actor,
        buffer,
        fileName: file.name,
        locationId,
        meta: getRequestMeta(request),
      });
      revalidateReportPages();

      return NextResponse.json({
        success: true,
        message: `${result.summary.imported} material berhasil diimport.`,
        data: result,
      });
    }

    const parsed = await parseInventoryImportFile(buffer);
    const analysis = await analyzeInventoryImport({
      db: prisma,
      rows: parsed.rows,
      locationId,
    });

    return NextResponse.json({
      success: true,
      data: {
        sheetName: parsed.sheetName,
        summary: analysis.summary,
        rows: analysis.rows,
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memproses file import material.");
  }
}
