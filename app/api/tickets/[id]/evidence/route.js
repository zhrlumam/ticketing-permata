import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { saveTicketEvidence } from "@/lib/ticket-evidence-service";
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

  let file;
  let category;
  let latitude;
  let longitude;
  let mapUrl;
  try {
    const formData = await request.formData();
    file = formData.get("file");
    category = formData.get("category");
    latitude = formData.get("latitude");
    longitude = formData.get("longitude");
    mapUrl = formData.get("mapUrl");
  } catch {
    return NextResponse.json(
      { success: false, message: "Request harus berupa form data dengan file foto." },
      { status: 400 }
    );
  }

  if (!file || typeof file.arrayBuffer !== "function") {
    return NextResponse.json(
      { success: false, message: "File foto bukti wajib dipilih." },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const evidence = await saveTicketEvidence({
      actor,
      ticketId: parsedId.data,
      file: {
        buffer,
        mimeType: file.type || "",
        name: file.name || "foto-bukti.jpg",
      },
      category: typeof category === "string" ? category : undefined,
      latitude: typeof latitude === "string" ? latitude : undefined,
      longitude: typeof longitude === "string" ? longitude : undefined,
      mapUrl: typeof mapUrl === "string" ? mapUrl : undefined,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Foto bukti berhasil disimpan.",
        data: evidence,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan foto bukti.");
  }
}
