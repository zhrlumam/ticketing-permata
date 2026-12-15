import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import { sanitizeClientErrorPayload } from "@/lib/client-error-report";

export async function POST(request) {
  const { user, error } = await authorizeApi();
  if (error) return error;

  let body = null;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Body request bukan JSON yang valid." },
      { status: 400 }
    );
  }

  const payload = sanitizeClientErrorPayload(body || {});
  if (!payload) {
    return NextResponse.json(
      { success: false, message: "Pesan error wajib diisi." },
      { status: 400 }
    );
  }

  try {
    const referer = request.headers.get("referer");
    let path = payload.path;
    if (!path && referer) {
      try {
        path = new URL(referer).pathname.slice(0, 254);
      } catch {
        path = null;
      }
    }

    const meta = getRequestMeta(request);
    await recordAuditLog(prisma, {
      userId: user.id,
      action: "CLIENT_ERROR",
      entity: "ClientError",
      entityId: path,
      newData: {
        message: payload.message,
        path,
        source: payload.source,
        line: payload.line,
        column: payload.column,
        digest: payload.digest,
        stack: payload.stack,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err, "Gagal mencatat laporan error dari browser.");
  }
}
