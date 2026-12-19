import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateTicketNoMaterialNote } from "@/lib/ticket-service";
import { updateTicketNotesSchema } from "@/lib/validations/ticket";
import { uuidParamSchema } from "@/lib/validations/user";

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.INVENTORY_USE_TICKET,
    "tickets"
  );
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

  const parsedBody = updateTicketNotesSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const ticket = await updateTicketNoMaterialNote({
      actor,
      ticketId: parsedId.data,
      note: parsedBody.data.noMaterialNote,
      reason: parsedBody.data.noMaterialNoteReason,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Catatan tanpa material berhasil diperbarui.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui catatan tanpa material.");
  }
}
