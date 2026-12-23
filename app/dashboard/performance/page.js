import { Suspense } from "react";
import { GlobalTicketPerformanceView } from "@/components/performance/global-ticket-performance-view";
import { TechnicianPerformanceView } from "@/components/performance/technician-performance-view";
import { PageSkeleton } from "@/components/shared/skeletons";
import { getGlobalTicketPerformance } from "@/lib/global-ticket-performance-data";
import { normalizePerformancePeriod } from "@/lib/performance-period";
import { isPersonalPerformanceRole } from "@/lib/performance-scope";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTechnicianPerformance } from "@/lib/technician-performance-data";

export const metadata = {
  title: "Performa Tiket",
};

async function PerformanceContent({ searchParams }) {
  const user = await requirePermission(
    PERMISSIONS.TICKETS_PERFORMANCE_VIEW,
    "performance"
  );
  const params = await searchParams;
  const period = normalizePerformancePeriod(params?.period);

  // Performance per akun hanya untuk petugas yang menerima penugasan:
  // TEKNISI dan NOC. Role pemantauan memakai ringkasan seluruh tiket.
  if (isPersonalPerformanceRole(user.roleName)) {
    const data = await getTechnicianPerformance(user, period);
    return (
      <TechnicianPerformanceView
        data={data}
        period={period}
        roleName={user.roleName}
      />
    );
  }

  const data = await getGlobalTicketPerformance(period);
  return (
    <GlobalTicketPerformanceView
      data={data}
      period={period}
      roleName={user.roleName}
    />
  );
}

export default function PerformancePage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <PerformanceContent searchParams={searchParams} />
    </Suspense>
  );
}
