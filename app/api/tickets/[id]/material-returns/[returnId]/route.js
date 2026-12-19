import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidateReportPages } from "@/lib/report-revalidation";
import { removeTicketMaterialReturn } from "@/lib/ticket-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.INVENTORY_USE_TICKET,
    "tickets"
  );
  if (error) {
    return error;
  }

  const { id, returnId } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  const parsedReturnId = uuidParamSchema.safeParse(returnId);

  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }
  if (!parsedReturnId.success) {
    return validationErrorResponse(parsedReturnId.error);
  }

  try {
    const ticket = await removeTicketMaterialReturn({
      actor,
      ticketId: parsedId.data,
      returnId: parsedReturnId.data,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json({
      success: true,
      message: "Pengembalian material berhasil dibatalkan.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal membatalkan pengembalian material.");
  }
}
