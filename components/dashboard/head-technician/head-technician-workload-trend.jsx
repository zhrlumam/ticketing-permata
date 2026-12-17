import { BarChart3 } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Grafik batang tren beban teknisi (7 hari terakhir) untuk
 * dashboard Kepala Teknisi. Setiap kolom: jumlah penugasan
 * aktif (DITUGASKAN/DIAMBIL) yang mulai sebelum akhir hari itu.
 */
export function HeadTechnicianWorkloadTrend({ trend }) {
  const hasAnyPeriodData =
    Array.isArray(trend) && trend.some((item) => item.active > 0);

  const maxActive = hasAnyPeriodData
    ? Math.max(...trend.map((item) => item.active), 1)
    : 1;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Tren Beban Teknisi</CardTitle>
          <p className="text-xs text-muted-foreground">
            Penugasan aktif berdasarkan hari · 7 hari terakhir
          </p>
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
            description="Tren beban teknisi akan tampil setelah penugasan aktif tercatat."
            className="py-6"
          />
        ) : (
          <div className="space-y-4">
            <div className="grid h-40 grid-cols-7 items-end gap-1.5 pt-2 sm:gap-3">
              {trend.map((day) => {
                const heightPct = Math.max(
                  4,
                  Math.round((day.active / maxActive) * 100)
                );

                return (
                  <div
                    key={day.key}
                    className="flex h-full flex-col items-center justify-end gap-1.5"
                  >
                    <span className="font-stat text-[11px] font-semibold text-foreground">
                      {day.active}
                    </span>
                    <div className="flex h-24 w-full max-w-10 items-end justify-center gap-1 rounded-xl bg-muted/50 px-1 pb-1 sm:px-1.5">
                      <div
                        title={`${day.label}: ${day.active} penugasan aktif`}
                        style={{ height: `${heightPct}%` }}
                        className={cn(
                          "w-full rounded-t-md transition-all",
                          day.active > 0 ? "bg-primary" : "bg-border"
                        )}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Beban dihitung dari penugasan aktif (DITUGASKAN/DIAMBIL)
              yang mulai sebelum akhir hari masing-masing.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
