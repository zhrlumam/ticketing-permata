import { Suspense } from "react";
import { CustomersClient } from "@/components/customers/customers-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listAreaOptions } from "@/lib/area-service";
import { listCustomers } from "@/lib/customer-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listResellerOptions } from "@/lib/reseller-service";
import { listServicePackages } from "@/lib/service-catalog";

export const metadata = {
  title: "Data Pelanggan",
};

async function CustomersContent() {
  const actor = await requirePermission(PERMISSIONS.CUSTOMERS_VIEW);
  const canManageCustomers = hasPermission(actor, PERMISSIONS.CUSTOMERS_MANAGE);
  const canImportCustomers =
    canManageCustomers &&
    hasPermission(actor, PERMISSIONS.AREAS_MANAGE) &&
    hasPermission(actor, PERMISSIONS.RESELLERS_MANAGE);
  const [initialData, packages, areas, resellers] = await Promise.all([
    listCustomers({ page: 1, limit: 10 }),
    listServicePackages(),
    listAreaOptions(),
    listResellerOptions(),
  ]);

  return (
    <CustomersClient
      initialData={initialData}
      initialPackages={packages}
      initialAreas={areas}
      initialResellers={resellers}
      canManageCustomers={canManageCustomers}
      canImportCustomers={canImportCustomers}
    />
  );
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <CustomersContent />
    </Suspense>
  );
}
