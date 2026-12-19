import { Suspense } from "react";
import { LocationsClient } from "@/components/inventory/locations-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listStockLocations } from "@/lib/inventory-service";
import { canUseInventoryWritePermission } from "@/lib/inventory-access";
import { hasPermission, requireInventorySection } from "@/lib/permissions";
import { listResellerOptions } from "@/lib/reseller-service";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Gudang Stock",
};

async function LocationsContent() {
  const actor = await requireInventorySection("/dashboard/inventory/locations");
  const canManageInventory = canUseInventoryWritePermission(
    actor.roleName,
    hasPermission(actor, PERMISSIONS.INVENTORY_MANAGE)
  );
  const canDeleteInventory = canUseInventoryWritePermission(
    actor.roleName,
    hasPermission(actor, PERMISSIONS.INVENTORY_DELETE)
  );
  const [initialLocations, resellerOptions] = await Promise.all([
    listStockLocations(),
    listResellerOptions(),
  ]);

  return (
    <LocationsClient
      initialLocations={initialLocations}
      resellerOptions={resellerOptions}
      canManageInventory={canManageInventory}
      canDeleteInventory={canDeleteInventory}
      roleName={actor.roleName}
    />
  );
}

export default function InventoryLocationsPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <LocationsContent />
    </Suspense>
  );
}
