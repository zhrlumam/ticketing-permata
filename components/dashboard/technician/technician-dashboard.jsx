import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Inbox,
  Pause,
  Ticket,
} from "lucide-react";
import { MyTicketsPanel } from "@/components/dashboard/technician/my-tickets-panel";
import { TechnicianActivityFeed } from "@/components/dashboard/technician/technician-activity-feed";
import { EmptyState } from "@/components/shared/states";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RoleBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

export function TechnicianDashboard({ user, data }) {
  const { summary, myTickets, pendingTickets = [], activities } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Halo, ${user.name}`}
        description="Fokus tiket hari ini: lanjutkan tiket yang ditugaskan Helpdesk kepada Anda dan pantau aktivitas teknisi lain."
        badge={<RoleBadge roleName={user.roleName} />}
      />

      <section className="hidden gap-4 sm:grid sm:grid-cols-3">
        <StatCard
          title="Tiket Ditugaskan"
          value={summary.active}
          subtitle="Tiket dari Helpdesk yang sedang Anda kerjakan"
          icon={Inbox}
          tone="sky"
        />
        <StatCard
          title="Tiket Pending"
          value={summary.pending || 0}
          subtitle="Dijeda sementara menunggu jadwal lanjut"
          icon={Pause}
          tone="warm"
        />
        <StatCard
          title="Selesai Hari Ini"
          value={summary.doneToday}
          subtitle="Berdasarkan waktu Jakarta"
          icon={CheckCircle2}
          tone="success"
        />
      </section>

      <section className="grid min-w-0 gap-5">
        <MyTicketsPanel tickets={myTickets} total={summary.active} />
      </section>

      {pendingTickets.length > 0 ? (
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div className="min-w-0">
              <CardTitle>Tiket Pending Saya</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Pengerjaan dijeda; buka detail untuk melanjutkan
              </p>
            </div>
            <Badge variant="secondary">{summary.pending || pendingTickets.length} tiket</Badge>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            <ul className="divide-y divide-border">
              {pendingTickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="min-w-0 space-y-2 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/dashboard/tickets/${ticket.id}`}
                      className="font-stat text-xs font-semibold text-primary hover:underline"
                    >
                      {ticket.ticketNumber}
                    </Link>
                    <Badge variant="secondary">{ticket.typeLabel}</Badge>
                    <Badge variant="outline">PENDING</Badge>
                  </div>
                  <p className="truncate text-sm font-medium text-foreground">
                    {ticket.customerName}
                  </p>
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 text-[11px] text-muted-foreground">
                      <span>Pending sejak {formatDateTime(ticket.pendingAt)}</span>
                      {ticket.pendingUntil ? (
                        <span> · Rencana lanjut {formatDateTime(ticket.pendingUntil)}</span>
                      ) : null}
                      {ticket.pendingReason ? (
                        <span className="block truncate">Alasan: {ticket.pendingReason}</span>
                      ) : null}
                    </div>
                    <Link
                      href={`/dashboard/tickets/${ticket.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "xs" }),
                        "shrink-0"
                      )}
                    >
                      Buka
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : pendingTickets.length === 0 && (summary.pending || 0) > 0 ? (
        <EmptyState
          icon={Pause}
          title="Ada tiket pending"
          description="Buka menu Manajemen Tiket dengan filter status Pending untuk melihat daftar lengkap."
          className="py-8"
        />
      ) : null}

      <TechnicianActivityFeed
        activities={activities}
        currentUserId={user.id}
      />

      <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] text-muted-foreground">
        <Ticket className="size-3.5 shrink-0 text-primary" />
        Ringkasan performa dan tren tiket dapat dilihat di menu{" "}
        <Link
          href="/dashboard/performance"
          className="font-semibold text-primary hover:underline"
        >
          Performa Tiket
        </Link>
        .
      </div>
    </div>
  );
}
