import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import {
  canNotifyPeriodRecap,
  submitPeriodRecap,
} from "@/lib/period-recap-service";

const schema = z.object({
  periodKey: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  type: z.string().optional(),
  statuses: z
    .array(
      z.enum([
        "BARU",
        "PROSES",
        "PENDING",
        "MENUNGGU_VERIFIKASI",
        "DITOLAK",
        "DONE",
        "DIBATALKAN",
      ])
    )
    .optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  search: z.string().max(100).optional(),
  confirmOverlap: z.boolean().optional(),
});

export async function POST(request) {
  const { user, error } = await authorizeApi(null, "reports-recap");
  if (error) return error;

  try {
    if (!canNotifyPeriodRecap(user)) {
      return NextResponse.json(
        { success: false, message: "Anda tidak memiliki izin mengirim rekap ke Direktur Keuangan." },
        { status: 403 }
      );
    }

    const { data: body, error: jsonError } = await parseJsonBody(request);
    if (jsonError) {
      return NextResponse.json({ success: false, message: jsonError }, { status: 400 });
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const result = await submitPeriodRecap({
      actor: user,
      confirmOverlap: Boolean(parsed.data.confirmOverlap),
      recapInput: {
        periodKey: parsed.data.periodKey,
        type: parsed.data.type,
        statuses: parsed.data.statuses,
        dateFrom: parsed.data.dateFrom,
        dateTo: parsed.data.dateTo,
        search: parsed.data.search,
      },
      meta: {
        ipAddress: request.headers.get("x-forwarded-for"),
        userAgent: request.headers.get("user-agent"),
      },
    });

    const snapshotCount = result.submissions?.length || 1;
    return NextResponse.json({
      success: true,
      message:
        snapshotCount > 1
          ? `${snapshotCount} rekap (per jenis tiket) tersimpan sebagai snapshot dan terkirim ke ${result.recipients} akun Direktur Keuangan.`
          : `Rekap tersimpan sebagai snapshot dan terkirim ke ${result.recipients} akun Direktur Keuangan.`,
      data: result,
    });
  } catch (err) {
    if (err.status) {
      return NextResponse.json({ success: false, message: err.message }, { status: err.status });
    }
    return handleApiError(err, "Gagal mengirim rekap ke Direktur Keuangan.");
  }
}
