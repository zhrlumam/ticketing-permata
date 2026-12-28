import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { getAuthenticatedUser } from "@/lib/permissions";
import {
  countUserPushSubscriptions,
  isWebPushConfigured,
} from "@/lib/web-push-service";

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  try {
    const subscriptionCount = await countUserPushSubscriptions(user.id);
    return NextResponse.json({
      success: true,
      data: {
        configured: isWebPushConfigured(),
        subscriptionCount,
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat status notifikasi push.");
  }
}
