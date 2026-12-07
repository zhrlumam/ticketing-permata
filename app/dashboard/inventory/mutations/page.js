import { Suspense } from "react";
import { MutationsClient } from "@/components/inventory/mutations-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import {
  getInventoryFormOptions,
  listInventoryTransactions,
} from "@/lib/inventory-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Mutasi & Riwayat Stok",
};

async function MutationsContent() {
  const actor = await requirePermission(PERMISSIONS.INVENTORY_VIEW);
  const canMutateInventory = hasPermission(actor, PERMISSIONS.INVENTORY_MUTATE);

  const [initialData, formOptions] = await Promise.all([
    listInventoryTransactions({ page: 1, limit: 15 }),
    getInventoryFormOptions(),
  ]);

  return (
    <MutationsClient
      initialData={initialData}
      formOptions={formOptions}
      canMutateInventory={canMutateInventory}
    />
  );
}

export default function InventoryMutationsPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <MutationsContent />
    </Suspense>
  );
}
