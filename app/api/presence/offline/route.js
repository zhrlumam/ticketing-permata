import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { markUserOffline } from "@/lib/online-presence-service";
import { getAuthenticatedUser } from "@/lib/permissions";

export async function POST() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  try {
    await markUserOffline({ userId: user.id });
    return NextResponse.json({
      success: true,
      data: { isOnline: false },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui status offline.");
  }
}
