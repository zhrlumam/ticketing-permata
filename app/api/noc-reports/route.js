import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createNocReportWithAudit,
  listNocReports,
} from "@/lib/noc-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { createNocReportSchema } from "@/lib/validations/noc-report";

export async function GET() {
  const { user, error } = await authorizeApi(PERMISSIONS.NOC_REPORT_VIEW);
  if (error) return error;

  try {
    const reports = await listNocReports({ user });
    return NextResponse.json({ success: true, data: reports });
  } catch (err) {
    return handleApiError(err, "Gagal memuat formulir NOC.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.NOC_REPORT_MANAGE
  );
  if (error) return error;

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const parsed = createNocReportSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createNocReportWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json(
      { success: true, message: "Catatan NOC berhasil disimpan.", data: created },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan catatan NOC.");
  }
}
