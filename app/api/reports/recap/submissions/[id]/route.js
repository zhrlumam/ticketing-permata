import { NextResponse } from "next/server";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { deletePeriodRecapSubmission } from "@/lib/period-recap-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function DELETE(request, context) {
  const { user, error } = await authorizeApi(null, "reports-recap");
  if (error) return error;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return validationErrorResponse(parsedId.error);

  try {
    const deleted = await deletePeriodRecapSubmission({
      actor: user,
      submissionId: parsedId.data,
      meta: {
        ipAddress: request.headers.get("x-forwarded-for"),
        userAgent: request.headers.get("user-agent"),
      },
    });

    return NextResponse.json({
      success: true,
      message: "Rekap yang disubmit berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    if (err.status) {
      return NextResponse.json({ success: false, message: err.message }, { status: err.status });
    }
    return handleApiError(err, "Gagal menghapus rekap yang disubmit.");
  }
}
