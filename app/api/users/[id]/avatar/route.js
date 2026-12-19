import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getUserAvatarFile,
  removeUserAvatarByAdmin,
  saveUserAvatarByAdmin,
} from "@/lib/user-service";
import { uuidParamSchema } from "@/lib/validations/user";

/** Foto profil milik pengguna tertentu, untuk daftar/menu pengguna. */
export async function GET(request, context) {
  const { error } = await authorizeApi();
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const { buffer, mimeType } = await getUserAvatarFile({
      userId: parsedId.data,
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

/** Unggah/ganti foto profil pengguna lain (khusus pengelola pengguna). */
export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.USERS_MANAGE);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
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
    const updated = await saveUserAvatarByAdmin({
      actor,
      targetUserId: parsedId.data,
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

/** Hapus foto profil pengguna lain (khusus pengelola pengguna). */
export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.USERS_MANAGE);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const updated = await removeUserAvatarByAdmin({
      actor,
      targetUserId: parsedId.data,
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
