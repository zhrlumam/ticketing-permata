import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  importRevenueFromExcel,
  REVENUE_MAX_FILE_SIZE,
} from "@/lib/revenue-service";
import { getCurrentPeriodKey, isValidPeriodKey } from "@/lib/ticket-period";

export async function POST(request) {
  const { user, error } = await authorizeApi(
    PERMISSIONS.REPORTS_REVENUE_UPLOAD,
    "reports-revenue"
  );
  if (error) {
    return error;
  }

  const periodKey =
    request.nextUrl.searchParams.get("period") || getCurrentPeriodKey();

  if (!isValidPeriodKey(periodKey)) {
    return NextResponse.json(
      { success: false, message: "Periode tidak valid. Gunakan format YYYY-MM." },
      { status: 400 }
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

  if (file.size > REVENUE_MAX_FILE_SIZE) {
    return NextResponse.json(
      { success: false, message: "Ukuran file maksimal 5 MB." },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());

    const result = await importRevenueFromExcel({
      actor: user,
      buffer,
      fileName: file.name,
      periodKey,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: result.replaced
        ? `Omset periode ${result.summary.periodLabel} diperbarui: ${result.summary.imported} pelanggan, total Rp${result.summary.totalAmount.toLocaleString("id-ID")}.`
        : `Omset periode ${result.summary.periodLabel} tersimpan: ${result.summary.imported} pelanggan, total Rp${result.summary.totalAmount.toLocaleString("id-ID")}.`,
      data: result,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memproses file omset.");
  }
}
