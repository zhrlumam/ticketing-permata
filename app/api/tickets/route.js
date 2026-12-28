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
import { createTicket, listTickets } from "@/lib/ticket-service";
import {
  createTicketSchema,
  ticketListQuerySchema,
} from "@/lib/validations/ticket";

export async function GET(request) {
  const { user, error } = await authorizeApi([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = ticketListQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    type: sp.get("type") ?? undefined,
    status: sp.get("status") ?? undefined,
    scope: sp.get("scope") ?? undefined,
    period: sp.get("period") ?? undefined,
    dateFrom: sp.get("dateFrom") ?? undefined,
    dateTo: sp.get("dateTo") ?? undefined,
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
    sortBy: sp.get("sortBy") ?? undefined,
    sortOrder: sp.get("sortOrder") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const result = await listTickets({
      user,
      ...parsedQuery.data,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar tiket.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi([
    PERMISSIONS.TICKETS_CREATE,
    PERMISSIONS.TICKETS_CREATE_TERMINATION,
    PERMISSIONS.TICKETS_CREATE_INSTALLATION,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
  if (error) {
    return error;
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
    const ticket = await createTicket({
      actor,
      data: parsedBody.data,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json(
      {
        success: true,
        message: "Tiket berhasil diterbitkan.",
        data: ticket,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menerbitkan tiket.");
  }
}
