import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { getAuthenticatedUser } from "@/lib/permissions";
import {
  countUserPushSubscriptions,
  isPushSubscriptionRegistered,
  isWebPushConfigured,
} from "@/lib/web-push-service";

export async function GET(request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  try {
    const endpoint = request?.nextUrl?.searchParams?.get("endpoint") || "";
    const [subscriptionCount, currentDeviceRegistered] = await Promise.all([
      countUserPushSubscriptions(user.id),
      isPushSubscriptionRegistered({ userId: user.id, endpoint }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        configured: isWebPushConfigured(),
        subscriptionCount,
        currentDeviceRegistered,
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat status notifikasi push.");
  }
}
