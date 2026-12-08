import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { createAreaWithAudit, listAreas } from "@/lib/area-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  areaListQuerySchema,
  createAreaSchema,
} from "@/lib/validations/area";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.AREAS_VIEW);
  if (error) {
    return error;
  }

  const parsedQuery = areaListQuerySchema.safeParse({
    search: request.nextUrl.searchParams.get("search") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const areas = await listAreas(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: areas,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data area.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.AREAS_MANAGE);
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

  const parsed = createAreaSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createAreaWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Area berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan area.");
  }
}
