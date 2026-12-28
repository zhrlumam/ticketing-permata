import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MaintenanceObjectsClient } from "@/components/maintenance-objects/maintenance-objects-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { getAuthenticatedUser } from "@/lib/permissions";
import { listMaintenanceObjects } from "@/lib/maintenance-object-service";
import { ROLES } from "@/lib/rbac-constants";

export const metadata = {
  title: "Objek Pemeliharaan",
};

async function MaintenanceObjectsContent() {
  const actor = await getAuthenticatedUser();
  if (!actor) {
    redirect("/login");
  }
  if (actor.roleName !== ROLES.SUPER_ADMIN) {
    redirect("/unauthorized");
  }

  const initialObjects = await listMaintenanceObjects();

  return <MaintenanceObjectsClient initialObjects={initialObjects} />;
}

export default function MaintenanceObjectsPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <MaintenanceObjectsContent />
    </Suspense>
  );
}
