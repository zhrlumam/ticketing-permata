import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api-response";
import { recordUserHeartbeat } from "@/lib/online-presence-service";
import { getAuthenticatedUser } from "@/lib/permissions";

export async function POST(request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  let activePath = null;
  let clientId = null;
  try {
    const { data } = await parseJsonBody(request);
    if (data && typeof data.activePath === "string") {
      activePath = data.activePath;
    }
    if (data && typeof data.clientId === "string") {
      clientId = data.clientId;
    }
  } catch {
    activePath = null;
  }

  try {
    const updated = await recordUserHeartbeat({
      userId: user.id,
      activePath,
      clientId,
    });
    return NextResponse.json({
      success: true,
      data: {
        isOnline: updated?.isOnline ?? true,
        lastSeenAt: updated?.lastSeenAt
          ? updated.lastSeenAt.toISOString()
          : new Date().toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui status aktivitas.");
  }
}
