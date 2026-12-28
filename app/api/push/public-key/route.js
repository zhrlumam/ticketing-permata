import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/permissions";
import {
  getVapidPublicKey,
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

  return NextResponse.json({
    success: true,
    data: {
      configured: isWebPushConfigured(),
      publicKey: isWebPushConfigured() ? getVapidPublicKey() : null,
    },
  });
}
