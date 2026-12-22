import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Inbox,
  Ticket,
} from "lucide-react";
import {
  HelpdeskTicketTrendChart,
  HelpdeskTypeDistribution,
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

export function HelpdeskPerformanceView({ data, period, roleName = "HELPDESK" }) {
  const { summary, trend, typeDistribution, recentCreated } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Performa"
        title="Performa Tiket"
        description="Ringkasan tiket yang Anda buat dan tangani."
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
          title="Tiket Dibuat"
          value={summary.created}
          subtitle="Pada periode ini"
          icon={Ticket}
          tone="primary"
        />
        <StatCard
          title="Tiket Diambil"
          value={summary.taken}
          subtitle="Termasuk tiket yang Anda tangani"
          icon={Inbox}
          tone="sky"
        />
        <StatCard
          title="Tiket Selesai"
          value={summary.completed}
          subtitle="Tiket yang Anda selesaikan"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="Sedang Ditangani"
          value={summary.active}
          subtitle="Status saat ini"
          icon={Clock}
          tone="warning"
        />
      </section>

      <section className="grid gap-5 lg:grid-cols-12">
        <HelpdeskTicketTrendChart trend={trend} />
        <HelpdeskTypeDistribution items={typeDistribution} />
      </section>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <CardTitle>Riwayat Tiket Dibuat</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Maksimal 10 tiket terakhir pada periode ini.
            </p>
          </div>
          <Badge variant="outline">{recentCreated.length} tiket</Badge>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {recentCreated.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="Belum ada tiket dibuat"
              description="Riwayat akan tampil setelah Anda menerbitkan tiket pada periode ini."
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
                      <TableHead>Teknisi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentCreated.map((ticket) => (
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
                            : "Belum diambil"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y divide-border md:hidden">
                {recentCreated.map((ticket) => (
                  <div key={ticket.id} className="space-y-1.5 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/dashboard/tickets/${ticket.ticketId}`}
                        className="font-stat text-xs font-semibold text-primary hover:underline"
                      >
                        {ticket.ticketNumber}
                      </Link>
                      <Badge variant="secondary">{ticket.typeLabel}</Badge>
                      <StatusBadge status={ticket.status} />
                    </div>
                    <p className="truncate text-sm font-medium text-foreground">
                      {ticket.customerName}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>{formatDateTime(ticket.createdAt)}</span>
                      <span className="truncate">
                        {ticket.technicians.length > 0
                          ? ticket.technicians.join(", ")
                          : "Belum diambil"}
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
