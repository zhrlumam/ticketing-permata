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
import {
  authorizeNetworkMapManageApi,
  authorizeNetworkMapViewApi,
} from "@/lib/permissions";
import { createNetworkRouteSchema } from "@/lib/validations/network-route";

export async function GET() {
  const { error } = await authorizeNetworkMapViewApi();
  if (error) return error;

  try {
    const routes = await listNetworkRoutes();
    return NextResponse.json({ success: true, data: routes });
  } catch (err) {
    return handleApiError(err, "Gagal memuat jalur peta.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeNetworkMapManageApi();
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
