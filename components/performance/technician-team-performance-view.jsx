import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Target,
  Ticket,
  Timer,
  Users,
} from "lucide-react";
import {
  TeamTechnicianTrendChart,
  TechnicianTypeDistribution,
} from "@/components/performance/performance-charts";
import { TechnicianTeamTable } from "@/components/performance/technician-team-table";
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
  formatAttentionThreshold,
  formatPerformanceChange,
  formatPerformanceDuration,
} from "@/lib/performance-format";
import { PERFORMANCE_PERIODS } from "@/lib/performance-period";
import { cn } from "@/lib/utils";

function ChangeBadge({ percent, lowerIsBetter = false }) {
  if (percent === null || percent === undefined) return null;
  const formatted = formatPerformanceChange(percent);
  let variant = "muted";

  if (percent !== 0) {
    const isGood = lowerIsBetter ? percent < 0 : percent > 0;
    variant = isGood ? "success" : "warning";
  }

  return (
    <Badge variant={variant} title="Perubahan dibanding periode sebelumnya">
      {formatted}
    </Badge>
  );
}

export function TechnicianTeamPerformanceView({ data, period }) {
  const { summary, trend, typeDistribution, attentionAssignments } = data;
  const attentionLabel = formatAttentionThreshold(
    data.attentionThresholdMinutes
  );
  const activePeriod =
    PERFORMANCE_PERIODS.find((option) => option.value === period) ||
    PERFORMANCE_PERIODS[1];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Performa"
        title="Performa Teknisi"
        description="Pantau beban kerja, kecepatan penyelesaian, dan hasil kerja seluruh teknisi."
        badge={<Badge variant="secondary">TIM TEKNISI</Badge>}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {PERFORMANCE_PERIODS.map((option) => (
            <Link
              key={option.value}
              href={`/dashboard/technician-performance?period=${option.value}`}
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
        <p className="text-[11px] text-muted-foreground">
          Periode: {activePeriod.label}
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Teknisi Aktif"
          value={summary.activeTechnicians}
          subtitle={`${summary.busyTechnicians} sedang memegang tugas`}
          icon={Users}
          tone="primary"
        />
        <StatCard
          title="Tiket Ditangani"
          value={summary.takenTickets}
          subtitle="Tiket unik pada periode ini"
          icon={Ticket}
          tone="sky"
        />
        <StatCard
          title="Tiket Selesai"
          value={summary.completedTickets}
          subtitle={`Periode sebelumnya: ${summary.previousCompletedTickets} tiket`}
          icon={CheckCircle2}
          tone="success"
          badge={
            <ChangeBadge percent={summary.completedChangePercent} />
          }
        />
        <StatCard
          title="Rata-rata Waktu Pengerjaan"
          value={formatPerformanceDuration(summary.averageDurationMinutes)}
          subtitle={`Periode sebelumnya: ${formatPerformanceDuration(
            summary.previousAverageDurationMinutes
          )}`}
          icon={Timer}
          tone="purple"
          badge={
            <ChangeBadge
              percent={summary.averageDurationChangePercent}
              lowerIsBetter
            />
          }
        />
        <StatCard
          title="Tingkat Penyelesaian"
          value={`${summary.completionRate}%`}
          subtitle="Dari tiket yang ditangani periode ini"
          icon={Target}
          tone="sky"
        />
        <StatCard
          title="Beban Aktif Saat Ini"
          value={summary.activeAssignments}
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

      <p className="-mt-1 text-[11px] leading-relaxed text-muted-foreground">
        Ringkasan tim menghitung tiket unik agar tiket dengan beberapa teknisi
        tidak dihitung ganda. Tabel per teknisi memberi kredit penugasan untuk
        setiap teknisi yang terlibat.
      </p>

      <section className="grid gap-5 lg:grid-cols-12">
        <TeamTechnicianTrendChart trend={trend} />
        <TechnicianTypeDistribution items={typeDistribution} />
      </section>

      <TechnicianTeamTable
        rows={data.technicians}
        period={period}
        attentionThresholdMinutes={data.attentionThresholdMinutes}
      />

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <CardTitle>Perlu Perhatian</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Tugas aktif yang sudah berjalan lebih dari {attentionLabel}.
            </p>
          </div>
          <Badge
            variant={attentionAssignments.length > 0 ? "destructive" : "muted"}
          >
            {attentionAssignments.length} tugas
          </Badge>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {attentionAssignments.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Tidak ada tugas aktif yang perlu perhatian"
              description={`Belum ada tugas berstatus diambil yang melewati ${attentionLabel}.`}
              className="py-10"
            />
          ) : (
            <ul className="divide-y divide-border">
              {attentionAssignments.map((item) => (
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
                      Teknisi: {item.technicianName}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <AlertCircle className="size-3.5 text-warning" />
                      Aktif {formatPerformanceDuration(item.activeMinutes)}
                    </span>
                    <Badge variant="destructive">
                      Lewat {attentionLabel}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
