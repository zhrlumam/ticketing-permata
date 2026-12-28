import Link from "next/link";
import {
  Boxes,
  MapPin,
  Package,
  Ticket,
} from "lucide-react";
import { MaterialFlowPanel } from "@/components/dashboard/finance-director/material-flow-panel";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RoleBadge } from "@/components/shared/status-badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";

function OperationalCell({ label, value, toneClass }) {
  return (
    <div className="p-3.5 sm:p-4">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="font-stat mt-0.5 text-xl font-semibold tracking-tight text-foreground">
        {value}
      </p>
      <span className={`mt-2 block h-1 w-8 rounded-full ${toneClass}`} />
    </div>
  );
}

export function FinanceDirectorDashboard({ user, data }) {
  const { periodLabel, materialSummary, recentMaterialUsages, ticketStats } =
    data;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Halo, ${user.name}`}
        description="Pantau flow penggunaan material dan ringkasan operasional pada periode berjalan."
        badge={<RoleBadge roleName={user.roleName} />}
        actions={
          <>
            <Link
              href="/dashboard/reports/material-usage"
              className={buttonVariants({ variant: "default", size: "default" })}
            >
              <Package className="size-4" />
              Laporan Material
            </Link>
            <Link
              href="/dashboard/tickets"
              className={buttonVariants({ variant: "outline", size: "default" })}
            >
              <Ticket className="size-4" />
              Semua Tiket
            </Link>
          </>
        }
      />

      <section className="hidden gap-4 sm:grid sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Pemakaian Material"
          value={materialSummary.usageCount}
          subtitle={`Baris · ${periodLabel}`}
          icon={Package}
          tone="primary"
        />
        <StatCard
          title="Tiket dengan Material"
          value={materialSummary.ticketCount}
          subtitle="Tiket terkait"
          icon={Ticket}
          tone="sky"
        />
        <StatCard
          title="Jenis Material"
          value={materialSummary.itemCount}
          subtitle="Unik per sumber"
          icon={Boxes}
          tone="purple"
        />
        <StatCard
          title="Gudang Terlibat"
          value={materialSummary.locationCount}
          subtitle="Gudang asal material"
          icon={MapPin}
          tone="warning"
        />
      </section>

      <MaterialFlowPanel
        usages={recentMaterialUsages}
        summary={materialSummary}
        periodLabel={periodLabel}
      />

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Ringkasan Operasional</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Read-only · {periodLabel}
            </p>
          </div>
          <Link
            href="/dashboard/tickets"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Lihat Tiket
          </Link>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          <div className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-5 sm:divide-y-0">
            <OperationalCell
              label="Total Tiket"
              value={ticketStats.total}
              toneClass="bg-primary"
            />
            <OperationalCell
              label="Baru"
              value={ticketStats.baru}
              toneClass="bg-info"
            />
            <OperationalCell
              label="Proses"
              value={ticketStats.proses}
              toneClass="bg-warning"
            />
            <OperationalCell
              label="Menunggu Verifikasi"
              value={ticketStats.menungguVerifikasi ?? 0}
              toneClass="bg-purple"
            />
            <OperationalCell
              label="Selesai"
              value={ticketStats.done}
              toneClass="bg-success"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
