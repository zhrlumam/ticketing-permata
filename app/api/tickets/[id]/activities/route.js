import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { saveTicketWorkActivity } from "@/lib/ticket-work-activity-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  let description = "";
  let uploadedFiles = [];
  try {
    const formData = await request.formData();
    description = String(formData.get("description") || "");
    const candidates = [
      ...formData.getAll("files"),
      ...formData.getAll("file"),
    ];
    for (const candidate of candidates) {
      if (
        !candidate ||
        typeof candidate.arrayBuffer !== "function" ||
        Number(candidate.size || 0) <= 0
      ) {
        continue;
      }
      uploadedFiles.push({
        buffer: Buffer.from(await candidate.arrayBuffer()),
        mimeType: candidate.type || "",
        name: candidate.name || "foto-aktivitas.jpg",
      });
    }
  } catch {
    return NextResponse.json(
      {
        success: false,
        message:
          "Request harus berupa form data dengan keterangan aktivitas (dan foto opsional).",
      },
      { status: 400 }
    );
  }

  try {
    const activity = await saveTicketWorkActivity({
      actor,
      ticketId: parsedId.data,
      description,
      files: uploadedFiles,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Aktivitas pengerjaan berhasil disimpan.",
        data: activity,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan aktivitas pengerjaan.");
  }
}
