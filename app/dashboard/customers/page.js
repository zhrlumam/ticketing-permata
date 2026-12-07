import { Suspense } from "react";
import { CustomersClient } from "@/components/customers/customers-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listCustomers } from "@/lib/customer-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listServicePackages } from "@/lib/service-catalog";

export const metadata = {
  title: "Data Pelanggan",
};

async function CustomersContent() {
  const actor = await requirePermission(PERMISSIONS.CUSTOMERS_VIEW);
  const canManageCustomers = hasPermission(actor, PERMISSIONS.CUSTOMERS_MANAGE);
  const [initialData, packages] = await Promise.all([
    listCustomers({ page: 1, limit: 10 }),
    listServicePackages(),
  ]);

  return (
    <CustomersClient
      initialData={initialData}
      initialPackages={packages}
      canManageCustomers={canManageCustomers}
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
