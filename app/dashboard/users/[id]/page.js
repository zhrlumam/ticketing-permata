import { Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Calendar,
  Mail,
  Phone,
  Shield,
  Ticket,
  UserCheck,
  UserX,
  Wrench,
} from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/states";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UserDetailActions } from "@/components/users/user-detail-actions";
import { UserAvatarPreview } from "@/components/users/user-avatar-preview";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS, PERMISSION_GROUPS } from "@/lib/rbac-constants";
import { listRolesAndPermissions } from "@/lib/role-service";
import { getUserDetailById } from "@/lib/user-service";
import { cn } from "@/lib/utils";
import { uuidParamSchema } from "@/lib/validations/user";

export const metadata = {
  title: "Detail Pengguna",
};

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDateTime(iso) {
  if (!iso) return "-";
  return DATE_TIME_FORMATTER.format(new Date(iso));
}

function NotFoundCard({ message }) {
  return (
    <Card className="mx-auto max-w-2xl p-8 text-center">
      <EmptyState
        icon={UserX}
        title="Pengguna Tidak Ditemukan"
        description={message}
        action={
          <Link
            href="/dashboard/users"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "gap-1.5"
            )}
          >
            <ArrowLeft className="size-4" />
            Kembali ke Daftar Pengguna
          </Link>
        }
      />
    </Card>
  );
}

async function UserDetailContent({ params }) {
  const actor = await requirePermission(PERMISSIONS.USERS_VIEW);
  const { id } = await params;

  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return <NotFoundCard message="Format ID pengguna tidak valid." />;
  }

  const [detail, roleData] = await Promise.all([
    getUserDetailById(parsedId.data),
    listRolesAndPermissions(),
  ]);

  if (!detail) {
    return (
      <NotFoundCard message="Data pengguna yang Anda cari tidak ditemukan atau sudah dihapus." />
    );
  }

  const canManageUsers = hasPermission(actor, PERMISSIONS.USERS_MANAGE);
  const roles = roleData.roles.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
  }));

  const activePermissionMap = new Map(
    detail.permissions.map((perm) => [perm.key, perm])
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/users"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Kembali ke Daftar Pengguna
        </Link>
      </div>

      {/* Header Profil Pengguna */}
      <Card>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
            <div className="flex min-w-0 items-center gap-4">
              <UserAvatarPreview
                name={detail.name}
                avatarUrl={detail.avatarUrl}
                email={detail.email}
                phone={detail.phone}
                roleName={detail.role?.name}
                additionalRoleNames={(detail.additionalRoles || []).map(
                  (role) => role.name
                )}
                isActive={detail.isActive}
                joinedAt={formatDateTime(detail.createdAt)}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words text-lg font-bold text-foreground sm:text-xl">
                    {detail.name}
                  </h2>
                  <StatusBadge isActive={detail.isActive} />
                  <RoleBadge roleName={detail.role.name} />
                  {(detail.additionalRoles || []).map((role) => (
                    <RoleBadge key={role.id || role.name} roleName={role.name} />
                  ))}
                </div>
                <p className="mt-0.5 break-all text-xs text-muted-foreground sm:text-sm">
                  {detail.email}
                </p>
              </div>
            </div>

            <UserDetailActions
              user={detail}
              roles={roles}
              canManageUsers={canManageUsers}
              actorId={actor.id}
              actorRoleName={actor.roleName}
            />
          </div>

          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Mail className="size-3.5 text-primary" />
                Email
              </dt>
              <dd className="mt-1.5 break-all text-xs font-semibold text-foreground sm:text-sm">
                {detail.email}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Phone className="size-3.5 text-primary" />
                Nomor Telepon
              </dt>
              <dd className="mt-1.5 text-xs font-semibold text-foreground sm:text-sm">
                {detail.phone || "Belum diisi"}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Shield className="size-3.5 text-primary" />
                Role Akses
              </dt>
              <dd className="mt-1.5 text-xs font-semibold text-foreground sm:text-sm">
                {detail.role.name}
              </dd>
              {detail.role.description ? (
                <dd className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  {detail.role.description}
                </dd>
              ) : null}
              {(detail.additionalRoles || []).length > 0 ? (
                <dd className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Tambahan:
                  </span>
                  {detail.additionalRoles.map((role) => (
                    <RoleBadge key={role.id || role.name} roleName={role.name} />
                  ))}
                </dd>
              ) : null}
            </div>

            <div className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Calendar className="size-3.5 text-primary" />
                Terdaftar Sejak
              </dt>
              <dd className="mt-1.5 text-xs font-semibold text-foreground sm:text-sm">
                {formatDateTime(detail.createdAt)}
              </dd>
              <dd className="mt-0.5 text-[11px] text-muted-foreground">
                Diperbarui: {formatDateTime(detail.updatedAt)}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Statistik Ringkas */}
      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Tiket Dibuat"
          value={detail.stats.createdTickets}
          subtitle="Total tiket yang diterbitkan pengguna"
          icon={Ticket}
          tone="primary"
        />
        <StatCard
          title="Penugasan Teknisi"
          value={detail.stats.assignments}
          subtitle="Riwayat penugasan pekerjaan lapangan"
          icon={Wrench}
          tone="sky"
        />
        <StatCard
          title="Aktivitas Audit Dicatat"
          value={detail.stats.auditLogs}
          subtitle="Tindakan sistem oleh pengguna ini"
          icon={UserCheck}
          tone="success"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Daftar Permission Role */}
        <Card className="lg:col-span-6">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Permission Role ({detail.permissions.length})</CardTitle>
              <CardDescription>
                Hak akses efektif berdasarkan role saat ini.
              </CardDescription>
            </div>
            <RoleBadge roleName={detail.role.name} />
          </CardHeader>

          <CardContent className="space-y-4">
            {PERMISSION_GROUPS.map((group) => {
              const items = group.keys
                .map((key) => activePermissionMap.get(key))
                .filter(Boolean);
              if (items.length === 0) return null;

              return (
                <div key={group.id}>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((perm) => (
                      <span
                        key={perm.id}
                        title={perm.description || perm.key}
                        className="rounded-lg border border-border bg-background px-2.5 py-1 font-mono text-[11px] font-medium text-foreground"
                      >
                        {perm.key}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Riwayat Audit Log Terkait Akun */}
        <Card className="lg:col-span-6">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Riwayat Aktivitas Akun</CardTitle>
              <CardDescription>
                Catatan perubahan data, status, atau password pada akun ini.
              </CardDescription>
            </div>
            <div className="flex size-9 items-center justify-center rounded-xl bg-brand-soft text-primary">
              <Activity className="size-4" />
            </div>
          </CardHeader>

          <CardContent className="p-0 sm:p-0">
            {detail.recentAuditLogs.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="Belum ada riwayat perubahan akun"
                description="Audit log akan tercatat setiap kali data, status, atau password akun ini diperbarui."
              />
            ) : (
              <ul className="divide-y divide-border">
                {detail.recentAuditLogs.map((log) => (
                  <li key={log.id} className="px-5 py-3.5 text-xs sm:px-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md bg-brand-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                        {log.action}
                      </span>
                      <span className="text-muted-foreground">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-muted-foreground">
                      Oleh:{" "}
                      <span className="font-semibold text-foreground">
                        {log.actor?.name || "Sistem"}
                      </span>
                      {log.actor?.email ? ` (${log.actor.email})` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function UserDetailPage({ params }) {
  return (
    <Suspense
      fallback={
        <div className="surface-card p-8 text-center text-sm text-muted-foreground">
          Memuat detail pengguna...
        </div>
      }
    >
      <UserDetailContent params={params} />
    </Suspense>
  );
}
