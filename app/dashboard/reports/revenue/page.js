import { Suspense } from "react";
import { RevenueReport } from "@/components/reports/revenue-report";
import { PageSkeleton } from "@/components/shared/skeletons";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getRevenueReport } from "@/lib/revenue-service";

export const metadata = {
  title: "Omset per Reseller",
};

function firstValue(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

async function RevenueContent({ searchParams }) {
  const user = await requirePermission(
    PERMISSIONS.REPORTS_REVENUE_VIEW,
    "reports-revenue"
  );

  const params = await searchParams;
  const period = firstValue(params?.period);

  const report = await getRevenueReport({ periodKey: period || undefined });

  return (
    <RevenueReport
      report={report}
      canUpload={hasPermission(user, PERMISSIONS.REPORTS_REVENUE_UPLOAD)}
      canExport={hasPermission(user, PERMISSIONS.REPORTS_REVENUE_EXPORT)}
      canDelete={hasPermission(user, PERMISSIONS.REPORTS_REVENUE_DELETE)}
    />
  );
}

export default function RevenuePage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={10} />}>
      <RevenueContent searchParams={searchParams} />
    </Suspense>
  );
}
