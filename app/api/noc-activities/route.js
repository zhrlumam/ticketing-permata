import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createNocActivityWithAudit,
  listNocActivities,
} from "@/lib/noc-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { createNocActivitySchema } from "@/lib/validations/noc-report";

export async function GET() {
  const { user, error } = await authorizeApi(PERMISSIONS.NOC_REPORT_VIEW);
  if (error) return error;

  try {
    const activities = await listNocActivities({ user });
    return NextResponse.json({ success: true, data: activities });
  } catch (err) {
    return handleApiError(err, "Gagal memuat kegiatan NOC.");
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

  const parsed = createNocActivitySchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createNocActivityWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json(
      {
        success: true,
        message: "Kegiatan NOC berhasil disimpan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan kegiatan NOC.");
  }
}
