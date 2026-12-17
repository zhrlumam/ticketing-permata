import { Suspense } from "react";
import { TechnicianTeamPerformanceView } from "@/components/performance/technician-team-performance-view";
import { PageSkeleton } from "@/components/shared/skeletons";
import { normalizePerformancePeriod } from "@/lib/performance-period";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTechnicianTeamPerformance } from "@/lib/technician-team-performance-data";

export const metadata = {
  title: "Performa Teknisi",
};

async function TechnicianPerformanceContent({ searchParams }) {
  await requirePermission(PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW);
  const params = await searchParams;
  const period = normalizePerformancePeriod(params?.period);
  const data = await getTechnicianTeamPerformance(period);

  return <TechnicianTeamPerformanceView data={data} period={period} />;
}

export default function TechnicianPerformancePage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <TechnicianPerformanceContent searchParams={searchParams} />
    </Suspense>
  );
}
