import { Suspense } from "react";
import { ServiceItemsClient } from "@/components/services/service-items-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listServiceItems } from "@/lib/service-item-service";

export const metadata = {
  title: "Layanan",
};

async function ServicesContent() {
  const actor = await requirePermission(PERMISSIONS.SERVICES_VIEW, "services");
  const canManageServiceItems = hasPermission(
    actor,
    PERMISSIONS.SERVICES_MANAGE
  );
  const initialServiceItems = await listServiceItems();

  return (
    <ServiceItemsClient
      initialServiceItems={initialServiceItems}
      canManageServiceItems={canManageServiceItems}
    />
  );
}

export default function ServicesPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <ServicesContent />
    </Suspense>
  );
}
