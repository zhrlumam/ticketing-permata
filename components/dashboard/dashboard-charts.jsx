import { BarChart3, PieChart } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const TYPE_COLOR_MAP = {
  LAPORAN_KHUSUS: "bg-primary",
  INSTALASI: "bg-purple-light",
  MAINTENANCE: "bg-warning",
  PEMELIHARAAN: "bg-info",
  TERMINASI: "bg-success",
};

/**
 * Grafik batang periode 7 hari terakhir berbasis data aktual PostgreSQL.
 */
export function TicketPeriodChart({ ticketTrend, totalTickets }) {
  const hasAnyPeriodData =
    Array.isArray(ticketTrend) &&
    ticketTrend.some((item) => item.total > 0) &&
    totalTickets > 0;

  const maxCount = hasAnyPeriodData
    ? Math.max(...ticketTrend.map((d) => d.total), 1)
    : 1;

  return (
    <Card className="lg:col-span-7">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Tren 7 Hari</CardTitle>
          <p className="text-xs text-muted-foreground">Tiket masuk &amp; selesai</p>
        </div>
        <div className="flex size-8 items-center justify-center rounded-xl bg-brand-soft text-primary">
          <BarChart3 className="size-4" />
        </div>
      </CardHeader>

      <CardContent>
        {!hasAnyPeriodData ? (
          <EmptyState
            icon={BarChart3}
            title="Belum ada data tren"
            description="Statistik harian akan tampil setelah tiket mulai tercatat."
            className="py-6"
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-primary" />
                Total
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-success" />
                Selesai
              </span>
            </div>

            <div className="grid h-40 grid-cols-7 items-end gap-1.5 pt-2 sm:gap-3">
              {ticketTrend.map((day) => {
                const totalHeightPct = Math.max(
                  day.total > 0 ? 10 : 4,
                  Math.round((day.total / maxCount) * 100)
                );
                const doneHeightPct =
                  day.done > 0
                    ? Math.max(8, Math.round((day.done / maxCount) * 100))
                    : 0;

                return (
                  <div
                    key={day.key}
                    className="flex h-full flex-col items-center justify-end gap-1.5"
                  >
                    <span className="font-stat text-[11px] font-semibold text-foreground">
                      {day.total}
                    </span>
                    <div className="flex h-24 w-full max-w-10 items-end justify-center gap-1 rounded-xl bg-muted/50 px-1 pb-1 sm:px-1.5">
                      <div
                        title={`${day.label}: ${day.total} total`}
                        style={{ height: `${totalHeightPct}%` }}
                        className={cn(
                          "w-full rounded-t-md transition-all",
                          day.total > 0 ? "bg-primary" : "bg-border"
                        )}
                      />
                      {doneHeightPct > 0 ? (
                        <div
                          title={`${day.label}: ${day.done} selesai`}
                          style={{ height: `${doneHeightPct}%` }}
                          className="w-full rounded-t-md bg-success transition-all"
                        />
                      ) : null}
                    </div>
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Distribusi tiket berdasarkan 4 jenis resmi perusahaan.
 */
export function TicketTypeDistributionCard({ ticketByType, totalTickets }) {
  const hasData =
    Array.isArray(ticketByType) &&
    totalTickets > 0 &&
    ticketByType.some((item) => item.count > 0);

  return (
    <Card className="lg:col-span-5">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Jenis Tiket</CardTitle>
          <p className="text-xs text-muted-foreground">Proporsi per kategori</p>
        </div>
        <div className="flex size-8 items-center justify-center rounded-xl bg-purple-soft text-purple">
          <PieChart className="size-4" />
        </div>
      </CardHeader>

      <CardContent>
        {!hasData ? (
          <EmptyState
            icon={PieChart}
            title="Distribusi masih kosong"
            description="Proporsi jenis tiket akan tampil saat tiket pertama dibuat."
            className="py-6"
          />
        ) : (
          <div className="space-y-3.5">
            {ticketByType.map((item) => {
              const pct =
                totalTickets > 0
                  ? Math.round((item.count / totalTickets) * 100)
                  : 0;
              const barColor = TYPE_COLOR_MAP[item.type] || "bg-primary";

              return (
                <div key={item.type} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      {item.label}
                    </span>
                    <span className="font-stat font-medium text-muted-foreground">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      style={{ width: `${pct}%` }}
                      className={cn("h-full rounded-full transition-all", barColor)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
