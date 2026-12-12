import { Suspense } from "react";
import { MaterialUsageReport } from "@/components/reports/material-usage-report";
import { PageSkeleton } from "@/components/shared/skeletons";
import {
  getMaterialUsageSummary,
  listMaterialUsageReport,
} from "@/lib/material-report-service";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getCurrentPeriodKey,
  getPeriodLabel,
  isValidPeriodKey,
} from "@/lib/ticket-period";
import { getTicketPeriods } from "@/lib/ticket-service";

export const metadata = {
  title: "Laporan Penggunaan Material",
};

function firstValue(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

async function MaterialUsageReportContent({ searchParams }) {
  await requirePermission(PERMISSIONS.REPORTS_MATERIAL_VIEW);

  const params = await searchParams;
  const requestedPeriod = firstValue(params?.period);
  const periodKey = isValidPeriodKey(requestedPeriod)
    ? requestedPeriod
    : getCurrentPeriodKey();
  const type = firstValue(params?.type) || "all";
  const source = firstValue(params?.source) || "all";
  const search = String(firstValue(params?.search) || "").trim().slice(0, 100);
  const page = Math.max(Number(firstValue(params?.page)) || 1, 1);

  const [periodOptions, data, summary] = await Promise.all([
    getTicketPeriods(),
    listMaterialUsageReport({ periodKey, type, search, source, page }),
    getMaterialUsageSummary({ periodKey, type, search, source }),
  ]);

  return (
    <MaterialUsageReport
      data={data}
      summary={summary}
      periodLabel={getPeriodLabel(periodKey)}
      periodOptions={periodOptions}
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
