import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  createResellerWithAudit,
  listResellers,
} from "@/lib/reseller-service";
import {
  createResellerSchema,
  resellerListQuerySchema,
} from "@/lib/validations/reseller";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.RESELLERS_VIEW);
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = resellerListQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    areaId: sp.get("areaId") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const resellers = await listResellers(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: resellers,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data reseller.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.RESELLERS_MANAGE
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

  const parsed = createResellerSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createResellerWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Reseller berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan reseller.");
  }
}
