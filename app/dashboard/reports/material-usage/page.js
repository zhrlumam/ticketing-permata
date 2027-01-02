import { Suspense } from "react";
import { MaterialUsageReport } from "@/components/reports/material-usage-report";
import { PageSkeleton } from "@/components/shared/skeletons";
import {
  getMaterialUsageSummary,
  getResellerMaterialSummary,
  listMaterialUsageReport,
} from "@/lib/material-report-service";
import { requirePermission, hasPermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getCurrentPeriodKey,
  getPeriodLabel,
  isValidPeriodKey,
} from "@/lib/ticket-period";
import { getTicketPeriods, carryOverUnfinishedTickets } from "@/lib/ticket-service";

export const metadata = {
  title: "Laporan Penggunaan Material",
};

function firstValue(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

async function MaterialUsageReportContent({ searchParams }) {
  const user = await requirePermission(
    PERMISSIONS.REPORTS_MATERIAL_VIEW,
    "reports-material"
  );
  const canExport = hasPermission(user, PERMISSIONS.REPORTS_MATERIAL_EXPORT);

  const params = await searchParams;
  const requestedPeriod = firstValue(params?.period);
  const periodKey = isValidPeriodKey(requestedPeriod)
    ? requestedPeriod
    : getCurrentPeriodKey();
  const type = firstValue(params?.type) || "all";
  const source = firstValue(params?.source) || "all";
  const search = String(firstValue(params?.search) || "").trim().slice(0, 100);
  const requestedLimit = Number(firstValue(params?.limit));
  const limit = [5, 10, 25, 50, 100].includes(requestedLimit)
    ? requestedLimit
    : 10;
  const page = Math.max(Number(firstValue(params?.page)) || 1, 1);

  await carryOverUnfinishedTickets();

  const [periodOptions, data, summary, resellerSummary] = await Promise.all([
    getTicketPeriods(),
    listMaterialUsageReport({ periodKey, type, search, source, page, limit }),
    getMaterialUsageSummary({ periodKey, type, search, source }),
    getResellerMaterialSummary({ periodKey, type, search, source }),
  ]);

  return (
    <MaterialUsageReport
      data={data}
      summary={summary}
      resellerSummary={resellerSummary}
      periodLabel={getPeriodLabel(periodKey)}
      periodOptions={periodOptions}
      canExport={canExport}
    />
  );
}

export default function MaterialUsageReportPage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={10} />}>
      <MaterialUsageReportContent searchParams={searchParams} />
    </Suspense>
  );
}
