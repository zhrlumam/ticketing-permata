import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { buildOperationalReportWorkbook } from "@/lib/operational-report-excel";
import { getOperationalReport } from "@/lib/operational-report-service";
import { prisma } from "@/lib/prisma";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getCurrentPeriodKey,
  isValidPeriodKey,
} from "@/lib/ticket-period";

export async function GET(request) {
  const { user, error } = await authorizeApi(
    PERMISSIONS.REPORTS_OPERATIONAL_EXPORT,
    "reports-operational"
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
    // Service dan parameter yang sama dengan halaman laporan, sehingga
    // isi Excel selalu mengikuti filter periode yang dipilih pengguna.
    const report = await getOperationalReport({ periodKey });
    const workbook = buildOperationalReportWorkbook(report);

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
