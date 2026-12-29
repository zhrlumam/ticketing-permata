import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Inbox,
  ListChecks,
  Ticket,
  UserCheck,
} from "lucide-react";
import { HelpdeskActivityFeed } from "@/components/dashboard/helpdesk/helpdesk-activity-feed";
import { TechnicianWorkloadPanel } from "@/components/dashboard/operational-director/technician-workload-panel";
import { HeadTechnicianWorkloadTrend } from "@/components/dashboard/head-technician/head-technician-workload-trend";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge, RoleBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatAgeHours(hours) {
  if (hours < 1) return "Baru saja";
  if (hours >= 48) return `${Math.floor(hours / 24)} hari`;
  return `${hours} jam`;
}

function AttentionTicketList({ items, emptyText }) {
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-1.5 px-4 py-3 text-xs text-muted-foreground sm:px-5">
        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
        {emptyText}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border">
      {items.map((ticket) => (
        <li key={ticket.id}>
          <Link
            href={`/dashboard/tickets/${ticket.id}`}
            className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                <span className="font-stat font-semibold text-primary">
                  {ticket.ticketNumber}
                </span>{" "}
                · {ticket.customerName}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {ticket.technicians.length > 0
                  ? ticket.technicians.join(", ")
                  : "Belum ada teknisi"}
              </p>
            </div>
            <Badge variant="warning" className="shrink-0">
              {formatAgeHours(ticket.ageHours)}
            </Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function AttentionPanel({ attention }) {
  if (!attention) return null;
  const counts = attention.counts || {};
  const columns = [
    {
      key: "unassigned",
      title: "Baru, belum ada teknisi",
      subtitle: "Belum ditugaskan ke teknisi",
      count: counts.unassignedNew ?? attention.unassignedNew.length,
      href: "/dashboard/tickets?status=BARU",
      icon: Inbox,
      content: (
        <AttentionTicketList
          items={attention.unassignedNew}
          emptyText="Tidak ada tiket baru yang menunggu teknisi."
        />
      ),
    },
    {
      key: "assigned-not-taken",
      title: "Ditugaskan, belum diambil",
      subtitle: "≥ 24 jam sejak ditugaskan",
      count: counts.assignedNotTaken ?? attention.assignedNotTaken?.length ?? 0,
      href: "/dashboard/tickets?status=BARU",
      icon: UserCheck,
      content: (
        <AttentionTicketList
          items={attention.assignedNotTaken || []}
          emptyText="Tidak ada tiket yang terbengkalai setelah ditugaskan."
        />
      ),
    },
    {
      key: "stale",
      title: "Proses macet",
      subtitle: "Tanggal tiket ≥ 72 jam lalu",
      count: counts.staleInProgress ?? attention.staleInProgress.length,
      href: "/dashboard/tickets?status=PROSES",
      icon: Clock,
      content: (
        <AttentionTicketList
          items={attention.staleInProgress}
          emptyText="Tidak ada tiket PROSES yang macet."
        />
      ),
    },
    {
      key: "overload",
      title: "Beban teknisi tertinggi",
      subtitle: "≥ 5 penugasan aktif",
      count:
        counts.overloadedTechnicians ?? attention.overloadedTechnicians.length,
      href: "/dashboard/technician-performance",
      icon: Ticket,
      content:
        attention.overloadedTechnicians.length === 0 ? (
          <p className="flex items-center gap-1.5 px-4 py-3 text-xs text-muted-foreground sm:px-5">
            <CheckCircle2 className="size-3.5 shrink-0 text-success" />
            Beban semua teknisi masih dalam batas wajar.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {attention.overloadedTechnicians.map((tech) => (
              <li key={tech.id}>
                <Link
                  href={`/dashboard/technician-performance/${tech.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {tech.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {tech.inProgressCount} sedang dikerjakan
                    </p>
                  </div>
                  <Badge variant="warning" className="shrink-0">
                    {tech.activeAssignments} tugas aktif
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        ),
    },
  ];

  return (
    <section aria-label="Perlu perhatian">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-warning" />
              Perlu Perhatian
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Tiket baru tanpa teknisi, yang belum diambil, proses macet, dan
              beban teknisi
            </p>
          </div>
          <Badge variant={attention.total > 0 ? "warning" : "success"}>
            {attention.total > 0 ? `${attention.total} item` : "Semua aman"}
          </Badge>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <div className="grid divide-y divide-border md:grid-cols-2 md:divide-x xl:grid-cols-4 xl:divide-y-0">
            {columns.map((col) => (
              <div key={col.key} className="flex min-w-0 flex-col">
                <div className="flex items-center justify-between gap-2 px-4 pt-3 sm:px-5">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <col.icon className="size-3.5 shrink-0 text-muted-foreground" />
                    {col.title}
                  </h4>
                  <Badge variant={col.count > 0 ? "warning" : "muted"}>
                    {col.count}
                  </Badge>
                </div>
                <p className="px-4 pt-1 text-[11px] text-muted-foreground sm:px-5">
                  {col.subtitle}
                </p>
                <div className="flex-1">{col.content}</div>
                {col.count > 0 ? (
                  <Link
                    href={col.href}
                    className="inline-flex items-center gap-0.5 px-4 py-3 text-[11px] font-semibold text-primary hover:underline sm:px-5"
                  >
                    Lihat semua ({col.count})
                    <ArrowUpRight className="size-3" />
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

const FILTER_SELECT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground";

function MonitoringPanel({ tickets, filters, technicianOptions, areaOptions }) {
  return (
    <section aria-label="Monitoring tiket teknisi">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Monitoring Tiket Teknisi</CardTitle>
            <p className="text-xs text-muted-foreground">
              Seluruh tiket sesuai kewenangan pantau — buka detail untuk
              melihat riwayat penugasan dan catatan serah terima
            </p>
          </div>
          <Badge variant="outline">{tickets.length}</Badge>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <form
            method="get"
            action="/dashboard"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
          >
            <label className="space-y-1 text-xs font-medium text-muted-foreground">
              Status
              <select
                name="status"
                defaultValue={filters?.status || "all"}
                className={FILTER_SELECT_CLASS}
              >
                <option value="all">Semua status</option>
                <option value="BARU">Belum dikerjakan (BARU)</option>
                <option value="PROSES">Sedang dikerjakan (PROSES)</option>
                <option value="PENDING">Pending (PENDING)</option>
                <option value="MENUNGGU_VERIFIKASI">
                  Menunggu verifikasi (MENUNGGU_VERIFIKASI)
                </option>
                <option value="DONE">Selesai (DONE)</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium text-muted-foreground">
              Teknisi (PIC)
              <select
                name="technicianId"
                defaultValue={filters?.technicianId || "all"}
                className={FILTER_SELECT_CLASS}
              >
                <option value="all">Semua teknisi</option>
                {(technicianOptions || []).map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium text-muted-foreground">
              Area
              <select
                name="areaId"
                defaultValue={filters?.areaId || "all"}
                className={FILTER_SELECT_CLASS}
              >
                <option value="all">Semua area</option>
                {(areaOptions || []).map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium text-muted-foreground">
              Handover
              <select
                name="handover"
                defaultValue={filters?.handoverOnly ? "1" : ""}
                className={FILTER_SELECT_CLASS}
              >
                <option value="">Semua tiket</option>
                <option value="1">Pernah handover saja</option>
              </select>
            </label>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="min-h-9 flex-1 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition hover:bg-brand-hover sm:flex-none sm:px-4"
              >
                Terapkan
              </button>
              <Link
                href="/dashboard"
                className="inline-flex min-h-9 items-center rounded-lg border border-input px-3 text-sm font-medium text-foreground hover:bg-brand-soft/25"
              >
                Atur ulang
              </Link>
            </div>
          </form>

          {tickets.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="Tidak ada tiket yang cocok"
              description="Coba ubah atau atur ulang filter monitoring."
              className="py-8"
            />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {tickets.map((ticket) => (
                <li key={ticket.id}>
                  <Link
                    href={`/dashboard/tickets/${ticket.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-stat text-xs font-semibold text-primary">
                          {ticket.ticketNumber}
                        </span>
                        <Badge variant="secondary">{ticket.typeLabel}</Badge>
                        {ticket.hasHandover ? (
                          <Badge variant="warning">HANDOVER</Badge>
                        ) : null}
                        {!ticket.hasPic && ticket.status !== "DONE" ? (
                          <Badge variant="outline">Belum ada teknisi</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-foreground">
                        {ticket.customerName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        PIC:{" "}
                        {ticket.hasPic
                          ? ticket.picNames.join(", ")
                          : "Belum ada teknisi"}
                        {ticket.areaName ? ` · Area ${ticket.areaName}` : ""}
                      </p>
                      {ticket.handoverNote ? (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          Handover terakhir: {ticket.handoverNote}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge status={ticket.status} />
                      <span className="text-[11px] text-muted-foreground">
                        {DATE_FORMATTER.format(new Date(ticket.ticketDate))}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

export function HeadTechnicianDashboard({ user, data }) {
  const {
    ticketStats,
    monitoringSummary,
    monitoringTickets = [],
    monitoringFilters,
    technicianOptions = [],
    areaOptions = [],
    recentTickets,
    attention,
    technicianWorkload,
    workloadTrend,
    activities,
  } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Halo, ${user.name}`}
        description="Mode pantau saja: seluruh tiket teknisi, beban, dan performa tim — tanpa mengambil atau mengubah tiket."
        badge={<RoleBadge roleName={user.roleName} />}
      />

      {(ticketStats || monitoringSummary) ? (
        <section
          aria-label="Statistik tiket"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7"
        >
          <StatCard
            title="Total Tiket"
            value={monitoringSummary?.total ?? ticketStats?.total ?? 0}
            subtitle="Seluruh tiket"
            icon={Ticket}
            tone="primary"
          />
          <StatCard
            title="Belum Dikerjakan"
            value={monitoringSummary?.belumDikerjakan ?? ticketStats?.baru ?? 0}
            subtitle="Status BARU"
            icon={Inbox}
            tone="sky"
          />
          <StatCard
            title="Sedang Dikerjakan"
            value={monitoringSummary?.proses ?? ticketStats?.proses ?? 0}
            subtitle="Status PROSES"
            icon={Clock}
            tone="purple"
          />
          <StatCard
            title="Menunggu Verifikasi"
            value={
              monitoringSummary?.menungguVerifikasi ??
              ticketStats?.menungguVerifikasi ??
              0
            }
            subtitle="Diajukan ke Helpdesk"
            icon={ListChecks}
            tone="sky"
          />
          <StatCard
            title="Selesai"
            value={monitoringSummary?.done ?? ticketStats?.done ?? 0}
            subtitle="Status DONE"
            icon={CheckCircle2}
            tone="success"
          />
          <StatCard
            title="Mengalami Handover"
            value={monitoringSummary?.handover ?? 0}
            subtitle="Pernah serah terima"
            icon={ArrowLeftRight}
            tone="warm"
          />
          <StatCard
            title="Terlambat / Belum Ditangani"
            value={monitoringSummary?.lateOrUnhandled ?? 0}
            subtitle="Perlu perhatian"
            icon={AlertTriangle}
            tone="warning"
          />
        </section>
      ) : null}

      <AttentionPanel attention={attention} />

      <MonitoringPanel
        tickets={monitoringTickets}
        filters={monitoringFilters}
        technicianOptions={technicianOptions}
        areaOptions={areaOptions}
      />

      <HeadTechnicianWorkloadTrend trend={workloadTrend || []} />

      <section className="grid min-w-0 gap-5 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Tiket Terbaru</CardTitle>
              <p className="text-xs text-muted-foreground">
                5 tiket terakhir dari semua status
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
                  <li key={ticket.id}>
                    <Link
                      href={`/dashboard/tickets/${ticket.id}`}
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
                      <div
                        className={cn(
                          "flex flex-col items-end gap-1",
                          "shrink-0"
                        )}
                      >
                        <StatusBadge status={ticket.status} />
                        <span className="text-[11px] text-muted-foreground">
                          {DATE_FORMATTER.format(new Date(ticket.ticketDate))}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 lg:col-span-5">
          <TechnicianWorkloadPanel technicians={technicianWorkload} />
        </div>
      </section>

      <HelpdeskActivityFeed activities={activities} />
    </div>
  );
}
