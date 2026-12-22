import Link from "next/link";
import {
  CheckCircle2,
  Inbox,
  Ticket,
} from "lucide-react";
import { MyTicketsPanel } from "@/components/dashboard/technician/my-tickets-panel";
import { TechnicianActivityFeed } from "@/components/dashboard/technician/technician-activity-feed";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RoleBadge } from "@/components/shared/status-badge";

export function TechnicianDashboard({ user, data }) {
  const { summary, myTickets, activities } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Halo, ${user.name}`}
        description="Fokus tiket hari ini: lanjutkan tiket yang ditugaskan Helpdesk kepada Anda dan pantau aktivitas teknisi lain."
        badge={<RoleBadge roleName={user.roleName} />}
      />

      <section className="hidden gap-4 sm:grid sm:grid-cols-2">
        <StatCard
          title="Tiket Ditugaskan"
          value={summary.active}
          subtitle="Tiket dari Helpdesk yang sedang Anda kerjakan"
          icon={Inbox}
          tone="sky"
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
