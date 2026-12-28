import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api-response";
import { getAuthenticatedUser } from "@/lib/permissions";
import { removePushSubscription } from "@/lib/web-push-service";

export async function POST(request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const endpoint =
    typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
  if (!endpoint) {
    return NextResponse.json(
      { success: false, message: "Endpoint subscription wajib diisi." },
      { status: 400 }
    );
  }

  try {
    await removePushSubscription({ userId: user.id, endpoint });
    return NextResponse.json({
      success: true,
      message: "Notifikasi push berhasil dinonaktifkan pada perangkat ini.",
    });
  } catch (err) {
    return handleApiError(err, "Gagal menonaktifkan subscription notifikasi.");
  }
}
