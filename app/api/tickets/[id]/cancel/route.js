import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, parseJsonBody } from "@/lib/api-response";
import { getAuthenticatedUser } from "@/lib/permissions";
import { cancelTicketWithAudit } from "@/lib/ticket-cancel-service";

export async function POST(request, context) {
  const actor = await getAuthenticatedUser();
  if (!actor) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  try {
    const cancelled = await cancelTicketWithAudit({
      actor,
      ticketId: id,
      reason: body?.reason,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: `Tiket ${cancelled.ticketNumber} berhasil dibatalkan.`,
      data: cancelled,
    });
  } catch (err) {
    return handleApiError(err, "Gagal membatalkan tiket.");
  }
}
