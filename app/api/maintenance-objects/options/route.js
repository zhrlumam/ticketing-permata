import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { getAuthenticatedUser } from "@/lib/permissions";
import { listMaintenanceObjectOptions } from "@/lib/maintenance-object-service";

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid. Silakan login kembali." },
      { status: 401 }
    );
  }

  try {
    const options = await listMaintenanceObjectOptions();
    return NextResponse.json({
      success: true,
      data: options,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar objek pemeliharaan.");
  }
}
