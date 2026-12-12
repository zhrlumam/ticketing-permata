import { Suspense } from "react";
import { CalendarDays, LogOut, Mail, Phone } from "lucide-react";
import { ChangePasswordCard } from "@/components/profile/change-password-card";
import { EditProfileCard } from "@/components/profile/edit-profile-card";
import { ProfileAvatarEditor } from "@/components/profile/profile-avatar-editor";
import { getAvatarUrl } from "@/lib/user-service";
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

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

async function ProfileContent() {
  const sessionUser = await requireAuth();

  const profile = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatarPath: true,
      avatarMimeType: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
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
        description="Informasi identitas akun internal, ringkasan hak akses role, serta pembaruan profil dan password akun Anda sendiri."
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
        <CardContent>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <ProfileAvatarEditor
              name={profile.name}
              avatarUrl={getAvatarUrl(profile)}
            />
            <div className="hidden h-16 w-px bg-border sm:block" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h3 className="text-xl font-bold leading-tight text-foreground">
                  {profile.name}
                </h3>
                <RoleBadge roleName={profile.role.name} />
                <StatusBadge isActive={profile.isActive} />
              </div>
              <p className="flex flex-wrap items-center gap-1.5 break-all text-sm text-muted-foreground">
                <Mail className="size-4 shrink-0 text-primary" />
                {profile.email}
              </p>
              {profile.phone ? (
                <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                  <Phone className="size-4 shrink-0 text-primary" />
                  {profile.phone}
                </p>
              ) : null}
              {profile.role.description ? (
                <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                  {profile.role.description}
                </p>
              ) : null}
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="size-3.5 shrink-0 text-primary" />
                Bergabung sejak {DATE_FORMATTER.format(new Date(profile.createdAt))}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <EditProfileCard
            initialProfile={{
              name: profile.name,
              email: profile.email,
              phone: profile.phone || "",
            }}
          />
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
