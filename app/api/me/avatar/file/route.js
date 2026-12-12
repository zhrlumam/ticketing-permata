import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { getOwnAvatarFile } from "@/lib/user-service";

export async function GET() {
  const { user: actor, error } = await authorizeApi();
  if (error) {
    return error;
  }

  try {
    const { buffer, mimeType } = await getOwnAvatarFile({
      userId: actor.id,
    });

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat foto profil.");
  }
}
