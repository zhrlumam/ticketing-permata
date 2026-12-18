import { Suspense } from "react";
import { NocFormClient } from "@/components/noc/noc-form-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listNocActivities } from "@/lib/noc-report-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

export const metadata = {
  title: "Aktivitas",
};

async function NocFormContent() {
  const user = await requirePermission(PERMISSIONS.NOC_REPORT_VIEW);
  const canManage = hasPermission(user, PERMISSIONS.NOC_REPORT_MANAGE);
  const activities = await listNocActivities({ user });

  return (
    <NocFormClient
      initialActivities={activities}
      canManage={canManage}
      showOwner={user.roleName !== ROLES.NOC}
    />
  );
}

export default function NocFormPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <NocFormContent />
    </Suspense>
  );
}
