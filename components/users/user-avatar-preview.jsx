"use client";

import { useState } from "react";
import { ZoomIn } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Foto profil pengguna yang dapat diklik untuk membuka tampilan detail foto.
 */
export function UserAvatarPreview({
  name,
  avatarUrl,
  email,
  phone,
  roleName,
  additionalRoleNames = [],
  isActive,
  joinedAt,
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Klik untuk melihat detail foto profil"
        aria-label={`Lihat detail foto profil ${name || ""}`.trim()}
        className="group relative shrink-0 cursor-zoom-in rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <UserAvatar
          name={name}
          avatarUrl={avatarUrl}
          className="size-14 rounded-2xl"
        />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-slate-950/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <ZoomIn className="size-4 text-white" />
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent maxWidth="max-w-md">
          <DialogHeader className="text-center">
            <DialogTitle>Detail Foto Profil</DialogTitle>
            <DialogDescription>
              {avatarUrl
                ? "Foto profil yang sedang digunakan."
                : "Belum ada foto profil. Logo Permata Data dipakai sebagai foto bawaan."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex justify-center">
            <UserAvatar
              name={name}
              avatarUrl={avatarUrl}
              className="size-40 shadow-sm sm:size-48"
            />
          </div>

          <div className="mt-4 space-y-3 rounded-xl border border-border bg-background/60 p-4 text-sm">
            <div className="text-center">
              <p className="break-words text-base font-semibold text-foreground">
                {name}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                {roleName ? <RoleBadge roleName={roleName} /> : null}
                {additionalRoleNames.map((role) => (
                  <RoleBadge key={role} roleName={role} />
                ))}
                {typeof isActive === "boolean" ? (
                  <StatusBadge isActive={isActive} />
                ) : null}
              </div>
            </div>
            <dl className="space-y-2 border-t border-border pt-3 text-xs">
              {email ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">Email</dt>
                  <dd className="min-w-0 break-all text-right font-medium text-foreground">
                    {email}
                  </dd>
                </div>
              ) : null}
              {phone ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">Telepon</dt>
                  <dd className="min-w-0 break-all text-right font-medium text-foreground">
                    {phone}
                  </dd>
                </div>
              ) : null}
              {joinedAt ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">
                    Bergabung sejak
                  </dt>
                  <dd className="text-right font-medium text-foreground">
                    {joinedAt}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
