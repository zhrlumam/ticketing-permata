import { Suspense } from "react";
import { OperationalReport } from "@/components/reports/operational-report";
import { PageSkeleton } from "@/components/shared/skeletons";
import { getOperationalReport } from "@/lib/operational-report-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getCurrentPeriodKey,
  isValidPeriodKey,
} from "@/lib/ticket-period";
import { getTicketPeriods } from "@/lib/ticket-service";

export const metadata = {
  title: "Laporan Operasional",
};

function firstValue(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

async function OperationalReportContent({ searchParams }) {
  const user = await requirePermission(
    PERMISSIONS.REPORTS_OPERATIONAL_VIEW,
    "reports-operational"
  );

  const params = await searchParams;
  const requestedPeriod = firstValue(params?.period);
  const periodKey = isValidPeriodKey(requestedPeriod)
    ? requestedPeriod
    : getCurrentPeriodKey();

  const [periodOptions, report] = await Promise.all([
    getTicketPeriods(),
    getOperationalReport({ periodKey }),
  ]);

  return (
    <OperationalReport
      report={report}
      periodOptions={periodOptions}
      canExport={hasPermission(
        user,
        PERMISSIONS.REPORTS_OPERATIONAL_EXPORT
      )}
    />
  );
}

export default function OperationalReportPage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={10} />}>
      <OperationalReportContent searchParams={searchParams} />
    </Suspense>
  );
}
