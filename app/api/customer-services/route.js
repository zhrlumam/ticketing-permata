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
  createCustomerServiceWithAudit,
  listCustomerServices,
} from "@/lib/service-catalog";
import {
  createCustomerServiceSchema,
  serviceListQuerySchema,
} from "@/lib/validations/service";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.SERVICES_VIEW);
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = serviceListQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    customerId: sp.get("customerId") ?? undefined,
    status: sp.get("status") ?? undefined,
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const result = await listCustomerServices(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: result.items,
      pagination: result.pagination,
      summary: result.summary,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat layanan pelanggan.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.SERVICES_MANAGE);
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

  const parsed = createCustomerServiceSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createCustomerServiceWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Layanan pelanggan berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan layanan pelanggan.");
  }
}
