import { NextResponse } from "next/server";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  deleteAuditLogsByDateRange,
  listAuditLogs,
} from "@/lib/audit-log-service";
import { getRequestMeta } from "@/lib/audit";
import { auditLogsQuerySchema } from "@/lib/validations/audit-log";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.AUDIT_LOGS_VIEW);
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = auditLogsQuerySchema.safeParse({
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    userId: sp.get("userId") ?? undefined,
    entity: sp.get("entity") ?? undefined,
    action: sp.get("action") ?? undefined,
    search: sp.get("search") ?? undefined,
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const result = await listAuditLogs(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: result.items,
      pagination: result.pagination,
      summary: result.summary,
      filters: result.filters,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat audit log.");
  }
}

export async function DELETE(request) {
  const { user, error } = await authorizeApi(PERMISSIONS.AUDIT_LOGS_DELETE);
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const from = sp.get("from") || "";
  const to = sp.get("to") || "";

  try {
    const result = await deleteAuditLogsByDateRange({
      actor: user,
      from,
      to,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: `${result.deleted.toLocaleString("id-ID")} audit log pada rentang ${result.from} s/d ${result.to} berhasil dihapus.`,
      data: result,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus audit log.");
  }
}
