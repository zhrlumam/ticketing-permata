import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { deleteRevenuePeriod } from "@/lib/revenue-service";
import { isValidPeriodKey } from "@/lib/ticket-period";

export async function DELETE(request) {
  const { user, error } = await authorizeApi(
    PERMISSIONS.REPORTS_REVENUE_DELETE,
    "reports-revenue"
  );
  if (error) {
    return error;
  }

  const periodKey = request.nextUrl.searchParams.get("period");
  if (!isValidPeriodKey(periodKey)) {
    return NextResponse.json(
      { success: false, message: "Periode tidak valid. Gunakan format YYYY-MM." },
      { status: 400 }
    );
  }

  try {
    const deleted = await deleteRevenuePeriod({
      actor: user,
      periodKey,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: `Data omset periode ${deleted.periodLabel} dihapus: ${deleted.entryCount.toLocaleString("id-ID")} pelanggan, total Rp${deleted.totalAmount.toLocaleString("id-ID")}.`,
      data: deleted,
    });
  } catch (err) {
    if (err.statusCode) {
      return NextResponse.json(
        { success: false, message: err.message },
        { status: err.statusCode }
      );
    }
    return handleApiError(err, "Gagal menghapus data omset.");
  }
}
