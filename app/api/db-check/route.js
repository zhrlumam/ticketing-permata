    
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    const { error } = await authorizeApi(PERMISSIONS.SYSTEM_HEALTH);
    if (error) {
      return error;
    }
  }

  try {
    await prisma.$queryRaw`SELECT 1`;

    return NextResponse.json({
      success: true,
      message: "Koneksi PostgreSQL berhasil!",
    });
  } catch (error) {
    console.error("Database error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Koneksi database gagal.",
      },
      { status: 500 }
    );
  }
}
