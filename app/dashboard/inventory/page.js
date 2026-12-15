import { Suspense } from "react";
import { InventoryItemsClient } from "@/components/inventory/inventory-items-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import {
  getInventoryFormOptions,
  listInventoryItems,
} from "@/lib/inventory-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Data Material & Stok",
};

async function InventoryItemsContent() {
  const actor = await requirePermission(PERMISSIONS.INVENTORY_VIEW);
  const canManageInventory = hasPermission(actor, PERMISSIONS.INVENTORY_MANAGE);
  const canDeleteInventory = hasPermission(actor, PERMISSIONS.INVENTORY_DELETE);
  const canMutateInventory = hasPermission(actor, PERMISSIONS.INVENTORY_MUTATE);

  const [initialData, formOptions] = await Promise.all([
    listInventoryItems({ page: 1, limit: 10 }),
    getInventoryFormOptions(),
  ]);

  return (
    <InventoryItemsClient
      initialData={initialData}
      formOptions={formOptions}
      canManageInventory={canManageInventory}
      canDeleteInventory={canDeleteInventory}
      canMutateInventory={canMutateInventory}
    />
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <InventoryItemsContent />
    </Suspense>
  );
}
