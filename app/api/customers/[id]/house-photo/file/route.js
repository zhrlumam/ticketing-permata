import { NextResponse } from "next/server";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { getCustomerHousePhotoFile } from "@/lib/customer-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { uuidParamSchema } from "@/lib/validations/user";

export async function GET(_request, context) {
  const { error } = await authorizeApi(PERMISSIONS.CUSTOMERS_VIEW);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const { buffer, mimeType, fileName } = await getCustomerHousePhotoFile(
      parsedId.data
    );
    const safeFileName = String(fileName || "foto-rumah.jpg").replace(
      /["\r\n]/g,
      ""
    );

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename="${safeFileName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat foto rumah customer.");
  }
}
