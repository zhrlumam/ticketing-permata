"use client";

import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  NAV_GROUPS,
  getMenuPermissionKey,
  isMenuLeafPermissionKey,
} from "@/lib/menu-access";
import { cn } from "@/lib/utils";

function MenuToggleRow({
  item,
  roleName,
  menuKeys,
  featureKeys,
  onToggle,
  disabled,
  lockedAll,
  nested = false,
}) {
  const permissionKey = getMenuPermissionKey(item.key);
  const checked = lockedAll || menuKeys.has(permissionKey);
  const roleAllowed =
    Array.isArray(item.roles) && item.roles.includes(roleName);
  const requiredPermissions = item.permissions || [];
  const missingPermissions = roleAllowed
    ? []
    : requiredPermissions.filter((key) => !featureKeys.has(key));
  const isDisabled = disabled || lockedAll;
  const canRunWithoutFeature = missingPermissions.length === 0;

  return (
    <label
      title={
        lockedAll
          ? "SUPER ADMIN selalu memiliki akses penuh ke semua menu."
          : item.href
      }
      className={cn(
        "flex items-start gap-2.5 rounded-xl border p-2.5 transition",
        checked ? "border-primary/35 bg-brand-soft/45" : "border-border bg-card",
        isDisabled
          ? "cursor-not-allowed opacity-80"
          : "cursor-pointer hover:border-primary/50",
        nested && "ml-3"
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={isDisabled}
        onChange={() => {
          if (!isDisabled) onToggle(permissionKey);
        }}
        className="mt-0.5 size-4 accent-primary"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-foreground">
            {item.title}
          </span>
          {lockedAll ? (
            <Lock className="size-3 shrink-0 text-muted-foreground" />
          ) : null}
        </div>
        <span className="mt-0.5 block truncate font-mono text-[10px] text-muted-foreground">
          {item.href}
        </span>
        {!lockedAll && checked && !canRunWithoutFeature ? (
          <p className="mt-1 text-[10px] leading-relaxed text-warning">
            Permission fitur ditambahkan otomatis saat disimpan:{" "}
            {missingPermissions.join(", ")}
          </p>
        ) : null}
        {!lockedAll && !checked && !canRunWithoutFeature ? (
          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
            Saat diaktifkan, permission fitur ikut diberikan:{" "}
            {missingPermissions.join(", ")}
          </p>
        ) : null}
      </div>
    </label>
  );
}

export function RoleMenuSettings({
  roleName,
  menuKeys,
  featureKeys,
  onToggle,
  disabled = false,
  lockedAll = false,
}) {
  const totalMenus = NAV_GROUPS.reduce((total, group) => {
    for (const item of group.items) {
      total += item.children?.length || 1;
    }
    return total;
  }, 0);
  const activeCount = lockedAll
    ? totalMenus
    : [...menuKeys].filter(isMenuLeafPermissionKey).length;

  return (
    <section className="rounded-2xl border border-border bg-background/60 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
            Pengaturan Menu Sidebar
          </h4>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Aktifkan menu/submenu yang ingin tampil di sidebar role ini. Menu
            yang diaktifkan juga membuka akses halaman & API terkait sesuai
            permission fiturnya.
          </p>
        </div>
        <Badge variant={lockedAll ? "default" : "outline"}>
          {lockedAll ? `${totalMenus} / ${totalMenus} menu` : `${activeCount} / ${totalMenus} menu`}
        </Badge>
      </div>

      {lockedAll ? (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-primary/20 bg-brand-soft/40 px-3 py-2 text-[11px] text-primary">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          <span>
            SUPER ADMIN selalu memiliki akses penuh ke seluruh menu dan tidak
            dapat dibatasi dari panel ini.
          </span>
        </div>
      ) : null}

      <div className="space-y-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.id}>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {group.label}
            </p>
            <div className="space-y-2">
              {group.items.map((item) => {
                if (Array.isArray(item.children) && item.children.length > 0) {
                  return (
                    <div key={item.title} className="space-y-2">
                      <div className="flex items-center gap-2 px-1 text-[11px] font-semibold text-foreground">
                        <span>{item.title}</span>
                        <span className="font-mono text-[10px] font-normal text-muted-foreground">
                          {item.href}
                        </span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {item.children.map((child) => (
                          <MenuToggleRow
                            key={child.key}
                            item={child}
                            roleName={roleName}
                            menuKeys={menuKeys}
                            featureKeys={featureKeys}
                            onToggle={onToggle}
                            disabled={disabled}
                            lockedAll={lockedAll}
                            nested
                          />
                        ))}
                      </div>
                    </div>
                  );
                }

                return (
                  <MenuToggleRow
                    key={item.key}
                    item={item}
                    roleName={roleName}
                    menuKeys={menuKeys}
                    featureKeys={featureKeys}
                    onToggle={onToggle}
                    disabled={disabled}
                    lockedAll={lockedAll}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
