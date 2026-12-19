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
  createServiceItemWithAudit,
  listServiceItems,
} from "@/lib/service-item-service";
import {
  createServiceItemSchema,
  serviceItemListQuerySchema,
} from "@/lib/validations/service-item";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.SERVICES_VIEW, "services");
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = serviceItemListQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    type: sp.get("type") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const items = await listServiceItems(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: items,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data layanan.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.SERVICES_MANAGE,
    "services"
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

  const parsed = createServiceItemSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createServiceItemWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Layanan berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan layanan.");
  }
}
