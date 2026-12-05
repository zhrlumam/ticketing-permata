import { Suspense } from "react";
import { RolesClient } from "@/components/roles/roles-client";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listRolesAndPermissions } from "@/lib/role-service";

export const metadata = {
  title: "Role & Permission",
};

async function RolesContent() {
  const actor = await requirePermission(PERMISSIONS.ROLES_VIEW);
  const canManageRoles = hasPermission(actor, PERMISSIONS.ROLES_MANAGE);
  const { roles, allPermissions } = await listRolesAndPermissions();

  return (
    <RolesClient
      initialRoles={roles}
      allPermissions={allPermissions}
      canManageRoles={canManageRoles}
      actorRoleName={actor.roleName}
      actorPermissions={actor.permissions}
    />
  );
}

export default function RolesPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-card p-8 text-center text-sm text-muted-foreground">
          Memuat data role dan permission...
        </div>
      }
    >
      <RolesContent />
    </Suspense>
  );
}
