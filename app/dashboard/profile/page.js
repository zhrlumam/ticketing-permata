import { Suspense } from "react";
import { CalendarDays, LogOut, Mail, Phone } from "lucide-react";
import { ChangePasswordCard } from "@/components/profile/change-password-card";
import { EditProfileCard } from "@/components/profile/edit-profile-card";
import { ProfileAvatarEditor } from "@/components/profile/profile-avatar-editor";
import { PushNotificationCard } from "@/components/profile/push-notification-card";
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
import { LogoutForm } from "@/components/auth/logout-form";
import { requireAuth } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSION_GROUPS, ROLES } from "@/lib/rbac-constants";
import { cn } from "@/lib/utils";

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

  const isSuperAdmin = sessionUser.roleName === ROLES.SUPER_ADMIN;
  const activePermissionSet = new Set(sessionUser.permissions);
  const activePermissionGroups = isSuperAdmin
    ? PERMISSION_GROUPS.map((group) => ({
        ...group,
        items: group.keys.filter((key) => activePermissionSet.has(key)),
      })).filter((group) => group.items.length > 0)
    : [];
  const activePermissionCount = activePermissionGroups.reduce(
    (total, group) => total + group.items.length,
    0
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Akun & Keamanan Pribadi"
        title="Profil Saya"
        description="Informasi identitas akun internal, ringkasan hak akses role, serta pembaruan profil dan password akun Anda sendiri."
        actions={
          <LogoutForm className="w-full sm:w-auto">
            <Button
              type="submit"
              variant="outline"
              size="default"
              className="w-full sm:w-auto"
            >
              <LogOut className="size-4" />
              Keluar dari Sistem
            </Button>
          </LogoutForm>
        }
      />

      <Card>
        <CardContent>
          <div className="flex flex-col items-start gap-4 lg:flex-row lg:items-center lg:gap-6">
            <ProfileAvatarEditor
              name={profile.name}
              avatarUrl={getAvatarUrl(profile)}
              email={profile.email}
              phone={profile.phone || ""}
              roleName={profile.role.name}
              isActive={profile.isActive}
              joinedAt={DATE_FORMATTER.format(new Date(profile.createdAt))}
            />
            <div
              className="hidden h-16 w-px shrink-0 bg-border lg:block"
              aria-hidden="true"
            />
            <div className="min-w-0 w-full flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h3 className="min-w-0 break-words text-lg font-bold leading-tight text-foreground sm:text-xl">
                  {profile.name}
                </h3>
                <RoleBadge roleName={profile.role.name} />
                <StatusBadge isActive={profile.isActive} />
              </div>
              <p className="flex min-w-0 items-start gap-1.5 text-sm text-muted-foreground">
                <Mail className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0 break-all">{profile.email}</span>
              </p>
              {profile.phone ? (
                <p className="flex min-w-0 items-start gap-1.5 text-sm text-muted-foreground">
                  <Phone className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span className="min-w-0 break-all">{profile.phone}</span>
                </p>
              ) : null}
              {profile.role.description ? (
                <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                  {profile.role.description}
                </p>
              ) : null}
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span>
                  Bergabung sejak{" "}
                  {DATE_FORMATTER.format(new Date(profile.createdAt))}
                </span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className={cn("grid gap-6", isSuperAdmin && "lg:grid-cols-12")}>
        <div
          className={cn("space-y-6", isSuperAdmin && "lg:col-span-5")}
        >
          <EditProfileCard
            initialProfile={{
              name: profile.name,
              email: profile.email,
              phone: profile.phone || "",
            }}
          />
          <PushNotificationCard />
          <ChangePasswordCard />
        </div>

        {isSuperAdmin ? (
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>
                Daftar Permission Aktif ({activePermissionCount})
              </CardTitle>
              <CardDescription>
                Seluruh permission di bawah ini divalidasi oleh server di setiap
                halaman dan API endpoint.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {activePermissionGroups.map((group) => {
                return (
                  <div key={group.id}>
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.label}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {group.items.map((perm) => (
                        <span
                          key={perm}
                          className="max-w-full break-all rounded-lg border border-border bg-background px-2.5 py-1 font-mono text-[11px] font-medium text-foreground"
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
        ) : null}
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
