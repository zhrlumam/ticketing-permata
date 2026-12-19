import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createOdpTypeWithAudit,
  listOdpTypes,
} from "@/lib/odp-type-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  createOdpTypeSchema,
  odpTypeListQuerySchema,
} from "@/lib/validations/odp-type";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.SERVICES_VIEW, "odp-types");
  if (error) {
    return error;
  }

  const parsedQuery = odpTypeListQuerySchema.safeParse({
    search: request.nextUrl.searchParams.get("search") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const items = await listOdpTypes(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: items,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data tipe ODP.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.SERVICES_MANAGE,
    "odp-types"
  );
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

  const parsed = createOdpTypeSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createOdpTypeWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Tipe ODP berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan tipe ODP.");
  }
}
