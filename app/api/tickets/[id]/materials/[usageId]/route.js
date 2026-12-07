import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { removeTicketMaterial } from "@/lib/ticket-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.INVENTORY_USE_TICKET
  );
  if (error) {
    return error;
  }

  const { id, usageId } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  const parsedUsageId = uuidParamSchema.safeParse(usageId);

  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }
  if (!parsedUsageId.success) {
    return validationErrorResponse(parsedUsageId.error);
  }

  try {
    const ticket = await removeTicketMaterial({
      actor,
      ticketId: parsedId.data,
      usageId: parsedUsageId.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Material berhasil dihapus.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus material.");
  }
}
