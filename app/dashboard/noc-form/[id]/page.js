import { Suspense } from "react";
import { notFound } from "next/navigation";
import { NocDetailClient } from "@/components/noc/noc-detail-client";
import { DetailSkeleton } from "@/components/shared/skeletons";
import { getNocActivityById } from "@/lib/noc-report-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { uuidParamSchema } from "@/lib/validations/user";

export const metadata = {
  title: "Detail Kegiatan NOC",
};

async function NocDetailContent({ params }) {
  const user = await requirePermission(PERMISSIONS.NOC_REPORT_VIEW);
  const { id } = await params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const activity = await getNocActivityById({
    user,
    activityId: parsedId.data,
  });
  if (!activity) {
    notFound();
  }

  const canManage = hasPermission(user, PERMISSIONS.NOC_REPORT_MANAGE);

  return (
    <NocDetailClient activity={activity} canManage={canManage} />
  );
}

export default function NocDetailPage({ params }) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <NocDetailContent params={params} />
    </Suspense>
  );
}
