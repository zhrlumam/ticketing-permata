import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createNetworkPointWithAudit,
  listNetworkPoints,
} from "@/lib/network-point-service";
import {
  authorizeNetworkMapManageApi,
  authorizeNetworkMapViewApi,
} from "@/lib/permissions";
import { createNetworkPointSchema } from "@/lib/validations/network-point";

export async function GET() {
  const { error } = await authorizeNetworkMapViewApi();
  if (error) return error;

  try {
    const points = await listNetworkPoints();
    return NextResponse.json({ success: true, data: points });
  } catch (err) {
    return handleApiError(err, "Gagal memuat titik peta.");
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

  const parsed = createNetworkPointSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createNetworkPointWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json(
      { success: true, message: "Titik berhasil disimpan.", data: created },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan titik.");
  }
}
