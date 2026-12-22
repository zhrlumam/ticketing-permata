import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateTicketLocation } from "@/lib/ticket-service";
import { updateTicketLocationSchema } from "@/lib/validations/ticket";
import { uuidParamSchema } from "@/lib/validations/user";

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.TICKETS_UPDATE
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

  const parsedBody = updateTicketLocationSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const ticket = await updateTicketLocation({
      actor,
      ticketId: parsedId.data,
      latitude: parsedBody.data.latitude,
      longitude: parsedBody.data.longitude,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Lokasi tiket berhasil disimpan.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan lokasi tiket.");
  }
}
