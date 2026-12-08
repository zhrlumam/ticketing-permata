import { Suspense } from "react";
import { AreasClient } from "@/components/areas/areas-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listAreas } from "@/lib/area-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Area / Kode Area",
};

async function AreasContent() {
  const actor = await requirePermission(PERMISSIONS.AREAS_VIEW);
  const canManageAreas = hasPermission(actor, PERMISSIONS.AREAS_MANAGE);
  const initialAreas = await listAreas();

  return (
    <AreasClient
      initialAreas={initialAreas}
      canManageAreas={canManageAreas}
    />
  );
}

export default function AreasPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <AreasContent />
    </Suspense>
  );
}
