import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Gauge,
  Target,
  Ticket,
  Timer,
} from "lucide-react";
import {
  TechnicianTicketTrendChart,
  TechnicianTypeDistribution,
} from "@/components/performance/performance-charts";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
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
import { PERFORMANCE_PERIODS } from "@/lib/performance-period";
import { cn } from "@/lib/utils";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

function formatDuration(minutes) {
  const value = Math.max(0, Number(minutes) || 0);
  const hours = Math.floor(value / 60);
  const remainder = Math.round(value % 60);

  if (hours > 0) return `${hours}j ${remainder}m`;
  return `${remainder} menit`;
}

export function TechnicianPerformanceView({
  data,
  period,
  roleName = "TEKNISI",
}) {
  const { summary, trend, typeDistribution, recentCompleted } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Performa"
        title="Performa Tiket"
        description="Ringkasan dan tren pekerjaan tiket pribadi Anda."
        badge={<Badge variant="secondary">{roleName}</Badge>}
      />

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {PERFORMANCE_PERIODS.map((option) => (
          <Link
            key={option.value}
            href={`/dashboard/performance?period=${option.value}`}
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

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          title="Tiket Ditangani"
          value={summary.taken}
          subtitle="Penugasan pada periode ini"
          icon={Ticket}
          tone="primary"
        />
        <StatCard
          title="Tiket Selesai"
          value={summary.completed}
          subtitle="Pada periode ini"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="Sedang Dikerjakan"
          value={summary.active}
          subtitle="Status saat ini"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          title="Rata-rata Pengerjaan"
          value={formatDuration(summary.averageDurationMinutes)}
          subtitle="Tiket yang selesai"
          icon={Timer}
          tone="purple"
        />
        <StatCard
          title="Tingkat Penyelesaian"
          value={`${summary.completionRate}%`}
          subtitle="Dari tiket yang ditangani"
          icon={Target}
          tone="sky"
        />
      </section>

      <section className="grid gap-5 lg:grid-cols-12">
        <TechnicianTicketTrendChart trend={trend} />
        <TechnicianTypeDistribution items={typeDistribution} />
      </section>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Riwayat Tiket Selesai</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Maksimal 10 tiket terakhir pada periode ini.
            </p>
          </div>
          <Badge variant="outline">{recentCompleted.length} tiket</Badge>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {recentCompleted.length === 0 ? (
            <EmptyState
              icon={Gauge}
              title="Belum ada tiket selesai"
              description="Riwayat akan tampil setelah Anda menyelesaikan tiket pada periode ini."
              className="py-10"
            />
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tiket</TableHead>
                      <TableHead>Jenis</TableHead>
                      <TableHead>Pelanggan / Aktivitas</TableHead>
                      <TableHead>Ditangani</TableHead>
                      <TableHead>Selesai</TableHead>
                      <TableHead className="text-right">Durasi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentCompleted.map((ticket) => (
                      <TableRow key={ticket.id}>
                        <TableCell>
                          <Link
                            href={`/dashboard/tickets/${ticket.ticketId}`}
                            className="font-stat text-xs font-semibold text-primary hover:underline"
                          >
                            {ticket.ticketNumber}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{ticket.typeLabel}</Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-xs text-foreground">
                          {ticket.customerName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(ticket.acceptedAt)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(ticket.completedAt)}
                        </TableCell>
                        <TableCell className="text-right font-stat text-xs font-semibold text-foreground">
                          {ticket.durationMinutes !== null
                            ? formatDuration(ticket.durationMinutes)
                            : "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y divide-border md:hidden">
                {recentCompleted.map((ticket) => (
                  <div key={ticket.id} className="space-y-1.5 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/dashboard/tickets/${ticket.ticketId}`}
                        className="font-stat text-xs font-semibold text-primary hover:underline"
                      >
                        {ticket.ticketNumber}
                      </Link>
                      <Badge variant="secondary">{ticket.typeLabel}</Badge>
                    </div>
                    <p className="truncate text-sm font-medium text-foreground">
                      {ticket.customerName}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>
                        {formatDateTime(ticket.acceptedAt)} →{" "}
                        {formatDateTime(ticket.completedAt)}
                      </span>
                      <span className="font-stat font-semibold text-foreground">
                        {ticket.durationMinutes !== null
                          ? formatDuration(ticket.durationMinutes)
                          : "-"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
