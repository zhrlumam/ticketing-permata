import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidateReportPages } from "@/lib/report-revalidation";
import { completeTicket } from "@/lib/ticket-service";
import { completeTicketSchema } from "@/lib/validations/ticket";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.TICKETS_COMPLETE
  );
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  let confirmNoMaterial = false;
  let noMaterialNote;
  let generalNotes;
  let catatanHasilPekerjaan;
  let latitude;
  let longitude;

  try {
    const body = await request.json();
    const parsedBody = completeTicketSchema.safeParse(body);
    if (!parsedBody.success) {
      return validationErrorResponse(parsedBody.error);
    }
    confirmNoMaterial = parsedBody.data.confirmNoMaterial;
    noMaterialNote = parsedBody.data.noMaterialNote;
    generalNotes = parsedBody.data.generalNotes;
    catatanHasilPekerjaan = parsedBody.data.catatanHasilPekerjaan;
    latitude = parsedBody.data.latitude;
    longitude = parsedBody.data.longitude;
  } catch {
    confirmNoMaterial = false;
  }

  try {
    const ticket = await completeTicket({
      actor,
      ticketId: parsedId.data,
      confirmNoMaterial,
      noMaterialNote,
      generalNotes,
      catatanHasilPekerjaan,
      latitude,
      longitude,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();
    revalidatePath(`/dashboard/tickets/${parsedId.data}`);

    return NextResponse.json({
      success: true,
      message: "Tiket berhasil diajukan untuk verifikasi Helpdesk.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menyelesaikan tiket.");
  }
}
