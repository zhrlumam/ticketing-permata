import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listRolesAndPermissions } from "@/lib/role-service";
import { createUserWithAudit, listUsers } from "@/lib/user-service";
import {
  createUserSchema,
  userListQuerySchema,
} from "@/lib/validations/user";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.USERS_VIEW);
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = userListQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    roleId: sp.get("roleId") ?? undefined,
    status: sp.get("status") ?? undefined,
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const [result, roleData] = await Promise.all([
      listUsers(parsedQuery.data),
      listRolesAndPermissions(),
    ]);

    return NextResponse.json({
      success: true,
      data: result.items,
      pagination: result.pagination,
      summary: result.summary,
      roles: roleData.roles.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
      })),
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar pengguna.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.USERS_MANAGE);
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

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createUserWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Pengguna baru berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan pengguna baru.");
  }
}
