import { Suspense } from "react";
import { HelpdeskPerformanceView } from "@/components/performance/helpdesk-performance-view";
import { TechnicianPerformanceView } from "@/components/performance/technician-performance-view";
import { PageSkeleton } from "@/components/shared/skeletons";
import { getHelpdeskPerformance } from "@/lib/helpdesk-performance-data";
import { normalizePerformancePeriod } from "@/lib/performance-period";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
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

  if (user.roleName === ROLES.TEKNISI) {
    const data = await getTechnicianPerformance(user, period);
    return <TechnicianPerformanceView data={data} period={period} />;
  }

  // Semua role yang diberi akses menu Performa Tiket (HELPDESK, SUPER ADMIN,
  // atau role lain hasil pengaturan Role & Permission) memakai ringkasan
  // performa tiket pribadi, tidak lagi ditolak ke /unauthorized.
  const data = await getHelpdeskPerformance(user, period);
  return (
    <HelpdeskPerformanceView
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
