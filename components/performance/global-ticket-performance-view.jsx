import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Inbox,
  Ticket,
} from "lucide-react";
import {
  GlobalTicketTrendChart,
  GlobalTypeDistribution,
} from "@/components/performance/performance-charts";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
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

export function GlobalTicketPerformanceView({
  data,
  period,
  roleName = "HELPDESK",
}) {
  const { summary, trend, typeDistribution, recentTickets } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Performa"
        title="Performa Tiket"
        description="Ringkasan seluruh tiket operasional untuk pemantauan."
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

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Tiket"
          value={summary.total}
          subtitle="Dibuat pada periode ini"
          icon={Ticket}
          tone="primary"
        />
        <StatCard
          title="Belum Ditugaskan"
          value={summary.queue}
          subtitle="Status BARU saat ini"
          icon={Inbox}
          tone="sky"
        />
        <StatCard
          title="Sedang Diproses"
          value={summary.active}
          subtitle="Status PROSES saat ini"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          title="Selesai"
          value={summary.completed}
          subtitle="Selesai pada periode ini"
          icon={CheckCircle2}
          tone="success"
        />
      </section>

      <section className="grid gap-5 lg:grid-cols-12">
        <GlobalTicketTrendChart trend={trend} />
        <GlobalTypeDistribution items={typeDistribution} />
      </section>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
          <div className="min-w-0 flex-1">
            <CardTitle>Tiket Terbaru</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Maksimal 10 tiket terakhir yang dibuat pada periode ini.
            </p>
          </div>
          <Badge variant="outline" className="shrink-0">
            {recentTickets.length} tiket
          </Badge>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {recentTickets.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="Belum ada tiket"
              description="Tiket yang dibuat pada periode ini akan tampil di sini."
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
                      <TableHead>Status</TableHead>
                      <TableHead>Dibuat</TableHead>
                      <TableHead>Petugas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentTickets.map((ticket) => (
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
                        <TableCell>
                          <StatusBadge status={ticket.status} />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(ticket.createdAt)}
                        </TableCell>
                        <TableCell className="max-w-40 truncate text-xs text-muted-foreground">
                          {ticket.technicians.length > 0
                            ? ticket.technicians.join(", ")
                            : "Belum ditugaskan"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y divide-border md:hidden">
                {recentTickets.map((ticket) => (
                  <Link
                    key={ticket.id}
                    href={`/dashboard/tickets/${ticket.ticketId}`}
                    className="block space-y-2 px-4 py-3.5 transition-colors hover:bg-muted/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-stat shrink-0 text-xs font-semibold text-primary">
                          {ticket.ticketNumber}
                        </span>
                        <Badge variant="secondary" className="shrink-0">
                          {ticket.typeLabel}
                        </Badge>
                      </div>
                      <StatusBadge
                        status={ticket.status}
                        className="shrink-0"
                      />
                    </div>
                    <p className="truncate text-sm font-medium text-foreground">
                      {ticket.customerName}
                    </p>
                    <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
                      <span className="shrink-0">
                        {formatDateTime(ticket.createdAt)}
                      </span>
                      <span className="min-w-0 truncate text-right">
                        {ticket.technicians.length > 0
                          ? ticket.technicians.join(", ")
                          : "Belum ditugaskan"}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
