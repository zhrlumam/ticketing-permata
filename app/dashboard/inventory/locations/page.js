import { Suspense } from "react";
import { LocationsClient } from "@/components/inventory/locations-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listStockLocations } from "@/lib/inventory-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Gudang Stock",
};

async function LocationsContent() {
  const actor = await requirePermission(PERMISSIONS.INVENTORY_VIEW);
  const canManageInventory = hasPermission(actor, PERMISSIONS.INVENTORY_MANAGE);
  const initialLocations = await listStockLocations();

  return (
    <LocationsClient
      initialLocations={initialLocations}
      canManageInventory={canManageInventory}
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
