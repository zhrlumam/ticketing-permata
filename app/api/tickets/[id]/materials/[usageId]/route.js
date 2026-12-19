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
import { removeTicketMaterial, updateTicketMaterial } from "@/lib/ticket-service";
import {
  removeTicketMaterialSchema,
  updateTicketMaterialSchema,
} from "@/lib/validations/ticket";
import { uuidParamSchema } from "@/lib/validations/user";

async function resolveParams(context) {
  const { id, usageId } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  const parsedUsageId = uuidParamSchema.safeParse(usageId);

  if (!parsedId.success) {
    return { error: validationErrorResponse(parsedId.error) };
  }
  if (!parsedUsageId.success) {
    return { error: validationErrorResponse(parsedUsageId.error) };
  }

  return { ticketId: parsedId.data, usageId: parsedUsageId.data };
}

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.INVENTORY_USE_TICKET,
    "tickets"
  );
  if (error) {
    return error;
  }

  const params = await resolveParams(context);
  if (params.error) {
    return params.error;
  }

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const parsedBody = updateTicketMaterialSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  const { reason, ...material } = parsedBody.data;

  try {
    const ticket = await updateTicketMaterial({
      actor,
      ticketId: params.ticketId,
      usageId: params.usageId,
      data: material,
      reason,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json({
      success: true,
      message: "Material berhasil diperbarui.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui material.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.INVENTORY_USE_TICKET,
    "tickets"
  );
  if (error) {
    return error;
  }

  const params = await resolveParams(context);
  if (params.error) {
    return params.error;
  }

  let reason;
  try {
    const body = await request.json();
    const parsedBody = removeTicketMaterialSchema.safeParse(body);
    if (!parsedBody.success) {
      return validationErrorResponse(parsedBody.error);
    }
    reason = parsedBody.data.reason;
  } catch {
    reason = undefined;
  }

  try {
    const ticket = await removeTicketMaterial({
      actor,
      ticketId: params.ticketId,
      usageId: params.usageId,
      reason,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json({
      success: true,
      message: "Material berhasil dihapus.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus material.");
  }
}
