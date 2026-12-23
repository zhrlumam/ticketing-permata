import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handleApiError } from "@/lib/api-response";
import { getRequestMeta, recordAuditLog } from "@/lib/audit";
import { getNocTeamPerformance } from "@/lib/noc-performance-data";
import { PERFORMANCE_PERIODS, normalizePerformancePeriod } from "@/lib/performance-period";
import { authorizeApi } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac-constants";

const BORDER_COLOR = "FFD5DEEA";
const HEADER_FILL = "FFE8EEF9";
const TITLE_FILL = "FF1F4E78";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const DATE_ONLY_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

function formatActivityDate(value) {
  if (!value) return "-";
  const [year, month, day] = String(value).split("-").map(Number);
  if (!year || !month || !day) return value;
  return DATE_ONLY_FORMATTER.format(new Date(Date.UTC(year, month - 1, day)));
}

function applyBorder(cell) {
  cell.border = {
    top: { style: "thin", color: { argb: BORDER_COLOR } },
    left: { style: "thin", color: { argb: BORDER_COLOR } },
    bottom: { style: "thin", color: { argb: BORDER_COLOR } },
    right: { style: "thin", color: { argb: BORDER_COLOR } },
  };
}

function writeTitle(worksheet, row, col, span, text) {
  const cell = worksheet.getCell(row, col);
  cell.value = text;
  worksheet.mergeCells(row, col, row, col + span - 1);
  cell.font = { bold: true, size: 12, color: { argb: "FFFFFFFF" } };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: TITLE_FILL },
  };
  cell.alignment = { vertical: "middle", horizontal: "left" };

  for (let index = 0; index < span; index += 1) {
    applyBorder(worksheet.getCell(row, col + index));
  }

  worksheet.getRow(row).height = 22;
  return row + 1;
}

function writeHeader(worksheet, row, col, headers) {
  headers.forEach((header, index) => {
    const cell = worksheet.getCell(row, col + index);
    cell.value = header;
    cell.font = { bold: true, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true,
    };
    applyBorder(cell);
  });

  worksheet.getRow(row).height = 30;
  return row + 1;
}

function writeValues(worksheet, row, col, values, { bold = false, center = [] } = {}) {
  values.forEach((value, index) => {
    const cell = worksheet.getCell(row, col + index);
    cell.value = value;
    cell.font = { size: 10, bold };
    cell.alignment = {
      vertical: "middle",
      horizontal: center.includes(index) ? "center" : "left",
      wrapText: false,
    };
    applyBorder(cell);
  });

  return row + 1;
}

function writeTable(worksheet, row, col, { headers, rows, total, center = [] }) {
  let currentRow = writeHeader(worksheet, row, col, headers);

  for (const values of rows) {
    currentRow = writeValues(worksheet, currentRow, col, values, { center });
  }

  if (total) {
    currentRow = writeValues(worksheet, currentRow, col, total, {
      bold: true,
      center,
    });
  }

  return currentRow;
}

function numberedRows(rows) {
  return rows.map((row, index) => [index + 1, ...row]);
}

export async function GET(request) {
  const { user, error } = await authorizeApi(PERMISSIONS.NOC_PERFORMANCE_VIEW);
  if (error) {
    return error;
  }

  const params = request.nextUrl.searchParams;
  const period = normalizePerformancePeriod(params.get("period"));
  const periodLabel =
    PERFORMANCE_PERIODS.find((option) => option.value === period)?.label ||
    period;

  try {
    const report = await getNocTeamPerformance(period);
    const { summary, nocUsers, activeActivities, recentWorks, ticketSummary } =
      report;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PermataOps";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Laporan Kinerja NOC");

    const widths = [6, 28, 30, 12, 12, 14, 14, 14, 14, 14, 16, 24];
    widths.forEach((width, index) => {
      worksheet.getColumn(index + 1).width = width;
    });

    worksheet.getCell(1, 1).value = "LAPORAN KINERJA NOC";
    worksheet.mergeCells(1, 1, 1, widths.length);
    worksheet.getCell(1, 1).font = {
      bold: true,
      size: 14,
      color: { argb: "FF1F4E78" },
    };
    worksheet.getCell(1, 1).alignment = {
      vertical: "middle",
      horizontal: "center",
    };
    worksheet.getRow(1).height = 26;

    worksheet.getCell(2, 1).value = `Periode: ${periodLabel} · ${formatDateTime(
      report.periodStart
    )} s.d. ${formatDateTime(report.periodEnd)}`;
    worksheet.mergeCells(2, 1, 2, widths.length);
    worksheet.getCell(2, 1).font = {
      italic: true,
      size: 10,
      color: { argb: "FF6B7280" },
    };
    worksheet.getCell(2, 1).alignment = { horizontal: "center" };

    let row = 4;

    row = writeTitle(worksheet, row, 1, 6, "Ringkasan Aktivitas");
    row = writeTable(worksheet, row, 1, {
      headers: ["No", "Indikator", "Nilai"],
      rows: [
        [1, "NOC Aktif", summary.activeNoc],
        [2, "NOC Mengisi Aktivitas", summary.reportingNoc],
        [3, "Total Kegiatan", summary.totalActivities],
        [4, "Kegiatan Berlangsung", summary.activeActivities],
        [5, "Kegiatan Selesai", summary.completedActivities],
        [6, "Tingkat Penyelesaian (%)", summary.completionRate],
        [7, "Total Pekerjaan", summary.totalWorks],
        [8, "Rata-rata Pekerjaan per Kegiatan", summary.averageWorksPerActivity],
        [9, "Pekerjaan Bercatatan", summary.revisedWorks],
      ],
      center: [0, 2],
    });

    row += 1;

    row = writeTitle(worksheet, row, 1, 6, "Ringkasan Performa Tiket NOC");
    row = writeTable(worksheet, row, 1, {
      headers: ["No", "Indikator", "Nilai"],
      rows: [
        [1, "Tiket Ditangani NOC", ticketSummary.taken],
        [2, "Tiket Selesai NOC", ticketSummary.completed],
        [3, "Tiket Sedang Dikerjakan", ticketSummary.active],
        [4, "Tingkat Penyelesaian Tiket (%)", ticketSummary.completionRate],
        [
          5,
          "Rata-rata Pengerjaan Tiket (menit)",
          ticketSummary.averageDurationMinutes,
        ],
      ],
      center: [0, 2],
    });

    row += 1;

    row = writeTitle(worksheet, row, 1, widths.length, "Kinerja per NOC");
    row = writeTable(worksheet, row, 1, {
      headers: [
        "No",
        "NOC",
        "Email",
        "Status",
        "Kegiatan",
        "Berlangsung",
        "Selesai",
        "Rasio (%)",
        "Pekerjaan",
        "Rata-rata Pekerjaan",
        "Bercatatan",
        "Kegiatan Terakhir",
      ],
      rows: numberedRows(
        nocUsers.map((item) => [
          item.name,
          item.email || "-",
          item.isActive ? "Aktif" : "Nonaktif",
          item.activities,
          item.activeActivities,
          item.completedActivities,
          item.completionRate,
          item.works,
          item.averageWorksPerActivity,
          item.revisedWorks,
          item.lastActivityDate
            ? formatActivityDate(item.lastActivityDate)
            : "-",
        ])
      ),
      center: [0, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    });

    row += 1;

    row = writeTitle(worksheet, row, 1, 7, "Kinerja Tiket per NOC");
    row = writeTable(worksheet, row, 1, {
      headers: [
        "No",
        "NOC",
        "Email",
        "Status",
        "Tiket Ditangani",
        "Tiket Selesai",
        "Sedang Dikerjakan",
        "Rata-rata Pengerjaan (menit)",
        "Tingkat Penyelesaian (%)",
      ],
      rows: numberedRows(
        nocUsers.map((item) => [
          item.name,
          item.email || "-",
          item.isActive ? "Aktif" : "Nonaktif",
          item.ticketsTaken || 0,
          item.ticketsCompleted || 0,
          item.ticketsActive || 0,
          item.averageTicketDurationMinutes || 0,
          item.ticketCompletionRate || 0,
        ])
      ),
      center: [0, 3, 4, 5, 6, 7, 8],
    });

    row += 1;

    row = writeTitle(worksheet, row, 1, widths.length, "Kegiatan Berlangsung");
    if (activeActivities.length === 0) {
      worksheet.getCell(row, 1).value =
        "Tidak ada kegiatan berlangsung pada periode ini.";
      worksheet.mergeCells(row, 1, row, 7);
      worksheet.getCell(row, 1).font = { italic: true, size: 10 };
      row += 2;
    } else {
      row = writeTable(worksheet, row, 1, {
        headers: [
          "No",
          "Nama Kegiatan",
          "Tanggal",
          "Lokasi",
          "NOC",
          "Jumlah Pekerjaan",
        ],
        rows: numberedRows(
          activeActivities.map((item) => [
            item.title,
            formatActivityDate(item.activityDate),
            item.location || "-",
            item.nocName,
            item.workCount,
          ])
        ),
        center: [0, 2, 5],
      });
      row += 1;
    }

    row = writeTitle(worksheet, row, 1, widths.length, "Pekerjaan Terbaru");
    if (recentWorks.length === 0) {
      worksheet.getCell(row, 1).value =
        "Belum ada pekerjaan yang dicatat pada periode ini.";
      worksheet.mergeCells(row, 1, row, 7);
      worksheet.getCell(row, 1).font = { italic: true, size: 10 };
    } else {
      writeTable(worksheet, row, 1, {
        headers: [
          "No",
          "Waktu Input",
          "Nama / Uraian Pekerjaan",
          "Kegiatan",
          "NOC",
          "Jumlah IP / VLAN",
          "Jumlah Perangkat",
          "Catatan",
        ],
        rows: numberedRows(
          recentWorks.map((item) => [
            formatDateTime(item.createdAt),
            item.workDescription,
            item.activityTitle,
            item.nocName,
            item.ipCount,
            item.deviceCount,
            item.revisionNote || "-",
          ])
        ),
        center: [0, 1, 5, 6],
      });
    }

    worksheet.pageSetup = {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.5,
        bottom: 0.5,
        header: 0.2,
        footer: 0.2,
      },
    };

    const buffer = await workbook.xlsx.writeBuffer();

    try {
      const meta = getRequestMeta(request);
      await recordAuditLog(prisma, {
        userId: user.id,
        action: "NOC_PERFORMANCE_REPORT_EXPORTED",
        entity: "NocPerformanceReport",
        entityId: period,
        newData: { period, periodLabel },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    } catch (auditError) {
      console.error("Gagal mencatat audit export performa NOC:", auditError);
    }

    const filename = `laporan-kinerja-noc-${period}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal membuat export laporan kinerja NOC.");
  }
}
