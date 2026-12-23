import Link from "next/link";
import {
  Activity,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  ListChecks,
  MapPin,
  Pencil,
  Target,
  Ticket,
  Timer,
  Users,
} from "lucide-react";
import {
  NocStatusDistribution,
  NocTeamTrendChart,
  NocTicketTrendChart,
  NocTicketTypeDistribution,
} from "@/components/performance/performance-charts";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatPerformanceChange,
  formatPerformanceDuration,
} from "@/lib/performance-format";
import { PERFORMANCE_PERIODS } from "@/lib/performance-period";
import { cn } from "@/lib/utils";

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function formatDateOnly(value) {
  if (!value) return "-";
  const [year, month, day] = String(value).split("-").map(Number);
  if (!year || !month || !day) return value;
  return DATE_FORMATTER.format(new Date(Date.UTC(year, month - 1, day)));
}

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

function formatAverage(value) {
  const numeric = Number(value || 0);
  if (!Number.isFinite(numeric)) return "0";
  return numeric.toLocaleString("id-ID", { maximumFractionDigits: 1 });
}

function ChangeBadge({ percent }) {
  if (percent === null || percent === undefined) return null;
  const formatted = formatPerformanceChange(percent);
  let variant = "muted";

  if (percent !== 0) {
    variant = percent > 0 ? "success" : "warning";
  }

  return (
    <Badge variant={variant} title="Perubahan dibanding periode sebelumnya">
      {formatted}
    </Badge>
  );
}

function NocPerformanceTable({ rows }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Belum ada kegiatan NOC"
        description="Tabel akan tampil setelah tim NOC mengisi kegiatan di Aktivitas."
        className="py-10"
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[980px]">
        <TableHeader>
          <TableRow>
            <TableHead>NOC</TableHead>
            <TableHead className="text-center">Kegiatan</TableHead>
            <TableHead className="text-center">Berlangsung</TableHead>
            <TableHead className="text-center">Selesai</TableHead>
            <TableHead className="text-center">Rasio</TableHead>
            <TableHead className="text-center">Pekerjaan</TableHead>
            <TableHead className="text-center">Rata-rata</TableHead>
            <TableHead className="text-center">Bercatatan</TableHead>
            <TableHead>Kegiatan Terakhir</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    {row.name}
                    {!row.isActive ? (
                      <Badge variant="muted">Nonaktif</Badge>
                    ) : null}
                  </p>
                  {row.email ? (
                    <p className="truncate text-[11px] text-muted-foreground">
                      {row.email}
                    </p>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="text-center font-stat text-sm font-semibold">
                {row.activities}
              </TableCell>
              <TableCell className="text-center text-xs text-muted-foreground">
                {row.activeActivities}
              </TableCell>
              <TableCell className="text-center font-stat text-sm font-semibold">
                {row.completedActivities}
              </TableCell>
              <TableCell className="text-center text-xs text-muted-foreground">
                {row.activities > 0 ? `${row.completionRate}%` : "-"}
              </TableCell>
              <TableCell className="text-center font-stat text-sm font-semibold">
                {row.works}
              </TableCell>
              <TableCell className="text-center text-xs text-muted-foreground">
                {row.activities > 0
                  ? formatAverage(row.averageWorksPerActivity)
                  : "-"}
              </TableCell>
              <TableCell className="text-center text-xs text-muted-foreground">
                {row.revisedWorks}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                {row.lastActivityDate
                  ? formatDateOnly(row.lastActivityDate)
                  : "-"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function NocTicketPerformanceTable({ rows }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Belum ada personel NOC"
        description="Tabel performa tiket NOC akan tampil setelah akun NOC tersedia."
        className="py-10"
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[760px]">
        <TableHeader>
          <TableRow>
            <TableHead>NOC</TableHead>
            <TableHead className="text-center">Tiket Ditangani</TableHead>
            <TableHead className="text-center">Tiket Selesai</TableHead>
            <TableHead className="text-center">Sedang Dikerjakan</TableHead>
            <TableHead className="text-center">Rata-rata Pengerjaan</TableHead>
            <TableHead className="text-center">Tingkat Penyelesaian</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    {row.name}
                    {!row.isActive ? (
                      <Badge variant="muted">Nonaktif</Badge>
                    ) : null}
                  </p>
                  {row.email ? (
                    <p className="truncate text-[11px] text-muted-foreground">
                      {row.email}
                    </p>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="text-center font-stat text-sm font-semibold">
                {row.ticketsTaken}
              </TableCell>
              <TableCell className="text-center font-stat text-sm font-semibold">
                {row.ticketsCompleted}
              </TableCell>
              <TableCell className="text-center text-xs text-muted-foreground">
                {row.ticketsActive}
              </TableCell>
              <TableCell className="text-center text-xs text-muted-foreground">
                {row.ticketsCompleted > 0
                  ? formatPerformanceDuration(row.averageTicketDurationMinutes)
                  : "-"}
              </TableCell>
              <TableCell className="text-center text-xs text-muted-foreground">
                {row.ticketsTaken > 0
                  ? `${row.ticketCompletionRate}%`
                  : "-"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function NocTeamPerformanceView({ data, period }) {
  const {
    summary,
    trend,
    statusDistribution,
    ticketSummary,
    ticketTypeDistribution,
    ticketTrend,
    nocUsers,
    activeActivities,
    recentWorks,
  } = data;
  const ticketRows = [...(nocUsers || [])].sort(
    (a, b) =>
      (b.ticketsCompleted || 0) - (a.ticketsCompleted || 0) ||
      (b.ticketsTaken || 0) - (a.ticketsTaken || 0) ||
      a.name.localeCompare(b.name)
  );
  const activePeriod =
    PERFORMANCE_PERIODS.find((option) => option.value === period) ||
    PERFORMANCE_PERIODS[1];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Monitoring & Laporan"
        title="Performa NOC"
        description="Pantau kegiatan, pekerjaan, revisi, dan performa tiket tim NOC."
        badge={<Badge variant="secondary">TIM NOC</Badge>}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {PERFORMANCE_PERIODS.map((option) => (
            <Link
              key={option.value}
              href={`/dashboard/noc-performance?period=${option.value}`}
              className={cn(
                "shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                period === option.value
                  ? "border-primary bg-brand-soft text-primary"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40"
              )}
            >
              {option.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            Periode: {activePeriod.label}
          </span>
          <a
            href={`/api/noc-performance/export?period=${period}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Download className="size-4" />
            Export Excel
          </a>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="NOC Aktif"
          value={summary.activeNoc}
          subtitle={`${summary.reportingNoc} mengisi Aktivitas`}
          icon={Users}
          tone="primary"
        />
        <StatCard
          title="Kegiatan"
          value={summary.totalActivities}
          subtitle={`${summary.activeActivities} masih berlangsung`}
          icon={Briefcase}
          tone="sky"
        />
        <StatCard
          title="Kegiatan Selesai"
          value={summary.completedActivities}
          subtitle={`Periode sebelumnya: ${summary.previousCompletedActivities} kegiatan`}
          icon={CheckCircle2}
          tone="success"
          badge={<ChangeBadge percent={summary.completedChangePercent} />}
        />
        <StatCard
          title="Tingkat Penyelesaian"
          value={`${summary.completionRate}%`}
          subtitle="Kegiatan selesai dari total kegiatan"
          icon={Target}
          tone="purple"
        />
        <StatCard
          title="Pekerjaan Tercatat"
          value={summary.totalWorks}
          subtitle={`Periode sebelumnya: ${summary.previousTotalWorks} pekerjaan`}
          icon={ListChecks}
          tone="warning"
          badge={<ChangeBadge percent={summary.worksChangePercent} />}
        />
        <StatCard
          title="Rata-rata Pekerjaan"
          value={formatAverage(summary.averageWorksPerActivity)}
          subtitle="Pekerjaan per kegiatan"
          icon={ClipboardList}
          tone="primary"
          badge={<ChangeBadge percent={summary.averageWorksChangePercent} />}
        />
        <StatCard
          title="Kegiatan Berlangsung"
          value={summary.activeActivities}
          subtitle="Belum ditandai selesai"
          icon={Activity}
          tone="sky"
        />
        <StatCard
          title="Pekerjaan Bercatatan"
          value={summary.revisedWorks}
          subtitle="Memiliki catatan atau pernah diperbarui"
          icon={Pencil}
          tone="warning"
        />
      </section>

      <p className="-mt-1 text-[11px] leading-relaxed text-muted-foreground">
        Ringkasan dihitung dari Aktivitas berdasarkan tanggal kegiatan. Tingkat
        penyelesaian = kegiatan berstatus selesai dibagi total kegiatan;
        rata-rata pekerjaan = jumlah pekerjaan dibagi jumlah kegiatan;
        pekerjaan bercatatan = pekerjaan yang memiliki catatan atau pernah
        diperbarui.
      </p>

      <section className="grid gap-5 lg:grid-cols-12">
        <NocTeamTrendChart trend={trend} />
        <NocStatusDistribution items={statusDistribution} />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-heading text-sm font-semibold text-foreground">
              Performa Tiket NOC
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Dihitung dari penugasan tiket kepada akun ber-role NOC pada
              periode ini.
            </p>
          </div>
          <Badge variant="outline">
            {ticketSummary.taken} tiket ditangani
          </Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            title="Tiket Ditangani"
            value={ticketSummary.taken}
            subtitle="Penugasan pada periode ini"
            icon={Ticket}
            tone="primary"
          />
          <StatCard
            title="Tiket Selesai"
            value={ticketSummary.completed}
            subtitle="Selesai pada periode ini"
            icon={CheckCircle2}
            tone="success"
          />
          <StatCard
            title="Sedang Dikerjakan"
            value={ticketSummary.active}
            subtitle="Status saat ini"
            icon={Clock}
            tone="warning"
          />
          <StatCard
            title="Rata-rata Pengerjaan"
            value={formatPerformanceDuration(
              ticketSummary.averageDurationMinutes
            )}
            subtitle="Tiket yang selesai"
            icon={Timer}
            tone="purple"
          />
          <StatCard
            title="Tingkat Penyelesaian"
            value={`${ticketSummary.completionRate}%`}
            subtitle="Dari tiket yang ditangani"
            icon={Target}
            tone="sky"
          />
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Tingkat penyelesaian tiket = tiket yang ditangani pada periode ini
          dan sudah selesai dibagi total tiket yang ditangani; rata-rata
          pengerjaan dihitung dari waktu penugasan sampai selesai.
        </p>
      </section>

      <section className="grid gap-5 lg:grid-cols-12">
        <NocTicketTrendChart trend={ticketTrend || trend} />
        <NocTicketTypeDistribution
          items={ticketTypeDistribution || []}
        />
      </section>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <CardTitle>Kinerja per NOC</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Diurutkan berdasarkan kegiatan selesai dan pekerjaan yang dicatat
              pada periode ini.
            </p>
          </div>
          <Badge variant="outline">{nocUsers.length} personel</Badge>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <NocPerformanceTable rows={nocUsers} />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <CardTitle>Kinerja Tiket per NOC</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Diurutkan berdasarkan tiket selesai dan tiket yang ditangani
              pada periode ini.
            </p>
          </div>
          <Badge variant="outline">{ticketRows.length} personel</Badge>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <NocTicketPerformanceTable rows={ticketRows} />
        </CardContent>
      </Card>

      <section className="grid min-w-0 gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-7">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div className="min-w-0">
              <CardTitle>Kegiatan Berlangsung</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Kegiatan berstatus berlangsung pada periode ini (maksimal 8
                terbaru).
              </p>
            </div>
            <Badge
              variant={activeActivities.length > 0 ? "secondary" : "muted"}
            >
              {activeActivities.length} kegiatan
            </Badge>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            {activeActivities.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="Tidak ada kegiatan berlangsung"
                description="Semua kegiatan pada periode ini sudah ditandai selesai atau belum ada kegiatan."
                className="py-10"
              />
            ) : (
              <ul className="divide-y divide-border">
                {activeActivities.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/noc-form/${item.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        {item.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span>{formatDateOnly(item.activityDate)}</span>
                        {item.location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3.5 shrink-0" />
                            {item.location}
                          </span>
                        ) : null}
                        <span>NOC: {item.nocName}</span>
                      </div>
                      {item.description ? (
                        <p className="mt-1 line-clamp-2 whitespace-pre-line break-words text-[11px] text-muted-foreground">
                          {item.description}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline">
                        {item.workCount} pekerjaan
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden lg:col-span-5">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div className="min-w-0">
              <CardTitle>Pekerjaan Terbaru</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Maksimal 10 pekerjaan terakhir yang dicatat pada periode ini.
              </p>
            </div>
            <Badge variant="outline">{recentWorks.length} pekerjaan</Badge>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            {recentWorks.length === 0 ? (
              <EmptyState
                icon={ListChecks}
                title="Belum ada pekerjaan tercatat"
                description="Riwayat akan tampil setelah tim NOC menambahkan pekerjaan di detail kegiatan."
                className="py-10"
              />
            ) : (
              <ul className="divide-y divide-border">
                {recentWorks.map((item) => (
                  <li key={item.id} className="space-y-1.5 px-4 py-3.5 sm:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 whitespace-pre-line break-words text-sm font-medium text-foreground">
                        {item.workDescription}
                      </p>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <Clock className="size-3.5 shrink-0" />
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <Link
                        href={`/dashboard/noc-form/${item.activityId}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {item.activityTitle}
                      </Link>
                      <span>{formatDateOnly(item.activityDate)}</span>
                      <span>NOC: {item.nocName}</span>
                      {item.ipCount > 0 ? <span>{item.ipCount} IP</span> : null}
                      {item.deviceCount > 0 ? (
                        <span>{item.deviceCount} perangkat</span>
                      ) : null}
                    </div>
                    {item.revisionNote ? (
                      <p className="line-clamp-2 whitespace-pre-line break-words rounded-lg bg-muted/50 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                        Catatan: {item.revisionNote}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
