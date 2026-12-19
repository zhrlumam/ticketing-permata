import { Suspense } from "react";
import { UnitsClient } from "@/components/inventory/units-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listMaterialUnits } from "@/lib/inventory-service";
import { canUseInventoryWritePermission } from "@/lib/inventory-access";
import { hasPermission, requireInventorySection } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Satuan Material",
};

async function UnitsContent() {
  const actor = await requireInventorySection("/dashboard/inventory/units");
  const canManageInventory = canUseInventoryWritePermission(
    actor.roleName,
    hasPermission(actor, PERMISSIONS.INVENTORY_MANAGE)
  );
  const canDeleteInventory = canUseInventoryWritePermission(
    actor.roleName,
    hasPermission(actor, PERMISSIONS.INVENTORY_DELETE)
  );
  const initialUnits = await listMaterialUnits();

  return (
    <UnitsClient
      initialUnits={initialUnits}
      canManageInventory={canManageInventory}
      canDeleteInventory={canDeleteInventory}
    />
  );
}

export default function MaterialUnitsPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <UnitsContent />
    </Suspense>
  );
}
