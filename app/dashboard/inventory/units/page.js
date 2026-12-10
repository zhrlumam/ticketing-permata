import { Suspense } from "react";
import { UnitsClient } from "@/components/inventory/units-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listMaterialUnits } from "@/lib/inventory-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Satuan Material",
};

async function UnitsContent() {
  const actor = await requirePermission(PERMISSIONS.INVENTORY_VIEW);
  const canManageInventory = hasPermission(actor, PERMISSIONS.INVENTORY_MANAGE);
  const initialUnits = await listMaterialUnits();

  return (
    <UnitsClient
      initialUnits={initialUnits}
      canManageInventory={canManageInventory}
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
