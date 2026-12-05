"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Pencil, UserCheck, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import {
  EditUserDialog,
  ResetPasswordDialog,
  ToggleUserStatusDialog,
} from "@/components/users/user-dialogs";
import { ROLES } from "@/lib/rbac-constants";

export function UserDetailActions({
  user,
  roles,
  canManageUsers,
  actorId,
  actorRoleName,
}) {
  const router = useRouter();
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  const canManageTarget =
    canManageUsers &&
    (actorRoleName === ROLES.SUPER_ADMIN ||
      user.role?.name !== ROLES.SUPER_ADMIN);

  if (!canManageTarget) {
    return null;
  }

  const isSelf = user.id === actorId;

  function handleSuccess(message) {
    if (message) {
      toast.success(message);
    }
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setEditOpen(true)}
      >
        <Pencil className="size-3.5" />
        Edit Data
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setResetOpen(true)}
      >
        <KeyRound className="size-3.5" />
        Reset Password
      </Button>

      <Button
        type="button"
        variant={user.isActive ? "destructive" : "default"}
        size="sm"
        disabled={isSelf && user.isActive}
        title={
          isSelf && user.isActive
            ? "Anda tidak dapat menonaktifkan akun Anda sendiri"
            : undefined
        }
        onClick={() => setStatusOpen(true)}
      >
        {user.isActive ? (
          <>
            <UserMinus className="size-3.5" />
            Nonaktifkan Akun
          </>
        ) : (
          <>
            <UserCheck className="size-3.5" />
            Aktifkan Akun
          </>
        )}
      </Button>

      <EditUserDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        user={user}
        roles={roles}
        actorRoleName={actorRoleName}
        onSuccess={(_updated, msg) => handleSuccess(msg)}
      />

      <ResetPasswordDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        user={user}
        onSuccess={(msg) => handleSuccess(msg)}
      />

      <ToggleUserStatusDialog
        open={statusOpen}
        onOpenChange={setStatusOpen}
        user={user}
        onSuccess={(_updated, msg) => handleSuccess(msg)}
      />
    </div>
  );
}
