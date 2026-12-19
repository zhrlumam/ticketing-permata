import { Suspense } from "react";
import { PackagesClient } from "@/components/packages/packages-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listServicePackages } from "@/lib/service-catalog";

export const metadata = {
  title: "Paket Internet",
};

async function PackagesContent() {
  const actor = await requirePermission(PERMISSIONS.SERVICES_VIEW, "packages");
  const canManagePackages = hasPermission(actor, PERMISSIONS.SERVICES_MANAGE);
  const initialPackages = await listServicePackages();

  return (
    <PackagesClient
      initialPackages={initialPackages}
      canManagePackages={canManagePackages}
    />
  );
}

export default function PackagesPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <PackagesContent />
    </Suspense>
  );
}
