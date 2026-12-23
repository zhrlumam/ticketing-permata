import { BarChart3, PieChart } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

function PerformanceTrendChart({
  trend,
  primaryKey,
  secondaryKey,
  primaryLabel,
  secondaryLabel,
  title,
  subtitle,
  emptyDescription,
}) {
  const hasData = trend.some(
    (item) => item[primaryKey] > 0 || item[secondaryKey] > 0
  );
  const maxValue = hasData
    ? Math.max(
        ...trend.map((item) =>
          Math.max(item[primaryKey], item[secondaryKey])
        ),
        1
      )
    : 1;
  const labelStep = Math.max(1, Math.ceil(trend.length / 12));

  return (
    <Card className="lg:col-span-7">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>{title}</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex size-8 items-center justify-center rounded-xl bg-brand-soft text-primary">
          <BarChart3 className="size-4" />
        </div>
      </CardHeader>

      <CardContent>
        {!hasData ? (
          <EmptyState
            icon={BarChart3}
            title="Belum ada data tren"
            description={emptyDescription}
            className="py-6"
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-primary" />
                {primaryLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-success" />
                {secondaryLabel}
              </span>
            </div>

            <div className="overflow-x-auto pb-1">
              <div
                className="flex items-end gap-1.5"
                style={{ minWidth: `${Math.max(trend.length * 28, 280)}px` }}
              >
                {trend.map((day, index) => {
                  const primaryValue = day[primaryKey];
                  const secondaryValue = day[secondaryKey];
                  const primaryHeight = Math.max(
                    primaryValue > 0 ? 8 : 2,
                    Math.round((primaryValue / maxValue) * 100)
                  );
                  const secondaryHeight = Math.max(
                    secondaryValue > 0 ? 8 : 2,
                    Math.round((secondaryValue / maxValue) * 100)
                  );
                  const showLabel =
                    trend.length <= 14 ||
                    index % labelStep === 0 ||
                    index === trend.length - 1;

                  return (
                    <div
                      key={day.key}
                      className="flex min-w-6 flex-1 flex-col items-center gap-1.5"
                    >
                      <div className="flex h-28 w-full items-end justify-center gap-0.5 rounded-lg bg-muted/40 px-1 pb-1">
                        <div
                          title={`${day.label}: ${primaryValue} ${primaryLabel.toLowerCase()}`}
                          style={{ height: `${primaryHeight}%` }}
                          className={cn(
                            "w-full rounded-t-sm",
                            primaryValue > 0 ? "bg-primary" : "bg-border"
                          )}
                        />
                        <div
                          title={`${day.label}: ${secondaryValue} ${secondaryLabel.toLowerCase()}`}
                          style={{ height: `${secondaryHeight}%` }}
                          className={cn(
                            "w-full rounded-t-sm",
                            secondaryValue > 0 ? "bg-success" : "bg-border/70"
                          )}
                        />
                      </div>
                      <span className="min-h-3 text-[10px] font-medium text-muted-foreground">
                        {showLabel ? day.label : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function TechnicianTicketTrendChart({ trend }) {
  return (
    <PerformanceTrendChart
      trend={trend}
      primaryKey="taken"
      secondaryKey="done"
      primaryLabel="Ditangani"
      secondaryLabel="Selesai"
      title="Tren Tiket"
      subtitle="Tiket ditangani dan diselesaikan per hari"
      emptyDescription="Tren akan tampil setelah Anda menangani atau menyelesaikan tiket."
    />
  );
}

export function GlobalTicketTrendChart({ trend }) {
  return (
    <PerformanceTrendChart
      trend={trend}
      primaryKey="created"
      secondaryKey="completed"
      primaryLabel="Dibuat"
      secondaryLabel="Selesai"
      title="Tren Seluruh Tiket"
      subtitle="Tiket dibuat dan diselesaikan per hari"
      emptyDescription="Tren akan tampil setelah ada tiket yang dibuat atau diselesaikan pada periode ini."
    />
  );
}

export function GlobalTypeDistribution({ items }) {
  return (
    <PerformanceTypeDistribution
      items={items}
      title="Distribusi Jenis Tiket"
      subtitle="Tiket yang dibuat pada periode ini"
      emptyTitle="Belum ada tiket"
      emptyDescription="Distribusi jenis tiket akan tampil setelah ada tiket pada periode ini."
    />
  );
}

export function TeamTechnicianTrendChart({ trend }) {
  return (
    <PerformanceTrendChart
      trend={trend}
      primaryKey="taken"
      secondaryKey="done"
      primaryLabel="Diambil"
      secondaryLabel="Selesai"
      title="Tren Tiket Tim"
      subtitle="Tiket unik yang diambil dan diselesaikan per hari"
      emptyDescription="Tren akan tampil setelah teknisi mengambil atau menyelesaikan tiket."
    />
  );
}

export function HelpdeskTicketTrendChart({ trend }) {
  return (
    <PerformanceTrendChart
      trend={trend}
      primaryKey="created"
      secondaryKey="taken"
      primaryLabel="Dibuat"
      secondaryLabel="Diambil"
      title="Tren Tiket"
      subtitle="Tiket dibuat dan diambil per hari"
      emptyDescription="Tren akan tampil setelah Anda membuat atau mengambil tiket."
    />
  );
}

function PerformanceTypeDistribution({
  items,
  title,
  subtitle,
  emptyTitle,
  emptyDescription,
  unit = "tiket",
}) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const maxCount = Math.max(...items.map((item) => item.count), 1);

  return (
    <Card className="lg:col-span-5">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>{title}</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex size-8 items-center justify-center rounded-xl bg-purple-soft text-purple">
          <PieChart className="size-4" />
        </div>
      </CardHeader>

      <CardContent>
        {total === 0 ? (
          <EmptyState
            icon={PieChart}
            title={emptyTitle}
            description={emptyDescription}
            className="py-6"
          />
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.type} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    {item.label}
                  </span>
                  <span className="font-stat font-semibold text-foreground">
                    {item.count}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: `${Math.round((item.count / maxCount) * 100)}%`,
                    }}
                  />
                </div>
              </li>
            ))}
            <li className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
              <span className="text-muted-foreground">Total</span>
              <span className="font-stat font-semibold text-foreground">
                {total} {unit}
              </span>
            </li>
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function TechnicianTypeDistribution({ items }) {
  return (
    <PerformanceTypeDistribution
      items={items}
      title="Distribusi Jenis"
      subtitle="Tiket selesai pada periode ini"
      emptyTitle="Belum ada tiket selesai"
      emptyDescription="Distribusi jenis tiket akan tampil setelah ada pekerjaan yang selesai."
    />
  );
}

export function HelpdeskTypeDistribution({ items }) {
  return (
    <PerformanceTypeDistribution
      items={items}
      title="Distribusi Jenis"
      subtitle="Tiket yang Anda buat pada periode ini"
      emptyTitle="Belum ada tiket dibuat"
      emptyDescription="Distribusi jenis tiket akan tampil setelah Anda membuat tiket."
    />
  );
}

export function NocTicketTrendChart({ trend }) {
  return (
    <PerformanceTrendChart
      trend={trend}
      primaryKey="ticketsTaken"
      secondaryKey="ticketsCompleted"
      primaryLabel="Ditangani"
      secondaryLabel="Selesai"
      title="Tren Tiket NOC"
      subtitle="Tiket ditangani dan diselesaikan tim NOC per hari"
      emptyDescription="Tren akan tampil setelah tim NOC menangani atau menyelesaikan tiket pada periode ini."
    />
  );
}

export function NocTicketTypeDistribution({ items }) {
  return (
    <PerformanceTypeDistribution
      items={items}
      title="Distribusi Jenis Tiket NOC"
      subtitle="Tiket yang ditangani NOC pada periode ini"
      emptyTitle="Belum ada tiket NOC"
      emptyDescription="Distribusi jenis tiket akan tampil setelah NOC menangani tiket."
    />
  );
}

export function NocTeamTrendChart({ trend }) {
  return (
    <PerformanceTrendChart
      trend={trend}
      primaryKey="activities"
      secondaryKey="works"
      primaryLabel="Kegiatan"
      secondaryLabel="Pekerjaan"
      title="Tren Aktivitas"
      subtitle="Kegiatan dan pekerjaan yang dicatat tim NOC per hari"
      emptyDescription="Tren akan tampil setelah tim NOC mengisi kegiatan dan pekerjaan di Aktivitas."
    />
  );
}

export function NocStatusDistribution({ items }) {
  return (
    <PerformanceTypeDistribution
      items={items}
      title="Status Kegiatan"
      subtitle="Jumlah kegiatan NOC berdasarkan status pada periode ini"
      emptyTitle="Belum ada kegiatan NOC"
      emptyDescription="Status kegiatan akan tampil setelah tim NOC mengisi Aktivitas."
      unit="kegiatan"
    />
  );
}
