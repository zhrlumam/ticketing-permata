import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getAuditLogFilterOptions } from "@/lib/audit-log-service";

export async function GET() {
  const { error } = await authorizeApi(PERMISSIONS.AUDIT_LOGS_VIEW);
  if (error) {
    return error;
  }

  try {
    const data = await getAuditLogFilterOptions();
    return NextResponse.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat opsi filter audit log.");
  }
}
