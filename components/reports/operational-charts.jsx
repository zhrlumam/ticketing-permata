"use client";

import { useState } from "react";
import { BarChart3, PieChart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const CHART_PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-3)",
  "#0EA5E9",
];

export const TICKET_TYPE_COLORS = {
  INSTALASI: "var(--chart-1)",
  LAPORAN_KHUSUS: "var(--chart-2)",
  MAINTENANCE: "var(--chart-5)",
  PEMELIHARAAN: "var(--chart-4)",
  TERMINASI: "var(--chart-3)",
};

const NUMBER_FORMATTER = new Intl.NumberFormat("id-ID");
const PERCENT_FORMATTER = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 1,
});

export function formatChartNumber(value) {
  return NUMBER_FORMATTER.format(value ?? 0);
}

export function formatChartPercent(value) {
  return `${PERCENT_FORMATTER.format(value ?? 0)}%`;
}

export function ChartCard({
  title,
  description,
  badge,
  icon: Icon = BarChart3,
  className,
  children,
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2 space-y-0">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {badge ? <Badge variant="outline">{badge}</Badge> : null}
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
            <Icon className="size-4" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
        {children}
      </CardContent>
    </Card>
  );
}

export function DonutChart({
  items,
  total,
  unit = "tiket",
  centerLabel = "Total",
  ariaLabel,
}) {
  const safeTotal =
    typeof total === "number"
      ? total
      : items.reduce((sum, item) => sum + (item.value || 0), 0);
  const visibleItems = items.filter((item) => (item.value || 0) > 0);

  const { stops } = visibleItems.reduce(
    (accumulator, item, index) => {
      const start = accumulator.cursor;
      const end = start + ((item.value || 0) / (safeTotal || 1)) * 100;
      const color = item.color || CHART_PALETTE[index % CHART_PALETTE.length];
      return {
        cursor: end,
        stops: [...accumulator.stops, `${color} ${start}% ${end}%`],
      };
    },
    { cursor: 0, stops: [] }
  );
  const background =
    stops.length > 0
      ? `conic-gradient(from -90deg, ${stops.join(", ")})`
      : "var(--muted)";

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(150px,180px)_minmax(0,1fr)] sm:items-center">
      <div className="mx-auto flex flex-col items-center gap-2">
        <div
          className="relative flex size-40 shrink-0 items-center justify-center rounded-full shadow-sm"
          style={{ background }}
          role="img"
          aria-label={
            ariaLabel ||
            `Komposisi data, total ${formatChartNumber(safeTotal)} ${unit}`
          }
        >
          <div className="absolute inset-[22%] flex flex-col items-center justify-center rounded-full bg-card text-center shadow-md ring-1 ring-border/60">
            <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {centerLabel}
            </span>
            <span className="font-stat text-lg font-semibold text-foreground">
              {formatChartNumber(safeTotal)}
            </span>
            <span className="text-[10px] text-muted-foreground">{unit}</span>
          </div>
        </div>
      </div>

      <ul className="min-w-0 divide-y divide-border/60">
        {items.map((item, index) => {
          const value = item.value || 0;
          const share = safeTotal > 0 ? (value / safeTotal) * 100 : 0;
          const color = item.color || CHART_PALETTE[index % CHART_PALETTE.length];
          return (
            <li
              key={item.key ?? item.label}
              className="flex items-center gap-2.5 py-2 first:pt-0 last:pb-0"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground">
                  {item.label}
                </p>
                {item.description ? (
                  <p className="truncate text-[10px] text-muted-foreground">
                    {item.description}
                  </p>
                ) : null}
              </div>
              <div className="shrink-0 text-right">
                <p className="font-stat text-xs font-semibold text-foreground">
                  {formatChartNumber(value)} {item.unit ?? unit}
                </p>
                <p className="font-stat text-[10px] text-muted-foreground">
                  {formatChartPercent(share)}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function HorizontalBarList({
  items,
  unit = "tiket",
  maxItems,
  emptyText = "Belum ada data pada periode ini.",
}) {
  const prepared = (items || [])
    .map((item, index) => ({
      ...item,
      value: item.value ?? 0,
      color: item.color || CHART_PALETTE[index % CHART_PALETTE.length],
    }))
    .filter((item) => item.value > 0);
  const rows =
    typeof maxItems === "number" ? prepared.slice(0, maxItems) : prepared;
  const hiddenCount = prepared.length - rows.length;
  const total = prepared.reduce((sum, item) => sum + item.value, 0);
  const maxValue = Math.max(...rows.map((item) => item.value), 1);

  if (rows.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-muted-foreground">
        {emptyText}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {rows.map((item, index) => {
          const share = total > 0 ? (item.value / total) * 100 : 0;
          return (
            <li key={item.key ?? `${item.label}-${index}`}>
              <div className="flex items-baseline justify-between gap-3">
                <span
                  className="min-w-0 truncate text-xs font-medium text-foreground"
                  title={item.label}
                >
                  {item.label}
                </span>
                <span className="shrink-0 font-stat text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {formatChartNumber(item.value)}
                  </span>{" "}
                  {unit} · {formatChartPercent(share)}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted/70">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max((item.value / maxValue) * 100, 2)}%`,
                    backgroundColor: item.color,
                  }}
                  title={`${item.label}: ${formatChartNumber(item.value)} ${unit} (${formatChartPercent(share)})`}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {hiddenCount > 0 ? (
        <p className="border-t border-border/60 pt-2 text-[10px] text-muted-foreground">
          Menampilkan {rows.length} dari {prepared.length} data teratas.
        </p>
      ) : null}
    </div>
  );
}

export function StackedTrendChart({ trend, series, unit = "tiket" }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const maxTotal = Math.max(...trend.map((day) => day.total || 0), 1);
  const hasData = trend.some((day) => (day.total || 0) > 0);
  const labelStep = Math.max(1, Math.ceil(trend.length / 10));
  const activeDay =
    activeIndex !== null && trend[activeIndex] ? trend[activeIndex] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
        {series.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: item.color }}
            />
            {item.label}
          </span>
        ))}
      </div>

      <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
        {activeDay ? (
          <>
            <span className="font-semibold text-foreground">
              {activeDay.label}
            </span>
            <span className="font-stat">
              {formatChartNumber(activeDay.total)} {unit}
            </span>
            {series
              .filter((item) => (activeDay.byType?.[item.key] || 0) > 0)
              .map((item) => (
                <span key={item.key} className="inline-flex items-center gap-1">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.label} {formatChartNumber(activeDay.byType[item.key])}
                </span>
              ))}
          </>
        ) : (
          <span>
            Arahkan kursor ke batang untuk melihat rincian tiket per hari.
          </span>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        {!hasData ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            Belum ada tiket selesai pada periode ini.
          </p>
        ) : (
          <div
            className="flex items-end gap-1"
            style={{ minWidth: `${Math.max(trend.length * 24, 320)}px` }}
          >
            {trend.map((day, index) => {
              const total = day.total || 0;
              const isActive = activeIndex === index;
              const heightPct =
                total > 0 ? Math.max((total / maxTotal) * 100, 4) : 0;
              const showLabel =
                trend.length <= 14 ||
                index % labelStep === 0 ||
                index === trend.length - 1;

              return (
                <div
                  key={day.key}
                  className="flex min-w-5 flex-1 flex-col items-center gap-1"
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseLeave={() =>
                    setActiveIndex((current) =>
                      current === index ? null : current
                    )
                  }
                  onFocus={() => setActiveIndex(index)}
                  onBlur={() =>
                    setActiveIndex((current) =>
                      current === index ? null : current
                    )
                  }
                  tabIndex={0}
                >
                  <div
                    className={cn(
                      "flex h-32 w-full items-end justify-center rounded-md px-0.5 pb-0.5 transition-colors",
                      isActive ? "bg-brand-soft" : "bg-muted/40"
                    )}
                  >
                    {total > 0 ? (
                      <div
                        className="flex w-full flex-col-reverse overflow-hidden rounded-t-sm"
                        style={{ height: `${heightPct}%` }}
                        title={`${day.label}: ${formatChartNumber(total)} ${unit}`}
                      >
                        {series.map((item) => {
                          const value = day.byType?.[item.key] || 0;
                          if (value <= 0) return null;
                          return (
                            <div
                              key={item.key}
                              style={{
                                height: `${Math.max(
                                  (value / total) * 100,
                                  6
                                )}%`,
                                backgroundColor: item.color,
                              }}
                              title={`${day.label} · ${item.label}: ${formatChartNumber(value)} ${unit}`}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      <div className="size-1 rounded-full bg-border" />
                    )}
                  </div>
                  <span className="min-h-3 text-[10px] font-medium text-muted-foreground">
                    {showLabel ? day.label : ""}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function CompositionDonutCard({
  title,
  description,
  items,
  total,
  unit = "tiket",
  ariaLabel,
  className,
}) {
  return (
    <ChartCard
      title={title}
      description={description}
      badge={`${formatChartNumber(total)} ${unit}`}
      icon={PieChart}
      className={className}
    >
      <DonutChart
        items={items}
        total={total}
        unit={unit}
        ariaLabel={ariaLabel}
      />
    </ChartCard>
  );
}

export function SimpleBarCard({
  title,
  description,
  items,
  total,
  unit = "tiket",
  badge,
  maxItems,
  className,
}) {
  return (
    <ChartCard
      title={title}
      description={description}
      badge={badge ?? `${formatChartNumber(total)} ${unit}`}
      icon={BarChart3}
      className={className}
    >
      <HorizontalBarList items={items} unit={unit} maxItems={maxItems} />
    </ChartCard>
  );
}
