import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/permissions";

export async function GET() {
  const { user, error } = await authorizeApi();
  if (error) {
    return error;
  }

  return NextResponse.json({
    success: true,
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      role: user.roleName,
      permissions: user.permissions,
    },
  });
}
