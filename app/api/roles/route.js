import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listRolesAndPermissions } from "@/lib/role-service";

export async function GET() {
  const { error } = await authorizeApi(PERMISSIONS.ROLES_VIEW);
  if (error) {
    return error;
  }

  try {
    const { roles, allPermissions } = await listRolesAndPermissions();

    return NextResponse.json({
      success: true,
      data: roles,
      allPermissions,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data role dan permission.");
  }
}
