import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  deleteNetworkFileWithAudit,
  getNetworkFileKml,
  updateNetworkFileWithAudit,
} from "@/lib/network-file-service";
import {
  authorizeNetworkMapManageApi,
  authorizeNetworkMapViewApi,
} from "@/lib/permissions";
import { updateNetworkFileSchema } from "@/lib/validations/network-file";
import { uuidParamSchema } from "@/lib/validations/user";

async function parseId(context) {
  const { id } = await context.params;
  return uuidParamSchema.safeParse(id);
}

export async function GET(request, context) {
  const { error } = await authorizeNetworkMapViewApi();
  if (error) return error;

  const parsedId = await parseId(context);
  if (!parsedId.success) return validationErrorResponse(parsedId.error);

  try {
    const { fileName, kml } = await getNetworkFileKml(parsedId.data);
    return new NextResponse(kml, {
      headers: {
        "Content-Type": "application/vnd.google-earth.kml+xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"`,
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal mengunduh file jalur.");
  }
}

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeNetworkMapManageApi();
  if (error) return error;

  const parsedId = await parseId(context);
  if (!parsedId.success) return validationErrorResponse(parsedId.error);

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json({ success: false, message: jsonError }, { status: 400 });
  }

  const parsed = updateNetworkFileSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    const updated = await updateNetworkFileWithAudit({
      actor,
      fileId: parsedId.data,
      data: parsed.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "File jalur berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui file jalur.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeNetworkMapManageApi();
  if (error) return error;

  const parsedId = await parseId(context);
  if (!parsedId.success) return validationErrorResponse(parsedId.error);

  try {
    const deleted = await deleteNetworkFileWithAudit({
      actor,
      fileId: parsedId.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "File jalur berhasil dihapus dari peta.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus file jalur.");
  }
}
