import { Suspense } from "react";
import { NocTeamPerformanceView } from "@/components/performance/noc-team-performance-view";
import { PageSkeleton } from "@/components/shared/skeletons";
import { getNocTeamPerformance } from "@/lib/noc-performance-data";
import { normalizePerformancePeriod } from "@/lib/performance-period";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Performa NOC",
};

async function NocPerformanceContent({ searchParams }) {
  await requirePermission(PERMISSIONS.NOC_PERFORMANCE_VIEW);
  const params = await searchParams;
  const period = normalizePerformancePeriod(params?.period);
  const data = await getNocTeamPerformance(period);

  return <NocTeamPerformanceView data={data} period={period} />;
}

export default function NocPerformancePage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <NocPerformanceContent searchParams={searchParams} />
    </Suspense>
  );
}
