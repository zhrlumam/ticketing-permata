import { Suspense } from "react";
import { OdpTypesClient } from "@/components/odp-types/odp-types-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listOdpTypes } from "@/lib/odp-type-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Tipe ODP",
};

async function OdpTypesContent() {
  const actor = await requirePermission(PERMISSIONS.SERVICES_VIEW, "odp-types");
  const canManageOdpTypes = hasPermission(
    actor,
    PERMISSIONS.SERVICES_MANAGE
  );
  const initialOdpTypes = await listOdpTypes();

  return (
    <OdpTypesClient
      initialOdpTypes={initialOdpTypes}
      canManageOdpTypes={canManageOdpTypes}
    />
  );
}

export default function OdpTypesPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <OdpTypesContent />
    </Suspense>
  );
}
