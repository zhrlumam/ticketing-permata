import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import {
  analyzeCustomerImport,
  IMPORT_MAX_FILE_SIZE,
  importCustomersFromExcel,
  parseCustomerImportFile,
} from "@/lib/customer-import";
import { prisma } from "@/lib/prisma";
import {
  authorizeApi,
  hasPermission,
} from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

function forbidden(message) {
  return NextResponse.json(
    { success: false, message },
    { status: 403 }
  );
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.CUSTOMERS_MANAGE,
    "customers"
  );
  if (error) {
    return error;
  }

  if (
    !hasPermission(actor, PERMISSIONS.AREAS_MANAGE) ||
    !hasPermission(actor, PERMISSIONS.RESELLERS_MANAGE)
  ) {
    return forbidden(
      "Import pelanggan membutuhkan izin mengelola Area dan Reseller."
    );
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
  const rawCodeBase = formData.get("generatedCodeBase");
  const parsedCodeBase = Number(rawCodeBase);
  const generatedCodeBase =
    Number.isFinite(parsedCodeBase) && parsedCodeBase > 0
      ? parsedCodeBase
      : undefined;

  try {
    const buffer = Buffer.from(await file.arrayBuffer());

    if (mode === "commit") {
      const result = await importCustomersFromExcel({
        actor,
        buffer,
        fileName: file.name,
        meta: getRequestMeta(request),
        generatedCodeBase,
      });

      return NextResponse.json({
        success: true,
        message: `${result.summary.imported} pelanggan berhasil diimport.`,
        data: result,
      });
    }

    const parsed = await parseCustomerImportFile(buffer);
    const analysis = await analyzeCustomerImport({
      db: prisma,
      rows: parsed.rows,
      generatedCodeBase,
    });

    return NextResponse.json({
      success: true,
      data: {
        sheetName: parsed.sheetName,
        summary: analysis.summary,
        rows: analysis.rows,
        generatedCodeBase: analysis.generatedCodeBase,
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memproses file import pelanggan.");
  }
}
