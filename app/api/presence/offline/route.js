import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { markUserOffline } from "@/lib/online-presence-service";
import { getAuthenticatedUser } from "@/lib/permissions";

export async function POST(request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  let clientId = null;
  try {
    const body = await request.json();
    if (body && typeof body.clientId === "string") {
      clientId = body.clientId;
    }
  } catch {
    clientId = null;
  }

  try {
    await markUserOffline({ userId: user.id, clientId });
    return NextResponse.json({
      success: true,
      data: { isOnline: false },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui status offline.");
  }
}
