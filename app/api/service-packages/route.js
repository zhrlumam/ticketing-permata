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
  createServicePackageWithAudit,
  listServicePackages,
} from "@/lib/service-catalog";
import { createServicePackageSchema } from "@/lib/validations/service";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.SERVICES_VIEW, "packages");
  if (error) {
    return error;
  }

  const search = (request.nextUrl.searchParams.get("search") || "").trim().slice(0, 100);

  try {
    const packages = await listServicePackages({ search });
    return NextResponse.json({
      success: true,
      data: packages,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar paket internet.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.SERVICES_MANAGE,
    "packages"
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

  const parsed = createServicePackageSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createServicePackageWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Paket internet berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan paket internet.");
  }
}
