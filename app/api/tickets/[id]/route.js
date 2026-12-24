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
import {
  forceDeleteTicket,
  getTicketDetail,
  updateTicketNotes,
  updateTicket,
} from "@/lib/ticket-service";
import {
  createTicketSchema,
  updateTicketNotesSchema,
} from "@/lib/validations/ticket";
import { uuidParamSchema } from "@/lib/validations/user";

export async function GET(_request, context) {
  const { user, error } = await authorizeApi([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const ticket = await getTicketDetail({
      user,
      ticketId: parsedId.data,
    });

    return NextResponse.json({
      success: true,
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat detail tiket.");
  }
}

export async function PATCH(request, context) {  const { user: actor, error } = await authorizeApi(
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

  const parsedBody = updateTicketNotesSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const ticket = await updateTicketNotes({
      actor,
      ticketId: parsedId.data,
      generalNotes: parsedBody.data.generalNotes,
      correctionReason: parsedBody.data.correctionReason,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Catatan tiket berhasil diperbarui.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui catatan tiket.");
  }
}

export async function PUT(request, context) {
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

  const parsedBody = createTicketSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const ticket = await updateTicket({
      actor,
      ticketId: parsedId.data,
      data: parsedBody.data,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json({
      success: true,
      message: "Tiket berhasil diperbarui.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui tiket.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.TICKETS_VIEW_ALL,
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

  try {
    const result = await forceDeleteTicket({
      actor,
      ticketId: parsedId.data,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json({
      success: true,
      message:
        result.restoredMaterialCount > 0
          ? `Tiket ${result.ticketNumber} berhasil dihapus paksa dan ${result.restoredMaterialCount} material dikembalikan ke stok.`
          : `Tiket ${result.ticketNumber} berhasil dihapus paksa.`,
      data: result,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus paksa tiket.");
  }
}
