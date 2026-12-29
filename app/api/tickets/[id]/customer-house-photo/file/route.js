import { NextResponse } from "next/server";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { getCustomerHousePhotoFile } from "@/lib/customer-service";
import {
  authorizeApi,
  hasPermission,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac-constants";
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
    const ticket = await prisma.ticket.findUnique({
      where: { id: parsedId.data },
      select: {
        id: true,
        status: true,
        customerId: true,
        assignments: {
          select: { technicianId: true, status: true },
        },
        activities: {
          where: { action: "SERAH_TERIMA_TIKET" },
          select: { actorId: true },
        },
      },
    });

    if (!ticket) {
      return NextResponse.json(
        { success: false, message: "Tiket tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!hasPermission(user, PERMISSIONS.TICKETS_VIEW)) {
      const isAssigned = ticket.assignments.some(
        (assignment) =>
          assignment.technicianId === user.id &&
          (assignment.status !== "DIBATALKAN" ||
            ticket.status === "DIBATALKAN")
      );
      const hasHandedOver = ticket.activities.some(
        (activity) => activity.actorId === user.id
      );
      if (!isAssigned && !hasHandedOver) {
        return NextResponse.json(
          { success: false, message: "Anda tidak memiliki akses ke tiket ini." },
          { status: 403 }
        );
      }
    }

    if (!ticket.customerId) {
      return NextResponse.json(
        { success: false, message: "Data pelanggan tiket tidak ditemukan." },
        { status: 404 }
      );
    }

    const { buffer, mimeType, fileName } = await getCustomerHousePhotoFile(
      ticket.customerId
    );
    const safeFileName = String(fileName || "foto-rumah.jpg").replace(
      /["\r\n]/g,
      ""
    );

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename="${safeFileName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat foto rumah pelanggan.");
  }
}
