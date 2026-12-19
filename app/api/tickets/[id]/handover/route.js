import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidateReportPages } from "@/lib/report-revalidation";
import { handoverTicket } from "@/lib/ticket-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi([
    PERMISSIONS.TICKETS_TAKE,
  ]);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const parsedTargetId = uuidParamSchema.safeParse(body?.targetUserId);
  if (!parsedTargetId.success) {
    return NextResponse.json(
      { success: false, message: "Petugas tujuan wajib dipilih." },
      { status: 400 }
    );
  }

  if (body?.notes != null && typeof body.notes !== "string") {
    return NextResponse.json(
      { success: false, message: "Catatan serah terima tidak valid." },
      { status: 400 }
    );
  }

  try {
    const result = await handoverTicket({
      actor,
      ticketId: parsedId.data,
      targetUserId: parsedTargetId.data,
      notes: body?.notes,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json({
      success: true,
      message: "Tiket berhasil diserahterimakan.",
      data: result,
    });
  } catch (err) {
    return handleApiError(err, "Gagal melakukan serah terima tiket.");
  }
}
