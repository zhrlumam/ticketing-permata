import { Suspense } from "react";
import { UsersClient } from "@/components/users/users-client";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { listRolesAndPermissions } from "@/lib/role-service";
import { listUsers } from "@/lib/user-service";

export const metadata = {
  title: "Manajemen Pengguna",
};

async function UsersContent() {
  const actor = await requirePermission(PERMISSIONS.USERS_VIEW);
  const canManageUsers = hasPermission(actor, PERMISSIONS.USERS_MANAGE);

  const [initialData, roleData] = await Promise.all([
    listUsers({ page: 1, limit: 10 }),
    listRolesAndPermissions(),
  ]);

  const roles = roleData.roles.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
  }));

  return (
    <UsersClient
      initialData={initialData}
      roles={roles}
      canManageUsers={canManageUsers}
      actorId={actor.id}
      actorRoleName={actor.roleName}
    />
  );
}

export default function UsersPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-card p-8 text-center text-sm text-muted-foreground">
          Memuat daftar pengguna...
        </div>
      }
    >
      <UsersContent />
    </Suspense>
  );
}
