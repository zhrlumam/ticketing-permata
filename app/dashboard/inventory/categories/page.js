import { Suspense } from "react";
import { CategoriesClient } from "@/components/inventory/categories-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listInventoryCategories } from "@/lib/inventory-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Kategori Material",
};

async function CategoriesContent() {
  const actor = await requirePermission(PERMISSIONS.INVENTORY_VIEW);
  const canManageInventory = hasPermission(actor, PERMISSIONS.INVENTORY_MANAGE);
  const canDeleteInventory = hasPermission(actor, PERMISSIONS.INVENTORY_DELETE);
  const initialCategories = await listInventoryCategories();

  return (
    <CategoriesClient
      initialCategories={initialCategories}
      canManageInventory={canManageInventory}
      canDeleteInventory={canDeleteInventory}
    />
  );
}

export default function InventoryCategoriesPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <CategoriesContent />
    </Suspense>
  );
}
