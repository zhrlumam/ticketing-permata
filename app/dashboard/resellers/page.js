import { Suspense } from "react";
import { ResellersClient } from "@/components/resellers/resellers-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listAreaOptions } from "@/lib/area-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listResellers } from "@/lib/reseller-service";

export const metadata = {
  title: "Reseller",
};

async function ResellersContent() {
  const actor = await requirePermission(PERMISSIONS.RESELLERS_VIEW);
  const canManageResellers = hasPermission(
    actor,
    PERMISSIONS.RESELLERS_MANAGE
  );
  const [initialResellers, areas] = await Promise.all([
    listResellers(),
    listAreaOptions(),
  ]);

  return (
    <ResellersClient
      initialResellers={initialResellers}
      initialAreas={areas}
      canManageResellers={canManageResellers}
    />
  );
}

export default function ResellersPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <ResellersContent />
    </Suspense>
  );
}
