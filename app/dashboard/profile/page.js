import { Suspense } from "react";
import { LogOut, Mail, Phone, Shield, UserCheck } from "lucide-react";
import { ChangePasswordCard } from "@/components/profile/change-password-card";
import { PageHeader } from "@/components/shared/page-header";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { logoutAction } from "@/lib/actions/auth";
import { requireAuth } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSION_GROUPS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Profil Pengguna",
};

async function ProfileContent() {
  const sessionUser = await requireAuth();

  const profile = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      isActive: true,
      createdAt: true,
      role: {
        select: {
          name: true,
          description: true,
        },
      },
    },
  });

  if (!profile) {
    return null;
  }

  const activePermissionSet = new Set(sessionUser.permissions);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Akun & Keamanan Pribadi"
        title="Profil Saya"
        description="Informasi identitas akun internal, ringkasan hak akses role, dan pembaruan password akun Anda."
        actions={
          <form action={logoutAction}>
            <Button type="submit" variant="outline" size="default">
              <LogOut className="size-4" />
              Keluar dari Sistem
            </Button>
          </form>
        }
      />

      <Card>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
            <div className="flex items-center gap-4">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-lg font-bold text-primary">
                {profile.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-foreground">
                    {profile.name}
                  </h3>
                  <StatusBadge isActive={profile.isActive} />
                  <RoleBadge roleName={profile.role.name} />
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                  {profile.email}
                </p>
              </div>
            </div>
          </div>

          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Mail className="size-3.5 text-primary" />
                Email Terdaftar
              </dt>
              <dd className="mt-1.5 font-semibold text-foreground">
                {profile.email}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Phone className="size-3.5 text-primary" />
                Nomor Telepon
              </dt>
              <dd className="mt-1.5 font-semibold text-foreground">
                {profile.phone || "Belum diisi"}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Shield className="size-3.5 text-primary" />
                Role &amp; Tanggung Jawab
              </dt>
              <dd className="mt-1.5 font-semibold text-foreground">
                {profile.role.name}
              </dd>
              {profile.role.description ? (
                <dd className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {profile.role.description}
                </dd>
              ) : null}
            </div>

            <div className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <UserCheck className="size-3.5 text-primary" />
                Status Akun
              </dt>
              <dd className="mt-1.5 font-semibold text-foreground">
                {profile.isActive ? "Aktif" : "Nonaktif"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <ChangePasswordCard />
        </div>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>
              Daftar Permission Aktif ({sessionUser.permissions.length})
            </CardTitle>
            <CardDescription>
              Seluruh permission di bawah ini divalidasi oleh server di setiap
              halaman dan API endpoint.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {PERMISSION_GROUPS.map((group) => {
              const items = group.keys.filter((key) =>
                activePermissionSet.has(key)
              );
              if (items.length === 0) return null;

              return (
                <div key={group.id}>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((perm) => (
                      <span
                        key={perm}
                        className="rounded-lg border border-border bg-background px-2.5 py-1 font-mono text-[11px] font-medium text-foreground"
                      >
                        {perm}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="surface-card p-8 text-center text-sm text-muted-foreground">
          Memuat profil pengguna...
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
