import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createNetworkRouteWithAudit,
  listNetworkRoutes,
} from "@/lib/network-route-service";
import { authorizeApi } from "@/lib/permissions";
import { createNetworkRouteSchema } from "@/lib/validations/network-route";

// Sementara peta jaringan hanya untuk SUPER ADMIN.
async function authorizeSuperAdmin() {
  const { user, error } = await authorizeApi();
  if (error) return { user: null, error };
  if (user.roleName !== "SUPER ADMIN") {
    return {
      user: null,
      error: NextResponse.json(
        { success: false, message: "Halaman peta jaringan sementara hanya untuk SUPER ADMIN." },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

export async function GET() {
  const { error } = await authorizeSuperAdmin();
  if (error) return error;

  try {
    const routes = await listNetworkRoutes();
    return NextResponse.json({ success: true, data: routes });
  } catch (err) {
    return handleApiError(err, "Gagal memuat jalur peta.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeSuperAdmin();
  if (error) return error;

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const parsed = createNetworkRouteSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createNetworkRouteWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json(
      { success: true, message: "Jalur berhasil disimpan.", data: created },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan jalur.");
  }
}
