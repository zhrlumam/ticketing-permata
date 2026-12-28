import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  Hourglass,
  Inbox,
  PackageSearch,
  Ticket,
} from "lucide-react";
import { AttentionTicketsPanel } from "@/components/dashboard/operational-director/attention-tickets-panel";
import { LowStockPanel } from "@/components/dashboard/operational-director/low-stock-panel";
import { TechnicianWorkloadPanel } from "@/components/dashboard/operational-director/technician-workload-panel";
import { HelpdeskActivityFeed } from "@/components/dashboard/helpdesk/helpdesk-activity-feed";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RoleBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";

export function OperationalDirectorDashboard({ user, data }) {
  const {
    periodLabel,
    summary,
    attentionTickets,
    technicianWorkload,
    criticalStock,
    activities,
  } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Halo, ${user.name}`}
        description="Pantau tiket yang perlu perhatian, beban teknisi, stok kritis, dan aktivitas operasional."
        badge={<RoleBadge roleName={user.roleName} />}
        actions={
          <>
            <Link
              href="/dashboard/tickets"
              className={buttonVariants({ variant: "default", size: "default" })}
            >
              <Ticket className="size-4" />
              Semua Tiket
            </Link>
            <Link
              href="/dashboard/inventory"
              className={buttonVariants({ variant: "outline", size: "default" })}
            >
              <PackageSearch className="size-4" />
              Material &amp; Stok
            </Link>
          </>
        }
      />

      <section className="hidden gap-4 sm:grid sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          title="Belum Diambil"
          value={summary.queue}
          subtitle={`Tiket BARU · ${periodLabel}`}
          icon={Inbox}
          tone="sky"
        />
        <StatCard
          title="Sedang Dikerjakan"
          value={summary.active}
          subtitle="Tiket PROSES"
          icon={Clock}
          tone="purple"
        />
        <StatCard
          title="Menunggu Verifikasi"
          value={summary.menungguVerifikasi || 0}
          subtitle="Tiket MENUNGGU VERIFIKASI HELPDESK"
          icon={Hourglass}
          tone="warning"
        />
        <StatCard
          title="Perlu Perhatian"
          value={summary.attention}
          subtitle="Melewati batas waktu"
          icon={AlertTriangle}
          tone="warning"
        />
        <StatCard
          title="Stok Kritis"
          value={summary.criticalStock}
          subtitle="Di bawah safety stock"
          icon={PackageSearch}
          tone="warm"
        />
      </section>

      <AttentionTicketsPanel
        tickets={attentionTickets}
        summary={summary}
        periodLabel={periodLabel}
      />

      <section className="grid min-w-0 gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <TechnicianWorkloadPanel technicians={technicianWorkload} />
        </div>
        <div className="min-w-0 lg:col-span-7">
          <LowStockPanel items={criticalStock} />
        </div>
      </section>

      <HelpdeskActivityFeed activities={activities} />
    </div>
  );
}
