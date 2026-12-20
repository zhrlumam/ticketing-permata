"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Shield,
  Users,
} from "lucide-react";
import { RoleMenuMatrix } from "@/components/roles/role-menu-matrix";
import { RoleMenuSettings } from "@/components/roles/role-menu-settings";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/states";
import { RoleBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import {
  FINANCE_DIRECTOR_ONLY_PERMISSIONS,
  PERMISSION_GROUPS,
  ROLES,
  SUPER_ADMIN_REQUIRED_PERMISSIONS,
} from "@/lib/rbac-constants";
import {
  getAutoGrantedPermissionsForMenus,
  isMenuLeafPermissionKey,
  isMenuPermissionKey,
} from "@/lib/menu-access";
import { cn } from "@/lib/utils";

function setsAreEqual(setA, setB) {
  if (setA.size !== setB.size) return false;
  for (const item of setA) {
    if (!setB.has(item)) return false;
  }
  return true;
}

function splitRolePermissions(permissions = []) {
  const feature = new Set();
  const menu = new Set();
  for (const permission of permissions) {
    const key =
      typeof permission === "string" ? permission : permission?.key;
    if (!key) continue;
    if (isMenuLeafPermissionKey(key)) {
      menu.add(key);
    } else if (!isMenuPermissionKey(key)) {
      feature.add(key);
    }
  }
  return { feature, menu };
}

function countFeaturePermissions(role) {
  return (role.permissions || []).filter((permission) => {
    const key =
      typeof permission === "string" ? permission : permission?.key;
    return key && !isMenuPermissionKey(key);
  }).length;
}

export function RolesClient({
  initialRoles,
  allPermissions,
  canManageRoles,
  actorRoleName,
  actorPermissions,
}) {
  const router = useRouter();
  const toast = useToast();
  const [roles, setRoles] = useState(initialRoles);
  const [selectedRoleId, setSelectedRoleId] = useState(
    initialRoles[0]?.id || ""
  );

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || roles[0] || null,
    [roles, selectedRoleId]
  );

  const savedPermissions = useMemo(
    () => splitRolePermissions(selectedRole?.permissions),
    [selectedRole]
  );
  const savedKeysSet = savedPermissions.feature;
  const savedMenuKeysSet = savedPermissions.menu;

  const initialSplit = useMemo(
    () => splitRolePermissions(initialRoles[0]?.permissions),
    [initialRoles]
  );
  const [draftKeys, setDraftKeys] = useState(() => new Set(initialSplit.feature));
  const [draftMenuKeys, setDraftMenuKeys] = useState(
    () => new Set(initialSplit.menu)
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const permissionByKey = useMemo(() => {
    const map = new Map();
    for (const perm of allPermissions) {
      map.set(perm.key, perm);
    }
    return map;
  }, [allPermissions]);

  const actorPermSet = useMemo(
    () => new Set(actorPermissions || []),
    [actorPermissions]
  );

  const isRoleEditable = Boolean(
    canManageRoles &&
      selectedRole &&
      (actorRoleName === ROLES.SUPER_ADMIN ||
        selectedRole.name !== ROLES.SUPER_ADMIN)
  );

  const isSuperAdminRole = selectedRole?.name === ROLES.SUPER_ADMIN;
  const isMenuEditable = Boolean(isRoleEditable && !isSuperAdminRole);

  const hasFeatureChanges = selectedRole
    ? !setsAreEqual(draftKeys, savedKeysSet)
    : false;
  const hasMenuChanges = selectedRole
    ? !isSuperAdminRole &&
      !setsAreEqual(draftMenuKeys, savedMenuKeysSet)
    : false;
  const hasChanges = hasFeatureChanges || hasMenuChanges;

  function handleSelectRole(role) {
    const split = splitRolePermissions(role.permissions);
    setSelectedRoleId(role.id);
    setDraftKeys(split.feature);
    setDraftMenuKeys(split.menu);
    setErrorMessage("");
  }

  function getPermissionLockReason(permKey) {
    if (!isRoleEditable) {
      if (!canManageRoles) {
        return "Anda hanya memiliki akses melihat role dan permission.";
      }
      return "Hanya SUPER ADMIN yang dapat mengubah permission role SUPER ADMIN.";
    }

    if (
      selectedRole?.name !== ROLES.DIREKTUR_KEUANGAN &&
      FINANCE_DIRECTOR_ONLY_PERMISSIONS.includes(permKey)
    ) {
      return "Khusus role DIREKTUR KEUANGAN (ketentuan sistem).";
    }

    if (
      selectedRole?.name === ROLES.SUPER_ADMIN &&
      SUPER_ADMIN_REQUIRED_PERMISSIONS.includes(permKey)
    ) {
      return "Permission inti SUPER ADMIN tidak dapat dinonaktifkan.";
    }

    if (
      actorRoleName !== ROLES.SUPER_ADMIN &&
      !actorPermSet.has(permKey)
    ) {
      return "Anda tidak berhak mengatur permission yang tidak Anda miliki.";
    }

    return null;
  }

  function togglePermission(permKey) {
    if (getPermissionLockReason(permKey)) return;

    setDraftKeys((prev) => {
      const next = new Set(prev);
      if (next.has(permKey)) {
        next.delete(permKey);
      } else {
        next.add(permKey);
      }
      return next;
    });
    setErrorMessage("");
  }

  function toggleMenuPermission(permissionKey) {
    if (!isMenuEditable) return;
    setDraftMenuKeys((prev) => {
      const next = new Set(prev);
      if (next.has(permissionKey)) {
        next.delete(permissionKey);
      } else {
        next.add(permissionKey);
      }
      return next;
    });
    setErrorMessage("");
  }

  function handleResetDraft() {
    setDraftKeys(new Set(savedKeysSet));
    setDraftMenuKeys(new Set(savedMenuKeysSet));
    setErrorMessage("");
  }

  async function handleSaveConfirmed() {
    if (!selectedRole || !isRoleEditable || !hasChanges) return;

    setSaving(true);
    setErrorMessage("");

    try {
      let updatedRole = null;

      if (hasFeatureChanges) {
        const response = await fetch(
          `/api/roles/${selectedRole.id}/permissions`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              permissionKeys: Array.from(draftKeys),
            }),
          }
        );
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          const msg =
            payload.message || "Gagal menyimpan perubahan permission.";
          setErrorMessage(msg);
          toast.error(msg);
          return;
        }

        updatedRole = payload.data;
        setRoles((prev) =>
          prev.map((item) =>
            item.id === updatedRole.id ? updatedRole : item
          )
        );
      }

      if (hasMenuChanges) {
        const response = await fetch(
          `/api/roles/${selectedRole.id}/menus`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              menuKeys: Array.from(draftMenuKeys),
            }),
          }
        );
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          const msg =
            payload.message || "Gagal menyimpan pengaturan menu role.";
          setErrorMessage(msg);
          toast.error(msg);
          return;
        }

        updatedRole = payload.data;
        setRoles((prev) =>
          prev.map((item) =>
            item.id === updatedRole.id ? updatedRole : item
          )
        );
      }

      if (updatedRole) {
        const split = splitRolePermissions(updatedRole.permissions);
        setDraftKeys(split.feature);
        setDraftMenuKeys(split.menu);
      }

      setConfirmOpen(false);
      toast.success(
        `Perubahan role ${selectedRole.name} berhasil disimpan.`
      );
      router.refresh();
    } catch {
      const msg = "Terjadi kesalahan jaringan saat menyimpan perubahan.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  const previewRoles = useMemo(() => {
    if (!selectedRole) return roles;
    const autoGrantedKeys = getAutoGrantedPermissionsForMenus(
      Array.from(draftMenuKeys),
      selectedRole.name,
      Array.from(draftKeys)
    );
    const permissions = [
      ...new Set([...draftKeys, ...autoGrantedKeys, ...draftMenuKeys]),
    ].map((key) => ({
      key,
    }));
    return roles.map((role) =>
      role.id === selectedRole.id ? { ...role, permissions } : role
    );
  }, [roles, selectedRole, draftKeys, draftMenuKeys]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Kontrol Akses Berbasis Role"
        title="Manajemen Role & Permission"
        description={`Kelola hak akses untuk ${roles.length} role utama PermataOps. Seluruh perubahan tersimpan di database RolePermission dan divalidasi di server.`}
        badge={
          <Badge variant={canManageRoles ? "default" : "muted"}>
            {canManageRoles ? "Mode Kelola Aktif" : "Mode Lihat Saja"}
          </Badge>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Daftar 5 Role */}
        <aside className="min-w-0 space-y-3 lg:col-span-4">
          {roles.map((role) => {
            const isSelected = role.id === selectedRole?.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => handleSelectRole(role)}
                className={cn(
                  "min-w-0 w-full cursor-pointer rounded-2xl border p-4 text-left transition-all",
                  isSelected
                    ? "border-primary bg-card ring-2 ring-primary/15 shadow-[0_6px_20px_rgba(67,53,167,0.08)]"
                    : "border-border bg-card hover:border-primary/35 hover:bg-brand-soft/20"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <RoleBadge roleName={role.name} />
                  <Badge variant={isSelected ? "default" : "muted"}>
                    {countFeaturePermissions(role)} izin
                  </Badge>
                </div>

                {role.description ? (
                  <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                    {role.description}
                  </p>
                ) : null}

                <div className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Users className="size-3.5 text-primary" />
                  <span>{role.userCount} pengguna terdaftar</span>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Panel Permission Role Terpilih */}
        <Card className="overflow-hidden lg:col-span-8">
          {selectedRole ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-foreground">
                      {selectedRole.name}
                    </h3>
                    <Badge variant="outline">
                      {draftKeys.size} / {allPermissions.length} permission aktif
                    </Badge>
                    {hasChanges ? (
                      <Badge variant="warm">Ada perubahan belum disimpan</Badge>
                    ) : null}
                  </div>
                  {selectedRole.description ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {selectedRole.description}
                    </p>
                  ) : null}
                </div>

                {isRoleEditable ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!hasChanges || saving}
                      onClick={handleResetDraft}
                    >
                      <RotateCcw className="size-3.5" />
                      Reset
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!hasChanges || saving}
                      onClick={() => setConfirmOpen(true)}
                    >
                      {saving ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" />
                          Menyimpan...
                        </>
                      ) : (
                        <>
                          <Save className="size-3.5" />
                          Simpan Perubahan
                        </>
                      )}
                    </Button>
                  </div>
                ) : null}
              </div>

              <CardContent className="space-y-5">
                {!isRoleEditable ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
                    <Lock className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>
                      {!canManageRoles
                        ? "Anda hanya memiliki permission melihat role. Perubahan permission membutuhkan permission roles.manage."
                        : "Role SUPER ADMIN hanya dapat diubah oleh akun SUPER ADMIN."}
                    </span>
                  </div>
                ) : null}

                {errorMessage ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                ) : null}

                <div className="space-y-5">
                  {PERMISSION_GROUPS.map((group) => {
                    const groupPerms = group.keys
                      .map((key) => permissionByKey.get(key))
                      .filter(Boolean);

                    if (groupPerms.length === 0) return null;

                    const activeCount = groupPerms.filter((p) =>
                      draftKeys.has(p.key)
                    ).length;

                    return (
                      <div
                        key={group.id}
                        className="rounded-2xl border border-border bg-background/60 p-4"
                      >
                        <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            {group.label}
                          </h4>
                          <Badge variant="outline">
                            {activeCount} / {groupPerms.length} aktif
                          </Badge>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {groupPerms.map((perm) => {
                            const checked = draftKeys.has(perm.key);
                            const lockReason = getPermissionLockReason(perm.key);
                            const disabled = Boolean(lockReason) || saving;

                            return (
                              <label
                                key={perm.id}
                                title={
                                  lockReason || perm.description || perm.key
                                }
                                className={cn(
                                  "flex items-start gap-2.5 rounded-xl border p-3 transition",
                                  checked
                                    ? "border-primary/35 bg-brand-soft/45"
                                    : "border-border bg-card",
                                  disabled
                                    ? "cursor-not-allowed opacity-75"
                                    : "cursor-pointer hover:border-primary/50"
                                )}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={disabled}
                                  onChange={() => togglePermission(perm.key)}
                                  className="mt-0.5 size-4 accent-primary"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate font-mono text-xs font-semibold text-foreground">
                                      {perm.key}
                                    </span>
                                    {lockReason ? (
                                      <Lock className="size-3 shrink-0 text-muted-foreground" />
                                    ) : null}
                                  </div>
                                  {perm.description ? (
                                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                                      {perm.description}
                                    </p>
                                  ) : null}
                                  {lockReason &&
                                  isRoleEditable &&
                                  (FINANCE_DIRECTOR_ONLY_PERMISSIONS.includes(
                                    perm.key
                                  ) ||
                                    SUPER_ADMIN_REQUIRED_PERMISSIONS.includes(
                                      perm.key
                                    )) ? (
                                    <p className="mt-1 text-[10px] font-semibold text-warning">
                                      {lockReason}
                                    </p>
                                  ) : null}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-border pt-5">
                  <RoleMenuSettings
                    roleName={selectedRole.name}
                    menuKeys={draftMenuKeys}
                    featureKeys={draftKeys}
                    onToggle={toggleMenuPermission}
                    disabled={!isMenuEditable || saving}
                    lockedAll={isSuperAdminRole}
                  />
                </div>
              </CardContent>
            </>
          ) : (
            <EmptyState
              icon={Shield}
              title="Data role belum tersedia"
              description="Jalankan seeding database untuk mengisi role dan permission awal."
            />
          )}
        </Card>
      </div>

      <RoleMenuMatrix
        roles={previewRoles}
        selectedRoleId={selectedRole?.id || ""}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Simpan Perubahan Role"
        description={
          selectedRole
            ? `Perubahan untuk role ${selectedRole.name} (${draftKeys.size} permission aktif, ${draftMenuKeys.size} menu aktif) akan langsung berlaku pada semua pengguna dengan role tersebut.`
            : ""
        }
        confirmLabel="Ya, Simpan Perubahan"
        variant="default"
        loading={saving}
        onConfirm={handleSaveConfirmed}
      />
    </div>
  );
}
