import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createMaintenanceObjectWithAudit,
  listMaintenanceObjects,
} from "@/lib/maintenance-object-service";
import { getAuthenticatedUser } from "@/lib/permissions";
import { ROLES } from "@/lib/rbac-constants";
import {
  createMaintenanceObjectSchema,
  maintenanceObjectListQuerySchema,
} from "@/lib/validations/maintenance-object";

async function requireSuperAdminApi() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { success: false, message: "Sesi tidak valid. Silakan login kembali." },
        { status: 401 }
      ),
    };
  }
  if (user.roleName !== ROLES.SUPER_ADMIN) {
    return {
      user: null,
      error: NextResponse.json(
        {
          success: false,
          message: "Akses ditolak. Hanya Super Admin yang dapat mengelola objek pemeliharaan.",
        },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

export async function GET(request) {
  const { error } = await requireSuperAdminApi();
  if (error) {
    return error;
  }

  const parsedQuery = maintenanceObjectListQuerySchema.safeParse({
    search: request.nextUrl.searchParams.get("search") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const items = await listMaintenanceObjects(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: items,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data objek pemeliharaan.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await requireSuperAdminApi();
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

  const parsed = createMaintenanceObjectSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createMaintenanceObjectWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Objek pemeliharaan berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan objek pemeliharaan.");
  }
}
