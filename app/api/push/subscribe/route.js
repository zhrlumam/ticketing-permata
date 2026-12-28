import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api-response";
import { getAuthenticatedUser } from "@/lib/permissions";
import { validatePushSubscriptionPayload } from "@/lib/push-notification";
import { savePushSubscription } from "@/lib/web-push-service";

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

  const validated = validatePushSubscriptionPayload(body);
  if (!validated.valid) {
    return NextResponse.json(
      { success: false, message: validated.message },
      { status: 400 }
    );
  }

  try {
    const saved = await savePushSubscription({
      userId: user.id,
      endpoint: validated.data.endpoint,
      p256dh: validated.data.p256dh,
      auth: validated.data.auth,
      deviceName: validated.data.deviceName,
      userAgent: request.headers.get("user-agent") || null,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Notifikasi push berhasil diaktifkan untuk perangkat ini.",
        data: saved,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan subscription notifikasi.");
  }
}
