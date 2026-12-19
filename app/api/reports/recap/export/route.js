import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  canViewLivePeriodRecap,
  getEntryResellerLabel,
  getPeriodRecap,
  getPeriodRecapSubmission,
  isFinanceDirector,
} from "@/lib/period-recap-service";
import { prisma } from "@/lib/prisma";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";

function materialsText(entry, source) {
  const group = entry.materialGroups.find((g) => g.source === source);
  if (!group) return "";
  return group.items
    .map((i) => `${i.name} : ${i.quantity}${i.unit ? ` ${i.unit.toUpperCase()}` : ""}`)
    .join("\n");
}

export async function GET(request) {
  const { user, error } = await authorizeApi(
    PERMISSIONS.REPORTS_OPERATIONAL_EXPORT,
    "reports-recap"
  );
  if (error) return error;

  const params = request.nextUrl.searchParams;
  const submissionId = params.get("submission") || undefined;

  // Direktur Keuangan hanya boleh mengekspor snapshot yang
  // sudah disubmit Helpdesk, tidak pernah data live/draft.
  if (!submissionId && isFinanceDirector(user)) {
    return NextResponse.json(
      {
        success: false,
        message: "Direktur Keuangan hanya dapat mengekspor rekap yang sudah disubmit oleh Helpdesk.",
      },
      { status: 403 }
    );
  }
  if (!submissionId && !canViewLivePeriodRecap(user)) {
    return NextResponse.json(
      { success: false, message: "Anda tidak memiliki izin mengekspor rekap draft." },
      { status: 403 }
    );
  }

  try {
    const reseller = params.get("reseller") || undefined;
    let recap = submissionId
      ? await getPeriodRecapSubmission(submissionId)
      : await getPeriodRecap({
          periodKey: params.get("period") || undefined,
          type: params.get("type") || undefined,
          statuses: params.get("status") || undefined,
          dateFrom: params.get("from") || undefined,
          dateTo: params.get("to") || undefined,
          search: params.get("search") || undefined,
          reseller,
        });

    if (submissionId && recap && reseller) {
      recap = {
        ...recap,
        entries: recap.entries.filter((e) => getEntryResellerLabel(e) === reseller),
      };
      recap.total = recap.entries.length;
    }

    if (submissionId && !recap) {
      return NextResponse.json(
        { success: false, message: "Rekap yang disubmit tidak ditemukan." },
        { status: 404 }
      );
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PermataOps";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet(`Rekap ${recap.type}`);

    sheet.mergeCells(1, 1, 1, 8);
    const title = sheet.getCell(1, 1);
    title.value = `REKAP ${recap.type === "ALL" ? "SEMUA TIKET" : recap.type.replaceAll("_", " ")} ${recap.periodLabel}`;
    title.font = { bold: true, size: 14, color: { argb: "FF1F4E78" } };
    sheet.mergeCells(2, 1, 2, 8);
    sheet.getCell(2, 1).value =
      `Tiket tanggal ${recap.dateFrom} s/d ${recap.dateTo} - ${recap.total} tiket` +
      (reseller ? ` - Reseller: ${reseller}` : "");
    sheet.getCell(2, 1).font = { italic: true, size: 10, color: { argb: "FF6B7280" } };

    const headers = [
      "Nomor", "Nama", "Telepon", "Alamat", "Map", "Kendala/Layanan", "Paket", "Sales",
      "Teknisi", "NOC", "CS", "Pasang/Tanggal", "Long", "Lat", "Status", "Keterangan",
      "Material Kantor", "Material Mitra/Reseller", "SN Baru", "SN Lama",
    ];
    const headerRow = sheet.addRow([]);
    headers.forEach((h, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = h;
      cell.font = { bold: true, size: 10 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF9" } };
      cell.alignment = { wrapText: true, vertical: "middle" };
    });
    headers.forEach((_, i) => { sheet.getColumn(i + 1).width = i === 3 || i === 15 ? 34 : 16; });
    sheet.getColumn(2).width = 26;

    for (const e of recap.entries) {
      const row = sheet.addRow([
        e.ticketNumber,
        e.customerName || "",
        e.customerPhone || "",
        e.customerAddress || "",
        e.mapUrl || "",
        e.kendala || e.layanan || "",
        e.paket || "",
        e.salesName || "",
        e.technicians.join(", "),
        e.noc || "",
        e.cs || "",
        e.recapDateLabel,
        e.longitude || "",
        e.latitude || "",
        e.status,
        e.keterangan || "",
        materialsText(e, "GUDANG_KANTOR"),
        materialsText(e, "RESELLER"),
        e.snModemBaru || "",
        e.snModemLama || "",
      ]);
      row.alignment = { wrapText: true, vertical: "top" };
    }

    sheet.autoFilter = { from: { row: headerRow.number, column: 1 }, to: { row: headerRow.number, column: headers.length } };
    sheet.pageSetup = { orientation: "landscape", fitToPage: true, paperSize: 9 };

    const buffer = await workbook.xlsx.writeBuffer();

    try {
      const meta = getRequestMeta(request);
      await recordAuditLog(prisma, {
        userId: user.id,
        action: "PERIOD_RECAP_EXPORTED",
        entity: submissionId ? "PeriodRecapSubmission" : "PeriodRecap",
        entityId: submissionId || recap.periodKey,
        newData: {
          periodKey: recap.periodKey,
          type: recap.type,
          dateFrom: recap.dateFrom,
          dateTo: recap.dateTo,
          reseller: reseller || null,
          submissionId: submissionId || null,
          total: recap.total,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    } catch (auditError) {
      console.error("Gagal mencatat audit export rekap periode:", auditError);
    }

    const filename = `rekap-${recap.type.toLowerCase()}-${recap.periodKey}.xlsx`;
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal membuat export rekap periode.");
  }
}
