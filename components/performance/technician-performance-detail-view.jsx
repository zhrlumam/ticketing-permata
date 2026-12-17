import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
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
  formatAttentionThreshold,
  formatPerformanceDuration,
} from "@/lib/performance-format";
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
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return DATE_TIME_FORMATTER.format(date);
}

export function TechnicianPerformanceDetailView({ data, period }) {
  const { technician, summary, trend, typeDistribution, activeAssignments } =
    data;
  const recentCompleted = data.recentCompleted || [];
  const attentionLabel = formatAttentionThreshold(
    data.attentionThresholdMinutes
  );
  const backHref =
    period && period !== "30d"
      ? `/dashboard/technician-performance?period=${encodeURIComponent(period)}`
      : "/dashboard/technician-performance";

  return (
    <div className="space-y-5">
      <Link
        href={backHref}
        className={cn(buttonVariants({ variant: "link", size: "sm" }), "px-0")}
      >
        <ArrowLeft className="size-3.5" />
        Kembali ke Performa Teknisi
      </Link>

      <PageHeader
        eyebrow="Performa Teknisi"
        title={technician.name}
        description={technician.email}
        badge={
          <Badge variant={technician.isActive ? "success" : "muted"}>
            {technician.isActive ? "Aktif" : "Nonaktif"}
          </Badge>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {PERFORMANCE_PERIODS.map((option) => (
            <Link
              key={option.value}
              href={`/dashboard/technician-performance/${technician.id}?period=${option.value}`}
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
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          title="Tiket Diambil"
          value={summary.taken}
          subtitle="Pada periode ini"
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
          title="Tingkat Penyelesaian"
          value={`${summary.completionRate}%`}
          subtitle="Dari tiket yang diambil"
          icon={Target}
          tone="sky"
        />
        <StatCard
          title="Rata-rata Waktu Pengerjaan"
          value={formatPerformanceDuration(summary.averageDurationMinutes)}
          subtitle="Tiket selesai"
          icon={Timer}
          tone="purple"
        />
        <StatCard
          title="Beban Aktif Saat Ini"
          value={summary.activeCount}
          subtitle="Tugas berstatus diambil"
          icon={Clock}
          tone="warning"
          badge={
            summary.attentionCount > 0 ? (
              <Badge variant="warning">
                {summary.attentionCount} &gt; {attentionLabel}
              </Badge>
            ) : undefined
          }
        />
      </section>

      <section className="grid gap-5 lg:grid-cols-12">
        <TechnicianTicketTrendChart trend={trend} />
        <TechnicianTypeDistribution items={typeDistribution} />
      </section>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <CardTitle>Tugas Aktif Saat Ini</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Tugas berstatus diambil yang sedang dikerjakan teknisi.
            </p>
          </div>
          <Badge variant="outline">{activeAssignments.length} tugas</Badge>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {activeAssignments.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="Tidak ada tugas aktif"
              description="Teknisi ini sedang tidak memegang tugas berstatus diambil."
              className="py-10"
            />
          ) : (
            <ul className="divide-y divide-border">
              {activeAssignments.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.ticketId ? (
                        <Link
                          href={`/dashboard/tickets/${item.ticketId}`}
                          className="font-stat text-xs font-semibold text-primary hover:underline"
                        >
                          {item.ticketNumber}
                        </Link>
                      ) : (
                        <span className="font-stat text-xs font-semibold text-foreground">
                          {item.ticketNumber}
                        </span>
                      )}
                      <Badge variant="secondary">{item.typeLabel}</Badge>
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-foreground">
                      {item.customerName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Diambil {formatDateTime(item.acceptedAt)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 font-stat text-xs font-semibold text-foreground">
                      <Clock className="size-3.5 text-warning" />
                      {formatPerformanceDuration(item.activeMinutes)}
                    </span>
                    {item.isAttention ? (
                      <Badge variant="destructive">
                        Lewat {attentionLabel}
                      </Badge>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <CardTitle>Riwayat Tiket Selesai</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Maksimal 10 tiket selesai terbaru pada periode ini.
            </p>
          </div>
          <Badge variant="outline">{recentCompleted.length} tiket</Badge>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {recentCompleted.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Belum ada tiket selesai"
              description="Riwayat akan tampil setelah teknisi menyelesaikan tiket pada periode ini."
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
                      <TableHead>Pelanggan</TableHead>
                      <TableHead>Diambil</TableHead>
                      <TableHead>Selesai</TableHead>
                      <TableHead className="text-right">Durasi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentCompleted.map((ticket) => (
                      <TableRow key={ticket.id}>
                        <TableCell>
                          {ticket.ticketId ? (
                            <Link
                              href={`/dashboard/tickets/${ticket.ticketId}`}
                              className="font-stat text-xs font-semibold text-primary hover:underline"
                            >
                              {ticket.ticketNumber}
                            </Link>
                          ) : (
                            <span className="font-stat text-xs font-semibold text-foreground">
                              {ticket.ticketNumber}
                            </span>
                          )}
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
                            ? formatPerformanceDuration(
                                ticket.durationMinutes
                              )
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
                      {ticket.ticketId ? (
                        <Link
                          href={`/dashboard/tickets/${ticket.ticketId}`}
                          className="font-stat text-xs font-semibold text-primary hover:underline"
                        >
                          {ticket.ticketNumber}
                        </Link>
                      ) : (
                        <span className="font-stat text-xs font-semibold text-foreground">
                          {ticket.ticketNumber}
                        </span>
                      )}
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
                          ? formatPerformanceDuration(ticket.durationMinutes)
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
