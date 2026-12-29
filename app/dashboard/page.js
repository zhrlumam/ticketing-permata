import { Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Inbox,
  Layers,
  ListChecks,
  Package,
  Ticket,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import {
  TicketPeriodChart,
  TicketTypeDistributionCard,
} from "@/components/dashboard/dashboard-charts";
import { HelpdeskDashboard } from "@/components/dashboard/helpdesk/helpdesk-dashboard";
import { FinanceDirectorDashboard } from "@/components/dashboard/finance-director/finance-director-dashboard";
import { NocDashboard } from "@/components/dashboard/noc/noc-dashboard";
import { OperationalDirectorDashboard } from "@/components/dashboard/operational-director/operational-director-dashboard";
import { TechnicianDashboard } from "@/components/dashboard/technician/technician-dashboard";
import { HeadTechnicianDashboard } from "@/components/dashboard/head-technician/head-technician-dashboard";
import { OnlineUsersWidget } from "@/components/dashboard/online-users-widget";
import { PageHeader } from "@/components/shared/page-header";
import { UserAvatar } from "@/components/shared/user-avatar";
import { EmptyState } from "@/components/shared/states";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getDashboardSummary } from "@/lib/dashboard-data";
import { listOnlineUsersSnapshot } from "@/lib/online-presence-service";
import { getHeadTechnicianDashboardData } from "@/lib/head-technician-dashboard-data";
import { getPermittedModulesOverview } from "@/lib/dashboard-navigation";
import { getHelpdeskDashboardData } from "@/lib/helpdesk-dashboard-data";
import { getFinanceDirectorDashboardData } from "@/lib/finance-director-dashboard-data";
import { getNocDashboardData } from "@/lib/noc-dashboard-data";
import { getOperationalDirectorDashboardData } from "@/lib/operational-director-dashboard-data";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { getTechnicianDashboardData } from "@/lib/technician-dashboard-data";
import { runOverdueNotificationCheck } from "@/lib/ticket-overdue-notifier";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Dashboard",
};

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function KpiCell({ title, value, subtitle, icon: Icon, toneClass, action }) {
  return (
    <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <p className="font-stat mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {value}
        </p>
        <div className="mt-1 flex items-center gap-2">
          {subtitle ? (
            <p className="truncate text-[11px] text-muted-foreground">
              {subtitle}
            </p>
          ) : null}
          {action}
        </div>
      </div>

      {Icon ? (
        <div
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-xl",
            toneClass
          )}
        >
          <Icon className="size-4" />
        </div>
      ) : null}
    </div>
  );
}

async function DashboardContent({ searchParams }) {
  const user = await requirePermission(PERMISSIONS.DASHBOARD_VIEW);
  await runOverdueNotificationCheck();

  if (user.roleName === ROLES.TEKNISI) {
    const data = await getTechnicianDashboardData(user);
    return <TechnicianDashboard user={user} data={data} />;
  }

  if (user.roleName === ROLES.HELPDESK) {
    const data = await getHelpdeskDashboardData();
    return <HelpdeskDashboard user={user} data={data} />;
  }

  if (user.roleName === ROLES.NOC) {
    const data = await getNocDashboardData(user);
    return <NocDashboard user={user} data={data} />;
  }

  if (user.roleName === ROLES.DIREKTUR_KEUANGAN) {
    const data = await getFinanceDirectorDashboardData();
    return <FinanceDirectorDashboard user={user} data={data} />;
  }

  if (user.roleName === ROLES.DIREKTUR_OPERASIONAL) {
    const data = await getOperationalDirectorDashboardData();
    return <OperationalDirectorDashboard user={user} data={data} />;
  }

  if (user.roleName === ROLES.KEPALA_TEKNISI) {
    const data = await getHeadTechnicianDashboardData(
      user,
      (await searchParams) || {}
    );
    return <HeadTechnicianDashboard user={user} data={data} />;
  }

  const isSuperAdmin = user.roleName === ROLES.SUPER_ADMIN;
  const [summary, permittedModules, onlineUsersSnapshot] = await Promise.all([
    getDashboardSummary(user),
    Promise.resolve(getPermittedModulesOverview(user)),
    isSuperAdmin ? listOnlineUsersSnapshot() : Promise.resolve(null),
  ]);

  const {
    ticketStats,
    ticketByType,
    ticketTrend,
    recentTickets,
    recentActivities,
    activeTechniciansCount,
    technicianWorkload,
    customersCount,
    inventoryStats,
    usersStats,
  } = summary;

  const resourceItems = [
    activeTechniciansCount !== null
      ? {
          key: "tech",
          title: "Teknisi Aktif",
          value: activeTechniciansCount,
          subtitle: "Role TEKNISI",
          icon: Wrench,
          toneClass: "bg-brand-soft text-primary",
        }
      : null,
    customersCount !== null
      ? {
          key: "cust",
          title: "Pelanggan",
          value: customersCount,
          subtitle: "Terdaftar",
          icon: UserCheck,
          toneClass: "bg-purple-soft text-purple",
        }
      : null,
    inventoryStats !== null
      ? {
          key: "inv",
          title: "Material Aktif",
          value: inventoryStats.itemsCount,
          subtitle: `${inventoryStats.locationsCount} gudang stock`,
          icon: Package,
          toneClass: "bg-purple-soft text-purple",
        }
      : null,
    usersStats !== null
      ? {
          key: "users",
          title: "Pengguna",
          value: usersStats.total,
          subtitle: `${usersStats.active} aktif`,
          icon: Users,
          toneClass: "bg-success-soft text-success",
          action: (
            <Link
              href="/dashboard/users"
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary hover:underline"
            >
              Kelola
              <ArrowUpRight className="size-3" />
            </Link>
          ),
        }
      : null,
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Halo, ${user.name}`}
        description="Ringkasan operasional real-time sesuai hak akses akun."
        badge={<RoleBadge roleName={user.roleName} />}
      />

      {/* Statistik Tiket terpadu dalam satu strip */}
      {ticketStats ? (
        <section aria-label="Statistik tiket" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Tiket ·{" "}
              {ticketStats.scope === "SEMUA_TIKET"
                ? "Semua"
                : "Ditugaskan"}
            </h3>
            {ticketStats.total === 0 ? (
              <Badge variant="muted">Belum ada tiket</Badge>
            ) : null}
          </div>

          <div className="surface-card grid grid-cols-2 divide-x divide-y divide-border overflow-hidden lg:grid-cols-5 lg:divide-y-0">
            <KpiCell
              title="Total Tiket"
              value={ticketStats.total}
              subtitle="Semua status"
              icon={Ticket}
              toneClass="bg-brand-soft text-primary"
            />
            <KpiCell
              title="Baru"
              value={ticketStats.baru}
              subtitle="Menunggu teknisi"
              icon={Inbox}
              toneClass="bg-info-soft text-info"
            />
            <KpiCell
              title="Proses"
              value={ticketStats.proses}
              subtitle="Dikerjakan"
              icon={Clock}
              toneClass="bg-warning-soft text-warning"
            />
            <KpiCell
              title="Menunggu Verifikasi"
              value={ticketStats.menungguVerifikasi ?? 0}
              subtitle="Diajukan ke Helpdesk"
              icon={ListChecks}
              toneClass="bg-purple-soft text-purple"
            />
            <KpiCell
              title="Selesai"
              value={ticketStats.done}
              subtitle="Status DONE"
              icon={CheckCircle2}
              toneClass="bg-success-soft text-success"
            />
          </div>
        </section>
      ) : null}

      {/* Ringkasan Sumber Daya Operasional */}
      {resourceItems.length > 0 ? (
        <section aria-label="Ringkasan sumber daya">
          <div
            className={cn(
              "surface-card grid grid-cols-2 divide-x divide-y divide-border overflow-hidden lg:divide-y-0",
              resourceItems.length === 1 && "grid-cols-1 divide-x-0",
              resourceItems.length === 2 && "lg:grid-cols-2",
              resourceItems.length === 3 && "lg:grid-cols-3",
              resourceItems.length >= 4 && "lg:grid-cols-4"
            )}
          >
            {resourceItems.map((item) => (
              <KpiCell
                key={item.key}
                title={item.title}
                value={item.value}
                subtitle={item.subtitle}
                icon={item.icon}
                toneClass={item.toneClass}
                action={item.action}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Grafik Periode & Distribusi Jenis Tiket */}
      {ticketStats ? (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <TicketPeriodChart
            ticketTrend={ticketTrend}
            totalTickets={ticketStats.total}
          />
          <TicketTypeDistributionCard
            ticketByType={ticketByType}
            totalTickets={ticketStats.total}
          />
        </section>
      ) : null}

      {/* Tiket Terbaru & Ringkasan Teknisi */}
      {recentTickets !== null || technicianWorkload !== null ? (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {recentTickets !== null ? (
            <Card
              className={
                technicianWorkload !== null ? "lg:col-span-7" : "lg:col-span-12"
              }
            >
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Tiket Terbaru</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    5 tiket terakhir
                  </p>
                </div>
                <Badge variant="outline">{recentTickets.length}</Badge>
              </CardHeader>

              <CardContent className="p-0 sm:p-0">
                {recentTickets.length === 0 ? (
                  <EmptyState
                    icon={Ticket}
                    title="Belum ada tiket"
                    description="Tiket baru akan tampil di sini."
                    className="py-8"
                  />
                ) : (
                  <ul className="divide-y divide-border">
                    {recentTickets.map((ticket) => (
                      <li
                        key={ticket.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-stat text-xs font-semibold text-primary">
                              {ticket.ticketNumber}
                            </span>
                            <Badge variant="secondary">{ticket.typeLabel}</Badge>
                          </div>
                          <p className="mt-1 truncate text-sm font-medium text-foreground">
                            {ticket.customerName}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {ticket.technicians.length > 0
                              ? ticket.technicians.join(", ")
                              : "Belum ada teknisi"}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          <StatusBadge status={ticket.status} />
                          <span className="text-[11px] text-muted-foreground">
                            {DATE_FORMATTER.format(new Date(ticket.ticketDate))}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}

          {technicianWorkload !== null ? (
            <Card
              className={
                recentTickets !== null ? "lg:col-span-5" : "lg:col-span-12"
              }
            >
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Beban Teknisi</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Penugasan aktif
                  </p>
                </div>
                <div className="flex size-8 items-center justify-center rounded-xl bg-brand-soft text-primary">
                  <Wrench className="size-4" />
                </div>
              </CardHeader>

              <CardContent className="p-0 sm:p-0">
                {technicianWorkload.length === 0 ? (
                  <EmptyState
                    icon={Wrench}
                    title="Belum ada teknisi aktif"
                    description="Tambahkan pengguna role TEKNISI untuk memantau penugasan."
                    className="py-8"
                  />
                ) : (
                  <ul className="divide-y divide-border">
                    {technicianWorkload.map((tech) => (
                      <li
                        key={tech.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <UserAvatar
                            name={tech.name}
                            avatarUrl={tech.avatarUrl}
                            className="size-8 rounded-xl"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {tech.name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {tech.email}
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant={
                            tech.activeAssignments > 0 ? "warning" : "muted"
                          }
                          className="shrink-0"
                        >
                          {tech.activeAssignments} tugas
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </section>
      ) : null}

      {/* Aktivitas Terbaru & Akses Modul Role */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Aktivitas Terbaru</CardTitle>
              <p className="text-xs text-muted-foreground">
                Riwayat status pekerjaan
              </p>
            </div>
            <div className="flex size-8 items-center justify-center rounded-xl bg-brand-soft text-primary">
              <Activity className="size-4" />
            </div>
          </CardHeader>

          <CardContent className="p-0 sm:p-0">
            {recentActivities === null ? (
              <EmptyState
                icon={Activity}
                title="Akses riwayat dibatasi"
                description="Role Anda tidak memiliki izin melihat riwayat tiket."
                className="py-8"
              />
            ) : recentActivities.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="Belum ada aktivitas"
                description="Aktivitas tiket akan tampil setelah tiket diproses."
                className="py-8"
              />
            ) : (
              <ul className="divide-y divide-border">
                {recentActivities.map((act) => (
                  <li key={act.id} className="px-4 py-3 text-sm sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {act.ticketNumber} · {act.customerName}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {DATE_TIME_FORMATTER.format(new Date(act.createdAt))}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {act.actorName}
                      </span>{" "}
                      · {act.action}
                      {act.description ? `: ${act.description}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Akses Modul</CardTitle>
              <p className="text-xs text-muted-foreground">{user.roleName}</p>
            </div>
            <div className="flex size-8 items-center justify-center rounded-xl bg-purple-soft text-purple">
              <Layers className="size-4" />
            </div>
          </CardHeader>

          <CardContent className="p-0 sm:p-0">
            {permittedModules.length === 0 ? (
              <EmptyState
                icon={Layers}
                title="Belum ada modul aktif"
                description="Hubungi Super Admin untuk pengaturan izin."
                className="py-8"
              />
            ) : (
              <ul className="divide-y divide-border">
                {permittedModules.map((mod) => (
                  <li
                    key={`${mod.group}-${mod.name}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {mod.name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {mod.group}
                      </p>
                    </div>

                    {mod.isReady && mod.href ? (
                      <Link
                        href={mod.href}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition hover:bg-brand-hover"
                      >
                        Buka
                        <ArrowUpRight className="size-3.5" />
                      </Link>
                    ) : (
                      <Badge variant="muted" className="shrink-0 text-[10px]">
                        Segera
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {isSuperAdmin && onlineUsersSnapshot ? (
        <OnlineUsersWidget initialData={onlineUsersSnapshot} />
      ) : null}
    </div>
  );
}

export default function DashboardPage({ searchParams }) {
  return (
    <Suspense
      fallback={
        <div className="surface-card p-8 text-center text-sm text-muted-foreground">
          Memuat ringkasan dashboard...
        </div>
      }
    >
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
