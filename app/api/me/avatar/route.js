import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import {
  removeOwnAvatar,
  saveOwnAvatar,
} from "@/lib/user-service";

export async function POST(request) {
  const { user: actor, error } = await authorizeApi();
  if (error) {
    return error;
  }

  let file;
  try {
    const formData = await request.formData();
    file = formData.get("file");
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Request harus berupa form data dengan file foto.",
      },
      { status: 400 }
    );
  }

  if (!file || typeof file.arrayBuffer !== "function") {
    return NextResponse.json(
      { success: false, message: "Foto profil wajib dipilih." },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const updated = await saveOwnAvatar({
      actorId: actor.id,
      file: {
        buffer,
        mimeType: file.type || "",
        name: file.name || "foto-profil.jpg",
      },
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Foto profil berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan foto profil.");
  }
}

export async function DELETE(request) {
  const { user: actor, error } = await authorizeApi();
  if (error) {
    return error;
  }

  try {
    const updated = await removeOwnAvatar({
      actorId: actor.id,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Foto profil berhasil dihapus.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus foto profil.");
  }
}
