import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { deleteNetworkRouteWithAudit } from "@/lib/network-route-service";
import { authorizeApi } from "@/lib/permissions";
import { uuidParamSchema } from "@/lib/validations/user";

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi();
  if (error) return error;

  if (actor.roleName !== "SUPER ADMIN") {
    return NextResponse.json(
      { success: false, message: "Halaman peta jaringan sementara hanya untuk SUPER ADMIN." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const deleted = await deleteNetworkRouteWithAudit({
      actor,
      routeId: parsedId.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "Jalur berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus jalur.");
  }
}
