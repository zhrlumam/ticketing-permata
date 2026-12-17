import { Suspense } from "react";
import { notFound } from "next/navigation";
import { TechnicianPerformanceDetailView } from "@/components/performance/technician-performance-detail-view";
import { DetailSkeleton } from "@/components/shared/skeletons";
import { normalizePerformancePeriod } from "@/lib/performance-period";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTechnicianPerformanceDetail } from "@/lib/technician-team-performance-data";
import { uuidParamSchema } from "@/lib/validations/user";

export const metadata = {
  title: "Detail Performa Teknisi",
};

async function TechnicianPerformanceDetailContent({ params, searchParams }) {
  await requirePermission(PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW);
  const { userId } = await params;
  const parsedUserId = uuidParamSchema.safeParse(userId);

  if (!parsedUserId.success) {
    notFound();
  }

  const query = await searchParams;
  const period = normalizePerformancePeriod(query?.period);
  const data = await getTechnicianPerformanceDetail(parsedUserId.data, period);

  if (!data) {
    notFound();
  }

  return <TechnicianPerformanceDetailView data={data} period={period} />;
}

export default function TechnicianPerformanceDetailPage({
  params,
  searchParams,
}) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <TechnicianPerformanceDetailContent
        params={params}
        searchParams={searchParams}
      />
    </Suspense>
  );
}
