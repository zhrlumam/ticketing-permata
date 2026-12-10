import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Inbox,
  Plus,
  Ticket,
} from "lucide-react";
import { AvailableTicketsPanel } from "@/components/dashboard/technician/available-tickets-panel";
import { MyTicketsPanel } from "@/components/dashboard/technician/my-tickets-panel";
import { TechnicianActivityFeed } from "@/components/dashboard/technician/technician-activity-feed";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RoleBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";

export function TechnicianDashboard({ user, data }) {
  const { summary, availableTickets, availableByType, myTickets, activities } =
    data;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Halo, ${user.name}`}
        description="Fokus tiket hari ini: ambil pekerjaan tersedia, lanjutkan tiket yang sedang dikerjakan, dan pantau aktivitas teknisi lain."
        badge={<RoleBadge roleName={user.roleName} />}
        actions={
          <Link
            href="/dashboard/tickets"
            className={buttonVariants({ variant: "default", size: "default" })}
          >
            <Plus className="size-4" />
            Buat Tiket
          </Link>
        }
      />

      <section className="hidden gap-4 sm:grid sm:grid-cols-3">
        <StatCard
          title="Tiket Tersedia"
          value={summary.available}
          subtitle="Siap diambil"
          icon={Inbox}
          tone="sky"
        />
        <StatCard
          title="Sedang Dikerjakan"
          value={summary.active}
          subtitle="Tiket saya berstatus PROSES"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          title="Selesai Hari Ini"
          value={summary.doneToday}
          subtitle="Berdasarkan waktu Jakarta"
          icon={CheckCircle2}
          tone="success"
        />
      </section>

      <section className="grid min-w-0 gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <AvailableTicketsPanel
            tickets={availableTickets}
            availableByType={availableByType}
            currentUserId={user.id}
            activeCount={summary.active}
            doneToday={summary.doneToday}
          />
        </div>

        <div className="min-w-0 lg:col-span-5">
          <MyTicketsPanel tickets={myTickets} total={summary.active} />
        </div>
      </section>

      <TechnicianActivityFeed
        activities={activities}
        currentUserId={user.id}
      />

      <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] text-muted-foreground">
        <Ticket className="size-3.5 shrink-0 text-primary" />
        Ringkasan performa dan tren tiket tersedia di menu{" "}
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
