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
import { addTicketTechnician } from "@/lib/ticket-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi([
    PERMISSIONS.TICKETS_UPDATE,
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

  const parsedTechnicianId = uuidParamSchema.safeParse(body?.technicianId);
  if (!parsedTechnicianId.success) {
    return NextResponse.json(
      { success: false, message: "Teknisi wajib dipilih." },
      { status: 400 }
    );
  }

  try {
    const assignment = await addTicketTechnician({
      actor,
      ticketId: parsedId.data,
      technicianId: parsedTechnicianId.data,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json(
      {
        success: true,
        message: "Teknisi berhasil ditambahkan ke tiket ini.",
        data: assignment,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan teknisi ke tiket.");
  }
}
