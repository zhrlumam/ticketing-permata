"use client";

import { useMemo } from "react";
import { Check, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { buildMenuAccessMatrix } from "@/lib/menu-access";
import { cn } from "@/lib/utils";

const ROLE_SHORT_LABELS = {
  "SUPER ADMIN": "SUPER ADMIN",
  "DIREKTUR KEUANGAN": "DIR. KEUANGAN",
  "DIREKTUR OPERASIONAL": "DIR. OPERASIONAL",
  HELPDESK: "HELPDESK",
  NOC: "NOC",
  TEKNISI: "TEKNISI",
  SERPO: "SERPO",
  "KEPALA TEKNISI": "KEPALA TEKNISI",
};

/**
 * Matriks akses menu sidebar x role, dihitung dari permission fitur dan
 * pengaturan menu aktual tiap role (termasuk draft yang belum disimpan).
 */
export function RoleMenuMatrix({ roles, selectedRoleId }) {
  const matrix = useMemo(() => buildMenuAccessMatrix(roles), [roles]);

  const accessibleByRole = useMemo(
    () => new Map(matrix.roles.map((role) => [role.id, new Set(role.accessibleHrefs)])),
    [matrix]
  );

  const menuCount = matrix.groups.reduce(
    (total, group) => total + group.items.length,
    0
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Matriks Akses Menu per Role</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Menu sidebar yang tampil untuk tiap role berdasarkan permission
            fitur dan pengaturan menu role ({menuCount} menu). Kolom role
            terpilih disorot dan mengikuti draft yang belum disimpan.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="flex size-4 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Check className="size-3" />
            </span>
            Bisa diakses
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="flex size-4 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Minus className="size-3" />
            </span>
            Tidak tampil
          </span>
        </div>
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="sticky top-0 z-20 bg-card shadow-[inset_0_-1px_0_var(--border)]">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-30 min-w-[210px] bg-card px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:px-5"
                >
                  Menu
                </th>
                {matrix.roles.map((role) => (
                  <th
                    key={role.id}
                    scope="col"
                    className={cn(
                      "px-2 py-3 text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground",
                      role.id === selectedRoleId && "bg-brand-soft/50 text-primary"
                    )}
                  >
                    <div className="flex flex-col items-center gap-1">
                      <span className="max-w-[88px] whitespace-normal leading-tight">
                        {ROLE_SHORT_LABELS[role.name] || role.name}
                      </span>
                      <Badge variant="outline" className="font-stat text-[10px]">
                        {role.accessibleHrefs.length}
                      </Badge>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {matrix.groups.map((group) => (
                <GroupRows
                  key={group.id}
                  group={group}
                  roles={matrix.roles}
                  accessibleByRole={accessibleByRole}
                  selectedRoleId={selectedRoleId}
                />
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function GroupRows({
  group,
  roles,
  accessibleByRole,
  selectedRoleId,
}) {
  return (
    <>
      <tr>
        <th
          scope="colgroup"
          colSpan={roles.length + 1}
          className="border-y border-border bg-muted/60 px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:px-5"
        >
          {group.label}
        </th>
      </tr>
      {group.items.map((item) => (
        <tr
          key={`${group.id}-${item.href}`}
          className="border-b border-border/70 last:border-b-0 hover:bg-brand-soft/15"
        >
          <th
            scope="row"
            className="sticky left-0 bg-card px-4 py-2.5 text-xs font-medium text-foreground sm:px-5"
          >
            <span className="block">{item.title}</span>
            <span className="block font-mono text-[10px] font-normal text-muted-foreground">
              {item.href}
            </span>
          </th>
          {roles.map((role) => {
            const allowed = accessibleByRole
              .get(role.id)
              ?.has(item.href);
            return (
              <td
                key={`${item.href}-${role.id}`}
                className={cn(
                  "px-2 py-2.5 text-center",
                  role.id === selectedRoleId && "bg-brand-soft/25"
                )}
              >
                <span
                  aria-label={allowed ? "Bisa diakses" : "Tidak tampil"}
                  className={cn(
                    "inline-flex size-5 items-center justify-center rounded-md",
                    allowed
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground/60"
                  )}
                >
                  {allowed ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Minus className="size-3.5" />
                  )}
                </span>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
