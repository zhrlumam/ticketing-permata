import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Inbox,
  ListChecks,
  Plus,
} from "lucide-react";
import { HelpdeskActiveTickets } from "@/components/dashboard/helpdesk/helpdesk-active-tickets";
import { HelpdeskActivityFeed } from "@/components/dashboard/helpdesk/helpdesk-activity-feed";
import { HelpdeskTechnicianWorkload } from "@/components/dashboard/helpdesk/helpdesk-technician-workload";
import { HelpdeskTicketQueue } from "@/components/dashboard/helpdesk/helpdesk-ticket-queue";
import { HelpdeskWaitingVerification } from "@/components/dashboard/helpdesk/helpdesk-waiting-verification";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RoleBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";

export function HelpdeskDashboard({ user, data }) {
  const {
    summary,
    queueTickets,
    queueByType,
    activeTickets,
    waitingVerificationTickets = [],
    activities,
    technicianWorkload,
  } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Halo, ${user.name}`}
        description="Pantau antrian tiket, progres teknisi, dan aktivitas operasional dari satu halaman."
        badge={<RoleBadge roleName={user.roleName} />}
        actions={
          <>
            <Link
              href="/dashboard/tickets"
              className={buttonVariants({ variant: "default", size: "default" })}
            >
              <Plus className="size-4" />
              Buat Tiket
            </Link>
            <Link
              href="/dashboard/tickets"
              className={buttonVariants({ variant: "outline", size: "default" })}
            >
              <ListChecks className="size-4" />
              Semua Tiket
            </Link>
          </>
        }
      />

      <section className="hidden gap-4 sm:grid sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          title="Belum Ditugaskan"
          value={summary.queue}
          subtitle="Tiket BARU tanpa petugas"
          icon={Inbox}
          tone="sky"
        />
        <StatCard
          title="Perlu Perhatian"
          value={summary.attention}
          subtitle="Menunggu lebih dari 2 jam"
          icon={AlertTriangle}
          tone="warning"
        />
        <StatCard
          title="Sedang Dikerjakan"
          value={summary.active}
          subtitle="Tiket berstatus PROSES"
          icon={Clock}
          tone="purple"
        />
        <StatCard
          title="Menunggu Verifikasi"
          value={summary.waitingVerification ?? 0}
          subtitle="Diajukan teknisi"
          icon={ListChecks}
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

      <HelpdeskTicketQueue
        tickets={queueTickets}
        queueByType={queueByType}
        summary={summary}
      />

      <section className="grid min-w-0 gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <HelpdeskWaitingVerification
            tickets={waitingVerificationTickets}
            total={summary.waitingVerification ?? waitingVerificationTickets.length}
          />
        </div>
        <div className="min-w-0 lg:col-span-5">
          <HelpdeskTechnicianWorkload technicians={technicianWorkload} />
        </div>
      </section>

      <section className="grid min-w-0 gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <HelpdeskActiveTickets
            tickets={activeTickets}
            total={summary.active}
          />
        </div>
        <div className="min-w-0 lg:col-span-5">
          <HelpdeskTechnicianWorkload technicians={technicianWorkload} />
        </div>
      </section>

      <HelpdeskActivityFeed activities={activities} />
    </div>
  );
}
