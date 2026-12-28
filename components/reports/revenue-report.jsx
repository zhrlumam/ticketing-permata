"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  Download,
  FileUp,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  buildPaymentReminderMessage,
  buildWhatsappUrl,
  resolveWhatsappContact,
} from "@/lib/phone";
import {
  EntriesSelector,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const NUMBER_FORMATTER = new Intl.NumberFormat("id-ID");
const RUPIAH_FORMATTER = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const PERCENT_FORMATTER = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-3)",
  "#0EA5E9",
];

function formatCompactRupiah(value) {
  const num = Number(value) || 0;
  if (num >= 1_000_000_000) {
    return `${NUMBER_FORMATTER.format(Number((num / 1_000_000_000).toFixed(2)))} M`;
  }
  if (num >= 1_000_000) {
    return `${NUMBER_FORMATTER.format(Number((num / 1_000_000).toFixed(1)))} jt`;
  }
  if (num >= 1_000) {
    return `${NUMBER_FORMATTER.format(Math.round(num / 1_000))} rb`;
  }
  return NUMBER_FORMATTER.format(num);
}

function formatShortPeriod(periodKey, fallbackLabel) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(periodKey || ""));
  if (!match) return fallbackLabel || "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function formatNumber(value) {
  return NUMBER_FORMATTER.format(value ?? 0);
}

function formatRupiah(value) {
  return RUPIAH_FORMATTER.format(value ?? 0);
}

function formatPercent(value) {
  return `${PERCENT_FORMATTER.format(value ?? 0)}%`;
}

function WhatsAppIcon({ className }) {
  return (
    <svg
      viewBox="0 0 448 512"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
    </svg>
  );
}

function buildDonutSegments(rows, maxSegments = 6) {
  const top = rows.slice(0, maxSegments);
  const rest = rows.slice(maxSegments);
  const segments = top.map((row, index) => ({
    name: row.name,
    total: row.total,
    share: row.share ?? 0,
    color: CHART_COLORS[index % CHART_COLORS.length],
  }));
  if (rest.length > 0) {
    segments.push({
      name: `Lainnya (${rest.length} reseller)`,
      total: rest.reduce((sum, row) => sum + row.total, 0),
      share: rest.reduce((sum, row) => sum + (row.share ?? 0), 0),
      color: "#94A3B8",
    });
  }
  return segments;
}

function ResellerBarChart({ rows, total }) {
  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center sm:px-5">
        <Store className="size-8 text-muted-foreground/70" />
        <p className="text-xs text-muted-foreground">
          Belum ada data omset pada periode ini.
        </p>
      </div>
    );
  }

  const max = rows[0]?.total || 0;
  const segments = buildDonutSegments(rows);
  const totalValue = rows.reduce((sum, row) => sum + row.total, 0) || 1;
  const { stops } = segments.reduce(
    (accumulator, segment) => {
      const start = accumulator.cursor;
      const end = start + (segment.total / totalValue) * 100;
      return {
        cursor: end,
        stops: [
          ...accumulator.stops,
          `${segment.color} ${start}% ${end}%`,
        ],
      };
    },
    { cursor: 0, stops: [] }
  );
  const donutBackground = stops.length
    ? `conic-gradient(from -90deg, ${stops.join(", ")})`
    : "var(--muted)";

  return (
    <div className="grid gap-5 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(190px,230px)_minmax(0,1fr)] lg:gap-7">
      <div className="flex flex-col items-center gap-4">
        <div
          className="relative size-40 shrink-0 rounded-full shadow-sm"
          style={{ background: donutBackground }}
          role="img"
          aria-label={`Komposisi omset per reseller, total ${formatRupiah(total)}`}
        >
          <div className="absolute inset-[22%] flex flex-col items-center justify-center rounded-full bg-card text-center shadow-md ring-1 ring-border/60">
            <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Total
            </span>
            <span className="font-stat text-sm font-semibold text-foreground">
              {formatCompactRupiah(total)}
            </span>
          </div>
        </div>
        <ul className="w-full space-y-1.5">
          {segments.map((segment) => (
            <li
              key={segment.name}
              className="flex items-center gap-2 text-[11px]"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: segment.color }}
              />
              <span
                className="min-w-0 flex-1 truncate text-muted-foreground"
                title={segment.name}
              >
                {segment.name}
              </span>
              <span className="font-stat shrink-0 font-medium text-foreground">
                {formatPercent(segment.share)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="min-w-0 space-y-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
          <span>Peringkat Reseller</span>
          <span>Omset · Pelanggan</span>
        </div>
        <ul className="max-h-[360px] space-y-3 overflow-y-auto pr-1">
          {rows.map((row, index) => (
            <li key={row.name}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-stat flex size-5 shrink-0 items-center justify-center rounded-md bg-muted/70 text-[10px] font-semibold text-muted-foreground">
                    {index + 1}
                  </span>
                  <span
                    className="truncate text-xs font-semibold text-foreground"
                    title={row.name}
                  >
                    {row.name}
                  </span>
                </span>
                <span className="shrink-0 font-stat text-xs text-muted-foreground">
                  {formatNumber(row.count)} pelanggan · {formatPercent(row.share ?? 0)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-3 pl-7">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted/60">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width:
                        row.total > 0 && max > 0
                          ? `${Math.max((row.total / max) * 100, 2)}%`
                          : "0%",
                      backgroundColor:
                        CHART_COLORS[index % CHART_COLORS.length],
                    }}
                  />
                </div>
                <span className="w-32 shrink-0 text-right font-stat text-xs font-semibold text-foreground sm:w-40">
                  {formatRupiah(row.total)}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border pt-3 text-xs text-muted-foreground">
          <span>Total {formatRupiah(total)}</span>
          <span>{rows.length} reseller</span>
        </div>
      </div>
    </div>
  );
}

function TrendChart({ trend }) {
  const [activeIndex, setActiveIndex] = useState(null);

  if (trend.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center sm:px-5">
        <CalendarRange className="size-8 text-muted-foreground/70" />
        <p className="text-xs text-muted-foreground">Belum ada riwayat omset.</p>
      </div>
    );
  }

  const width = 640;
  const height = 250;
  const padding = { top: 58, right: 20, bottom: 38, left: 58 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(...trend.map((item) => item.totalAmount), 0);
  const niceMax = maxValue > 0 ? maxValue * 1.15 : 1;
  const gridLines = [0, 0.25, 0.5, 0.75, 1];
  const bottomY = padding.top + plotHeight;
  const points = trend.map((item, index) => {
    const x =
      trend.length === 1
        ? padding.left + plotWidth / 2
        : padding.left + (index / (trend.length - 1)) * plotWidth;
    const y = bottomY - (item.totalAmount / niceMax) * plotHeight;
    return { ...item, x, y };
  });
  const buildSmoothPath = (list) => {
    if (list.length === 0) return "";
    let path = `M ${list[0].x} ${list[0].y}`;
    for (let index = 1; index < list.length; index += 1) {
      const previous = list[index - 1];
      const current = list[index];
      const controlX = (previous.x + current.x) / 2;
      path += ` C ${controlX} ${previous.y}, ${controlX} ${current.y}, ${current.x} ${current.y}`;
    }
    return path;
  };
  const linePath = buildSmoothPath(points);
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${bottomY} L ${points[0].x} ${bottomY} Z`
      : "";
  const labelStep = Math.max(1, Math.ceil(points.length / 7));
  const activePoint = activeIndex !== null ? points[activeIndex] : null;

  return (
    <div className="relative px-2 pb-2 pt-1 sm:px-3 sm:pb-3">
      {activePoint ? (
        <div
          className="pointer-events-none absolute z-10 min-w-36 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-left text-[11px] text-white shadow-xl"
          style={{
            left: `${(activePoint.x / width) * 100}%`,
            top: `${(activePoint.y / height) * 100}%`,
            transform: "translate(-50%, calc(-100% - 12px))",
          }}
        >
          <p className="font-semibold">{activePoint.periodLabel}</p>
          <p className="font-stat mt-0.5 text-white/80">
            {formatRupiah(activePoint.totalAmount)}
          </p>
          <p className="text-white/60">
            {formatNumber(activePoint.entryCount)} pelanggan
          </p>
        </div>
      ) : null}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Grafik tren omset per periode"
      >
        <defs>
          <linearGradient id="revenueTrendArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.3" />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gridLines.map((ratio) => {
          const y = bottomY - ratio * plotHeight;
          return (
            <g key={ratio}>
              <line
                x1={padding.left}
                x2={padding.left + plotWidth}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeWidth="1"
                strokeDasharray={ratio === 0 ? undefined : "4 4"}
              />
              <text
                x={padding.left - 10}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="var(--muted-foreground)"
              >
                {formatCompactRupiah(niceMax * ratio)}
              </text>
            </g>
          );
        })}

        {areaPath ? <path d={areaPath} fill="url(#revenueTrendArea)" /> : null}
        {linePath ? (
          <path
            d={linePath}
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {points.map((point, index) => {
          const isActive = activeIndex === index;
          const isLast = index === points.length - 1;
          return (
            <g
              key={point.periodKey}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onTouchStart={() => setActiveIndex(index)}
            >
              {isActive ? (
                <line
                  x1={point.x}
                  x2={point.x}
                  y1={padding.top}
                  y2={bottomY}
                  stroke="var(--chart-1)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                  opacity="0.5"
                />
              ) : null}
              <circle
                cx={point.x}
                cy={point.y}
                r="20"
                fill="transparent"
                className="cursor-pointer"
              />
              <circle
                cx={point.x}
                cy={point.y}
                r={isActive ? 6 : isLast ? 4.5 : 3.5}
                fill="var(--chart-1)"
                stroke="var(--card)"
                strokeWidth="2"
                className="transition-all duration-150"
              />
              {index % labelStep === 0 || isLast ? (
                <text
                  x={point.x}
                  y={height - 14}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={isLast ? "600" : "400"}
                  fill="var(--muted-foreground)"
                >
                  {formatShortPeriod(point.periodKey, point.periodLabel)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DeltaCell({ row }) {
  if (row.deltaAmount === null || row.deltaAmount === undefined) {
    return <span className="text-muted-foreground">—</span>;
  }
  const up = row.deltaAmount >= 0;
  return (
    <span
      className={cn(
        "font-stat text-xs font-semibold",
        up ? "text-success" : "text-warning"
      )}
    >
      {up ? "+" : "−"}
      {formatRupiah(Math.abs(row.deltaAmount))}
      {row.deltaPercent !== null && row.deltaPercent !== undefined ? (
        <span className="ml-1 font-normal text-muted-foreground">
          ({up ? "+" : "−"}
          {formatPercent(Math.abs(row.deltaPercent))})
        </span>
      ) : null}
    </span>
  );
}

function BreakdownTable({ title, description, rows, badge, showDelta = false }) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const hasDelta = showDelta && rows.some((row) => row.deltaAmount != null);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle>{title}</CardTitle>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {badge ? <Badge variant="outline">{badge}</Badge> : null}
      </CardHeader>
      <CardContent className="p-0">
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">No</TableHead>
                <TableHead>{title.replace("Rekap per ", "")}</TableHead>
                <TableHead className="text-right">Pelanggan</TableHead>
                <TableHead className="text-right">Omset</TableHead>
                <TableHead className="text-right">Kontribusi</TableHead>
                <TableHead className="text-right">Rata-rata</TableHead>
                {hasDelta ? (
                  <TableHead className="text-right">Δ vs Sebelumnya</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={hasDelta ? 7 : 6} className="py-8 text-center text-xs text-muted-foreground">
                    Belum ada data.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, index) => (
                  <TableRow key={row.name}>
                    <TableCell className="font-stat text-xs text-muted-foreground">
                      {index + 1}
                    </TableCell>
                    <TableCell className="text-xs text-foreground">
                      <div className="max-w-[260px]">
                        <span className="block truncate" title={row.name}>
                          {row.name}
                        </span>
                        {total > 0 && row.total > 0 ? (
                          <div className="mt-1 h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-muted/70">
                            <div
                              className="h-full rounded-full bg-chart-1"
                              style={{
                                width: `${Math.max((row.total / total) * 100, 2)}%`,
                              }}
                            />
                          </div>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-stat text-xs">
                      {formatNumber(row.count)}
                    </TableCell>
                    <TableCell className="text-right font-stat text-xs font-semibold">
                      {formatRupiah(row.total)}
                    </TableCell>
                    <TableCell className="text-right font-stat text-xs text-muted-foreground">
                      {total > 0 ? formatPercent((row.total / total) * 100) : "0,00%"}
                    </TableCell>
                    <TableCell className="text-right font-stat text-xs text-muted-foreground">
                      {row.count > 0 ? formatRupiah(Math.round(row.total / row.count)) : "—"}
                    </TableCell>
                    {hasDelta ? (
                      <TableCell className="text-right">
                        <DeltaCell row={row} />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))
              )}
              {rows.length > 0 ? (
                <TableRow className="bg-muted/40 font-semibold hover:bg-muted/40">
                  <TableCell />
                  <TableCell className="text-xs">Total</TableCell>
                  <TableCell className="text-right font-stat text-xs">
                    {formatNumber(rows.reduce((sum, row) => sum + row.count, 0))}
                  </TableCell>
                  <TableCell className="text-right font-stat text-xs">
                    {formatRupiah(total)}
                  </TableCell>
                  <TableCell className="text-right font-stat text-xs text-muted-foreground">
                    100,00%
                  </TableCell>
                  <TableCell />
                  {hasDelta ? <TableCell /> : null}
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>

        <div className="divide-y divide-border md:hidden">
          {rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              Belum ada data.
            </p>
          ) : (
            rows.map((row, index) => (
              <div key={row.name} className="space-y-2 p-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold text-foreground">
                    <span className="font-stat mr-1.5 text-muted-foreground">
                      {index + 1}.
                    </span>
                    {row.name}
                  </p>
                  <span className="font-stat shrink-0 font-semibold text-foreground">
                    {formatRupiah(row.total)}
                  </span>
                </div>
                {total > 0 && row.total > 0 ? (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/70">
                    <div
                      className="h-full rounded-full bg-chart-1"
                      style={{
                        width: `${Math.max((row.total / total) * 100, 2)}%`,
                      }}
                    />
                  </div>
                ) : null}
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Pelanggan</dt>
                    <dd className="font-stat">{formatNumber(row.count)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Kontribusi</dt>
                    <dd className="font-stat">
                      {total > 0
                        ? formatPercent((row.total / total) * 100)
                        : "0,00%"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Rata-rata</dt>
                    <dd className="font-stat">
                      {row.count > 0
                        ? formatRupiah(Math.round(row.total / row.count))
                        : "—"}
                    </dd>
                  </div>
                  {hasDelta ? (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Δ</dt>
                      <dd>
                        <DeltaCell row={row} />
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            ))
          )}
          {rows.length > 0 ? (
            <div className="flex items-center justify-between gap-2 bg-muted/40 p-4 text-xs font-semibold">
              <span>Total</span>
              <span className="font-stat">{formatRupiah(total)}</span>
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function UploadOmsetCard({ canUpload, defaultPeriod, periodOptions = [] }) {
  const router = useRouter();
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [period, setPeriod] = useState(defaultPeriod || "");
  const [lastDefaultPeriod, setLastDefaultPeriod] = useState(defaultPeriod);
  const [status, setStatus] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  if (defaultPeriod !== lastDefaultPeriod) {
    setLastDefaultPeriod(defaultPeriod);
    setPeriod(defaultPeriod || "");
  }

  if (!canUpload) return null;

  const selectedPeriodOption = periodOptions.find(
    (option) => option.value === period
  );
  const hasDataForPeriod = Boolean(selectedPeriodOption);
  const selectedPeriodLabel = selectedPeriodOption?.label || "Periode Ini";

  function handleSubmit(event) {
    event.preventDefault();
    if (!file) {
      setStatus({ type: "error", message: "Pilih file Excel omset dulu." });
      return;
    }
    if (!period) {
      setStatus({ type: "error", message: "Pilih periode omset dulu." });
      return;
    }
    if (hasDataForPeriod) {
      setConfirmReplaceOpen(true);
      return;
    }
    doUpload();
  }

  async function doUpload() {
    setIsUploading(true);
    setStatus({ type: "loading", message: "Memproses file..." });
    try {
      const formData = new FormData();
      formData.set("file", file);
      const response = await fetch(
        `/api/reports/revenue/import?period=${encodeURIComponent(period)}`,
        { method: "POST", body: formData }
      );
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.success) {
        setStatus({
          type: "error",
          message: payload?.message || "Upload omset gagal.",
        });
        return;
      }

      const data = payload.data;
      const issues = (data.rows || []).filter((row) => row.messages?.length > 0);
      setStatus({
        type: "success",
        message: payload.message,
        summary: data.summary,
        issues: issues.slice(0, 10),
        issueCount: issues.length,
      });
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      router.push(
        `/dashboard/reports/revenue?period=${encodeURIComponent(period)}`
      );
    } catch {
      setStatus({ type: "error", message: "Upload omset gagal. Periksa koneksi lalu coba lagi." });
    } finally {
      setIsUploading(false);
    }
  }

  const inputClass =
    "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10";

  function formatFileSize(bytes) {
    if (!bytes) return "0 KB";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  }

  function clearSelectedFile() {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Upload Omset dari Billing</CardTitle>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Export Excel pelanggan yang <strong>sudah membayar</strong> dari billing
          (kolom Name, Username, Reseller, Paket, Harga Jual, Area), lalu upload
          per periode operasional. Baris total otomatis dibuang; username
          duplikat tetap dihitung tetapi ditandai.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-row sm:flex-wrap sm:items-end sm:gap-3">
          <div className="col-span-2 w-full space-y-1.5 sm:w-52 sm:shrink-0">
            <label htmlFor="revenue-period-upload" className="block text-[11px] font-semibold">
              Periode Omset
            </label>
            <input
              id="revenue-period-upload"
              type="month"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className={inputClass}
            />
          </div>
          <div className="col-span-2 w-full min-w-0 flex-1 space-y-1.5 sm:max-w-md">
            <span className="block text-[11px] font-semibold">
              File Excel (.xlsx)
            </span>
            <input
              id="revenue-file"
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              className="hidden"
            />
            <div className="flex min-h-11 items-center gap-2 sm:min-h-0">
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  buttonVariants({ variant: "outline", size: "default" }),
                  "h-11 shrink-0 gap-2 px-4 sm:h-10"
                )}
              >
                <FileUp className="size-4" />
                {file ? "Ganti File" : "Pilih File"}
              </button>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-xs",
                  file ? "font-medium text-foreground" : "text-muted-foreground"
                )}
                title={file ? file.name : undefined}
              >
                {file
                  ? `${file.name} · ${formatFileSize(file.size)}`
                  : "Belum ada file dipilih"}
              </span>
              {file ? (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={clearSelectedFile}
                  aria-label="Hapus file terpilih"
                  title="Hapus file terpilih"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </div>
          </div>
          <button
            type="submit"
            disabled={isUploading}
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "col-span-2 h-11 w-full shrink-0 gap-2 px-4 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10 sm:w-auto"
            )}
          >
            <Upload className="size-4" />
            {isUploading ? "Memproses..." : "Upload Omset"}
          </button>
        </form>

        {status ? (
          <div
            className={cn(
              "space-y-2 rounded-xl border p-3 text-xs",
              status.type === "error"
                ? "border-warning/40 bg-warning-soft text-warning"
                : "border-success/40 bg-success-soft text-success"
            )}
            role={status.type === "error" ? "alert" : "status"}
          >
            <p className="font-medium">{status.message}</p>
            {status.summary ? (
              <p className="text-muted-foreground">
                Terimport {formatNumber(status.summary.imported)} pelanggan ·{" "}
                {formatNumber(status.summary.errors)} error ·{" "}
                {formatNumber(status.summary.duplicates)} baris dobel tercatat
                (pelanggan bayar dobel, tetap dihitung) ·{" "}
                {formatNumber(status.summary.skippedFooter)} baris total dibuang
                {status.summary.duplicateUsernames?.length > 0
                  ? ` · Username dobel: ${status.summary.duplicateUsernames.join(", ")}`
                  : ""}
                {status.summary.unknownResellers?.length > 0
                  ? ` · Reseller belum di master: ${status.summary.unknownResellers.join(", ")}`
                  : ""}
              </p>
            ) : null}
            {status.issues?.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {status.issues.map((row) => (
                  <li key={row.rowNumber}>
                    Baris {row.rowNumber} ({row.customerName || "-"}):{" "}
                    {row.messages.join(" ")}
                  </li>
                ))}
                {status.issueCount > status.issues.length ? (
                  <li>dan {status.issueCount - status.issues.length} baris bermasalah lainnya…</li>
                ) : null}
              </ul>
            ) : null}
          </div>
        ) : null}
      </CardContent>
      <ConfirmDialog
        open={confirmReplaceOpen}
        onOpenChange={setConfirmReplaceOpen}
        title={`Ganti Data ${selectedPeriodLabel}?`}
        description={`Periode ${selectedPeriodLabel} sudah ada data omset. Upload akan menggantikan data periode tersebut secara permanen.`}
        confirmLabel="Ya, Ganti Data"
        cancelLabel="Batal"
        variant="warning"
        onConfirm={() => {
          setConfirmReplaceOpen(false);
          doUpload();
        }}
      />
    </Card>
  );
}

function filterRowsByQuery(rows, query, fields) {
  const needle = query.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((row) =>
    fields
      .map((field) => row[field])
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(needle)
  );
}

function paginateRows(rows, page, limit) {
  const totalPages = Math.max(1, Math.ceil(rows.length / limit));
  const effectivePage = Math.min(page, totalPages);
  const visible = rows.slice((effectivePage - 1) * limit, effectivePage * limit);
  return { visible, totalPages, effectivePage };
}

function TableToolbar({ limit, onLimitChange, query, onQueryChange, placeholder, ariaLabel }) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-border bg-muted/25 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
      <EntriesSelector
        value={limit}
        onChange={(value) => onLimitChange(value)}
      />
      <div className="flex min-w-0 items-center gap-2 sm:col-span-1">
        <span className="hidden text-sm text-muted-foreground sm:inline">
          Search:
        </span>
        <SearchInput
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onClear={() => onQueryChange("")}
          placeholder={placeholder}
          ariaLabel={ariaLabel}
          className="min-w-0 flex-1 sm:w-72 sm:flex-none"
        />
      </div>
    </div>
  );
}

const REVENUE_SEARCH_FIELDS = [
  "customerName",
  "username",
  "resellerName",
  "packageName",
  "areaCode",
  "phone",
];

function RevenueEntriesTable({ entries, periodLabel }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const filtered = filterRowsByQuery(entries, query, REVENUE_SEARCH_FIELDS);
  const { visible, totalPages, effectivePage } = paginateRows(filtered, page, limit);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle>Detail Pelanggan Membayar</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Seluruh pelanggan yang membayar pada {periodLabel}, sesuai file
            billing yang di-upload.
          </p>
        </div>
        <Badge variant="outline">
          {formatNumber(entries.length)} pelanggan
        </Badge>
      </CardHeader>

      <TableToolbar
        limit={limit}
        onLimitChange={(value) => {
          setLimit(value);
          setPage(1);
        }}
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          setPage(1);
        }}
        placeholder="Cari nama, username, reseller, atau area..."
        ariaLabel="Cari pelanggan membayar"
      />

      <CardContent className="p-0">
        {filtered.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground sm:px-5">
            {entries.length === 0
              ? "Belum ada data pelanggan pada periode ini."
              : "Tidak ada pelanggan yang cocok dengan pencarian."}
          </p>
        ) : (
          <>
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">No</TableHead>
                  <TableHead>Nama Pelanggan</TableHead>
                  <TableHead>Username</TableHead>
                  <TableHead>Reseller</TableHead>
                  <TableHead>Paket</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead className="text-right">Harga Jual</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((entry, index) => (
                  <TableRow key={`${entry.rowNumber}-${index}`}>
                    <TableCell className="font-stat text-xs text-muted-foreground">
                      {(effectivePage - 1) * limit + index + 1}
                    </TableCell>
                    <TableCell className="text-xs text-foreground">
                      {entry.customerName}
                      {entry.isDuplicateUsername ? (
                        <Badge variant="outline" className="ml-2">
                          Dobel
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-stat text-xs text-muted-foreground">
                      {entry.username || "-"}
                    </TableCell>
                    <TableCell className="text-xs text-foreground">
                      {entry.resellerName}
                    </TableCell>
                    <TableCell className="text-xs text-foreground">
                      {entry.packageName || "-"}
                    </TableCell>
                    <TableCell className="text-xs text-foreground">
                      {entry.areaCode || "Tanpa Data"}
                    </TableCell>
                    <TableCell className="text-right font-stat text-xs font-semibold">
                      {formatRupiah(entry.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="divide-y divide-border md:hidden">
            {visible.map((entry, index) => (
              <div
                key={`${entry.rowNumber}-${index}`}
                className="space-y-1.5 p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold text-foreground">
                    {entry.customerName}
                    {entry.isDuplicateUsername ? (
                      <Badge variant="outline" className="ml-2 align-middle">
                        Dobel
                      </Badge>
                    ) : null}
                  </p>
                  <span className="font-stat shrink-0 font-semibold text-foreground">
                    {formatRupiah(entry.amount)}
                  </span>
                </div>
                <p className="font-stat text-muted-foreground">
                  {entry.username || "-"}
                </p>
                <div className="flex flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                  <span>{entry.resellerName}</span>
                  <span>·</span>
                  <span>{entry.packageName || "-"}</span>
                  <span>·</span>
                  <span>{entry.areaCode || "Tanpa Data"}</span>
                </div>
              </div>
            ))}
          </div>
          </>
        )}
        <Pagination
          page={effectivePage}
          totalPages={totalPages}
          totalItems={filtered.length}
          currentCount={visible.length}
          limit={limit}
          itemLabel="pelanggan"
          onPageChange={setPage}
        />
      </CardContent>
    </Card>
  );
}

function WhatsappReminderDialog({ customer, message, onMessageChange, onOpenChange }) {
  const contact = customer ? resolveWhatsappContact(customer.phone) : null;

  function handleSend() {
    if (!customer || !contact || contact.status !== "valid") return;
    const text = message.trim();
    if (!text) return;
    window.open(buildWhatsappUrl(contact.normalized, text), "_blank", "noopener,noreferrer");
    onOpenChange(false);
  }

  return (
    <Dialog open={Boolean(customer)} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-lg">
        <DialogHeader>
          <DialogTitle>Tagih via WhatsApp</DialogTitle>
          <DialogDescription>
            {customer
              ? `${customer.customerName} · ${contact?.phone || "Nomor WhatsApp belum terisi"}`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <label htmlFor="whatsapp-reminder-message" className="block text-[11px] font-semibold">
            Pesan (dapat diedit sebelum dikirim)
          </label>
          <textarea
            id="whatsapp-reminder-message"
            value={message}
            onChange={(event) => onMessageChange(event.target.value)}
            rows={6}
            className="w-full rounded-xl border border-input bg-card px-3 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/15"
          />
          {!message.trim() ? (
            <p role="alert" className="text-xs text-danger">
              Pesan tidak boleh kosong.
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            type="button"
            onClick={handleSend}
            disabled={contact?.status !== "valid" || !message.trim()}
          >
            <WhatsAppIcon className="size-4 shrink-0" />
            Kirim via WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CustomerComparisonCard({ comparison, periodLabel }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [whatsappTarget, setWhatsappTarget] = useState(null);
  const [whatsappMessage, setWhatsappMessage] = useState("");
  if (!comparison) return null;

  const filtered = filterRowsByQuery(comparison.lostCustomers, query, REVENUE_SEARCH_FIELDS);
  const { visible, totalPages, effectivePage } = paginateRows(filtered, page, limit);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle>Pelanggan Tidak Bayar — Penyebab Penurunan</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Pelanggan yang membayar pada {comparison.previousPeriodLabel} tetapi
            tidak ada pada {periodLabel}. Nominal adalah pembayaran terakhirnya.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline">
            Hilang {formatNumber(comparison.lostCount)} · {formatRupiah(comparison.lostAmount)}
          </Badge>
          <Badge variant="outline">
            Baru {formatNumber(comparison.newCount)} · {formatRupiah(comparison.newAmount)}
          </Badge>
          <Badge variant="outline">
            Bertahan {formatNumber(comparison.retainedCount)}
          </Badge>
        </div>
      </CardHeader>
      <TableToolbar
        limit={limit}
        onLimitChange={(value) => {
          setLimit(value);
          setPage(1);
        }}
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          setPage(1);
        }}
        placeholder="Cari nama, username, reseller, atau area..."
        ariaLabel="Cari pelanggan hilang"
      />
      <CardContent className="p-0">
        {filtered.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground sm:px-5">
            {comparison.lostCount === 0
              ? "Tidak ada pelanggan yang hilang dibanding periode sebelumnya."
              : "Tidak ada pelanggan hilang yang cocok dengan pencarian."}
          </p>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">No</TableHead>
                    <TableHead>Nama Pelanggan</TableHead>
                    <TableHead>Username</TableHead>
                    <TableHead>Reseller</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Paket</TableHead>
                    <TableHead>Nomor WhatsApp</TableHead>
                    <TableHead className="text-right">
                      Bayar Terakhir ({comparison.previousPeriodLabel})
                    </TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((customer, index) => {
                    const contact = resolveWhatsappContact(customer.phone);
                    return (
                    <TableRow key={`${customer.username || customer.customerName}-${index}`}>
                      <TableCell className="font-stat text-xs text-muted-foreground">
                        {(effectivePage - 1) * limit + index + 1}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {customer.customerName}
                      </TableCell>
                      <TableCell className="font-stat text-xs text-muted-foreground">
                        {customer.username || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {customer.resellerName}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {customer.areaCode}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {customer.packageName || "-"}
                      </TableCell>
                      <TableCell>
                        <span className="font-stat text-xs text-foreground">
                          {contact.phone || "—"}
                        </span>
                        {contact.status !== "valid" ? (
                          <p className="mt-0.5 text-[11px] font-medium text-warning">
                            {contact.message}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right font-stat text-xs font-semibold text-warning">
                        {formatRupiah(customer.amount)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 shrink-0 gap-1.5 whitespace-nowrap px-3 text-xs"
                          disabled={contact.status !== "valid"}
                          title={
                            contact.status === "valid"
                              ? undefined
                              : contact.message
                          }
                          onClick={() => {
                            setWhatsappTarget(customer);
                            setWhatsappMessage(
                              buildPaymentReminderMessage(customer.customerName)
                            );
                          }}
                        >
                          <WhatsAppIcon className="size-3.5 shrink-0" />
                          Tagih via WhatsApp
                        </Button>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y divide-border md:hidden">
              {visible.map((customer, index) => {
                const contact = resolveWhatsappContact(customer.phone);
                return (
                  <div
                    key={`${customer.username || customer.customerName}-${index}`}
                    className="space-y-2 p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">
                          {customer.customerName}
                        </p>
                        <p className="font-stat text-muted-foreground">
                          {customer.username || "-"}
                        </p>
                      </div>
                      <span className="font-stat shrink-0 font-semibold text-warning">
                        {formatRupiah(customer.amount)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                      <span>{customer.resellerName}</span>
                      <span>·</span>
                      <span>{customer.areaCode}</span>
                      <span>·</span>
                      <span>{customer.packageName || "-"}</span>
                    </div>
                    <div>
                      <p className="font-stat text-foreground">
                        {contact.phone || "—"}
                      </p>
                      {contact.status !== "valid" ? (
                        <p className="mt-0.5 text-[11px] font-medium text-warning">
                          {contact.message}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 w-full justify-center gap-1.5 whitespace-nowrap px-3 text-xs sm:h-8"
                      disabled={contact.status !== "valid"}
                      title={
                        contact.status === "valid"
                          ? undefined
                          : contact.message
                      }
                      onClick={() => {
                        setWhatsappTarget(customer);
                        setWhatsappMessage(
                          buildPaymentReminderMessage(customer.customerName)
                        );
                      }}
                    >
                      <WhatsAppIcon className="size-3.5 shrink-0" />
                      Tagih via WhatsApp
                    </Button>
                  </div>
                );
              })}
            </div>
          </>
        )}
        <Pagination
          page={effectivePage}
          totalPages={totalPages}
          totalItems={filtered.length}
          currentCount={visible.length}
          limit={limit}
          itemLabel="pelanggan"
          onPageChange={setPage}
        />
      </CardContent>
      <WhatsappReminderDialog
        customer={whatsappTarget}
        message={whatsappMessage}
        onMessageChange={setWhatsappMessage}
        onOpenChange={(open) => {
          if (!open) setWhatsappTarget(null);
        }}
      />
    </Card>
  );
}

function DeletePeriodButton({ periodKey, periodLabel, entryCount, totalAmount, className }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState(null);

  async function handleDelete() {
    setIsDeleting(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/reports/revenue?period=${encodeURIComponent(periodKey)}`,
        { method: "DELETE" }
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Gagal menghapus data omset.");
        return;
      }
      setConfirmOpen(false);
      router.push("/dashboard/reports/revenue");
      router.refresh();
    } catch {
      setError("Gagal menghapus data omset. Periksa koneksi lalu coba lagi.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className={cn(
          buttonVariants({ variant: "destructive", size: "default" }),
          className
        )}
      >
        <Trash2 className="size-4" />
        Hapus Periode
      </button>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) setError(null);
        }}
        title={`Hapus Omset ${periodLabel}?`}
        description={`${formatNumber(entryCount)} pelanggan dengan total ${formatRupiah(totalAmount)} akan dihapus permanen dari laporan. Tindakan ini tercatat di log audit dan tidak dapat dibatalkan.`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        variant="destructive"
        loading={isDeleting}
        errorMessage={error || undefined}
        onConfirm={handleDelete}
      />
    </>
  );
}

export function RevenueReport({ report, canUpload, canExport, canDelete }) {
  const comparison = report.comparison;
  const comparisonUp = (comparison?.deltaAmount ?? 0) >= 0;
  const exportHref = report.periodKey
    ? `/api/reports/revenue/export?period=${encodeURIComponent(report.periodKey)}`
    : null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Laporan"
        title="Omset per Reseller"
        description={
          report.periodLabel
            ? `Omset pelanggan yang membayar pada periode operasional ${report.periodLabel}, dihitung dari file billing yang di-upload.`
            : "Omset pelanggan yang membayar, dihitung dari file billing yang di-upload per periode."
        }
        actions={
          canExport && exportHref ? (
            <a
              href={exportHref}
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "w-full justify-center sm:w-auto"
              )}
            >
              <Download className="size-4" />
              Export Excel
            </a>
          ) : null
        }
      />

      <UploadOmsetCard
        canUpload={canUpload}
        defaultPeriod={report.periodKey}
        periodOptions={report.periodOptions}
      />

      {report.hasData ? (
        <>
          <Card className="overflow-hidden">
            <form
              method="get"
              action="/dashboard/reports/revenue"
              className="grid grid-cols-1 gap-2.5 border-b border-border bg-muted/20 p-4 sm:flex sm:flex-row sm:flex-wrap sm:items-end sm:gap-3 sm:px-5"
            >
              <div className="col-span-1 w-full space-y-1 sm:w-auto sm:min-w-52">
                <label htmlFor="revenue-period" className="block text-[11px] font-semibold">
                  Periode Omset
                </label>
                <select
                  id="revenue-period"
                  name="period"
                  defaultValue={report.periodKey}
                  className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10"
                >
                  {report.periodOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-1 grid grid-cols-2 items-center gap-2 sm:flex sm:w-auto">
                <button
                  type="submit"
                  className={cn(
                    buttonVariants({ variant: "default", size: "default" }),
                    "w-full sm:w-auto"
                  )}
                >
                  Terapkan
                </button>
                <Link
                  href="/dashboard/reports/revenue"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "default" }),
                    "w-full sm:w-auto"
                  )}
                >
                  Reset
                </Link>
                {canDelete ? (
                  <DeletePeriodButton
                    periodKey={report.periodKey}
                    periodLabel={report.periodLabel}
                    entryCount={report.summary.entryCount}
                    totalAmount={report.summary.totalAmount}
                    className="col-span-2 w-full sm:col-span-1 sm:w-auto"
                  />
                ) : null}
              </div>
              <p className="col-span-1 text-xs text-muted-foreground sm:ml-auto">
                {report.import.fileName} · oleh {report.import.uploadedByName}
              </p>
            </form>

            <CardContent className="space-y-4 p-4 sm:p-5">
              <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <StatCard
                  title="Total Omset"
                  value={formatRupiah(report.summary.totalAmount)}
                  subtitle={report.periodLabel}
                  icon={Wallet}
                  tone="primary"
                />
                <StatCard
                  title="Pelanggan Bayar"
                  value={formatNumber(report.summary.entryCount)}
                  subtitle={`${formatNumber(report.summary.resellerCount)} reseller`}
                  icon={Users}
                  tone="sky"
                />
                <StatCard
                  title="Rata-rata per Pelanggan"
                  value={formatRupiah(Math.round(report.summary.averageAmount))}
                  subtitle="Harga Jual rata-rata"
                  icon={Store}
                  tone="purple"
                />
                <StatCard
                  title={comparison ? `vs ${comparison.periodLabel}` : "Perbandingan"}
                  value={
                    comparison
                      ? `${comparisonUp ? "+" : "−"}${formatRupiah(Math.abs(comparison.deltaAmount))}`
                      : "—"
                  }
                  subtitle={
                    comparison
                      ? comparison.deltaPercent === null
                        ? "Periode sebelumnya"
                        : `${formatPercent(Math.abs(comparison.deltaPercent)).replace("-", "")} ${comparisonUp ? "naik" : "turun"}`
                      : "Belum ada periode sebelumnya"
                  }
                  icon={comparisonUp ? TrendingUp : TrendingDown}
                  tone={comparisonUp ? "success" : "warning"}
                />
              </section>

              {(report.summary.duplicateCount > 0 ||
                report.summary.errorCount > 0 ||
                report.summary.skippedCount > 0 ||
                report.unknownResellers.length > 0 ||
                (report.missingPeriods?.length ?? 0) > 0) ? (
                <div className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft p-3 text-xs text-warning">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <p>
                    {report.summary.duplicateCount > 0
                      ? `${formatNumber(report.summary.duplicateCount)} baris dobel tercatat sebagai layanan terpisah (pelanggan bayar dobel, tetap dihitung)${report.duplicateUsernames?.length > 0 ? `: ${report.duplicateUsernames.join(", ")}` : ""}. `
                      : ""}
                    {report.summary.errorCount > 0
                      ? `${formatNumber(report.summary.errorCount)} baris error tidak masuk total. `
                      : ""}
                    {report.summary.skippedCount > 0
                      ? `${formatNumber(report.summary.skippedCount)} baris total dari file dibuang. `
                      : ""}
                    {report.unknownResellers.length > 0
                      ? `Reseller belum di master: ${report.unknownResellers.join(", ")}. `
                      : ""}
                    {(report.missingPeriods?.length ?? 0) > 0
                      ? `Periode bolong belum di-upload: ${report.missingPeriods.map((p) => p.periodLabel).join(", ")}.`
                      : ""}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid items-start gap-4 xl:grid-cols-5">
            <Card className="overflow-hidden xl:col-span-3">
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <div>
                  <CardTitle>Grafik Omset per Reseller</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Total Harga Jual pelanggan yang membayar, dikelompokkan per reseller.
                  </p>
                </div>
                <Badge variant="outline">{report.periodLabel}</Badge>
              </CardHeader>
              <CardContent className="p-0">
                <ResellerBarChart
                  rows={report.byReseller}
                  total={report.summary.totalAmount}
                />
              </CardContent>
            </Card>

            <Card className="overflow-hidden xl:col-span-2">
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <div>
                  <CardTitle>Tren Omset</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Total omset per periode yang sudah di-upload.
                  </p>
                </div>
                <Badge variant="outline">
                  <CalendarRange className="size-3.5" />
                  {report.trend.length} periode
                </Badge>
              </CardHeader>
              <CardContent className="p-0">
                <TrendChart trend={report.trend} />
              </CardContent>
            </Card>
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-2">
            <BreakdownTable
              title="Rekap per Reseller"
              description="Urutan dari omset terbesar."
              rows={report.byReseller}
              badge={`${formatNumber(report.summary.resellerCount)} reseller`}
              showDelta
            />
            <BreakdownTable
              title="Rekap per Paket"
              description="Sebaran omset berdasarkan paket pelanggan."
              rows={report.byPackage}
              badge={`${formatNumber(report.byPackage.length)} paket`}
              showDelta
            />
          </div>

          <BreakdownTable
            title="Rekap per Area"
            description="Sebaran omset berdasarkan kode area pada file billing."
            rows={report.byArea}
            badge={`${formatNumber(report.byArea.length)} area`}
            showDelta
          />

          <RevenueEntriesTable
            entries={report.entries}
            periodLabel={report.periodLabel}
          />

          <CustomerComparisonCard
            comparison={report.customerComparison}
            periodLabel={report.periodLabel}
          />
        </>
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="px-4 py-14 text-center sm:px-5">
            <Wallet className="mx-auto size-10 text-muted-foreground" />
            <p className="mt-3 text-sm font-semibold text-foreground">Belum ada data omset</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
              Upload file Excel pelanggan yang membayar dari billing untuk periode
              operasional yang diinginkan. Setelah itu grafik omset per reseller
              akan tampil di sini.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
