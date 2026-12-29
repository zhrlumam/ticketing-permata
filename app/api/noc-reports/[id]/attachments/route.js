import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import {
  MAX_NOC_ATTACHMENT_SIZE,
  saveNocReportAttachment,
} from "@/lib/noc-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.NOC_REPORT_MANAGE
  );
  if (error) return error;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  let file;
  let caption = "";
  try {
    const formData = await request.formData();
    file = formData.get("file");
    caption = String(formData.get("caption") || "");
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Request harus berupa form data dengan file gambar.",
      },
      { status: 400 }
    );
  }

  if (!file || typeof file.arrayBuffer !== "function") {
    return NextResponse.json(
      { success: false, message: "File gambar wajib dipilih." },
      { status: 400 }
    );
  }

  if (file.size > MAX_NOC_ATTACHMENT_SIZE) {
    return NextResponse.json(
      { success: false, message: "Ukuran gambar maksimal 10 MB." },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const attachment = await saveNocReportAttachment({
      actor,
      reportId: parsedId.data,
      file: {
        buffer,
        mimeType: file.type || "",
        name: file.name || "gambar.jpg",
      },
      caption,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Gambar berhasil diunggah.",
        data: attachment,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal mengunggah gambar pekerjaan NOC.");
  }
}
