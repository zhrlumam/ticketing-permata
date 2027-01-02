"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Download,
  Network,
  Package,
  Settings,
  Ticket,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/reports/table-pagination";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
import {
  CHART_PALETTE,
  ChartCard,
  CompositionDonutCard,
  SimpleBarCard,
  StackedTrendChart,
  TICKET_TYPE_COLORS,
  formatChartNumber,
} from "@/components/reports/operational-charts";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "instalasi", label: "Instalasi Baru", icon: Package },
  { id: "laporan-khusus", label: "Laporan Khusus", icon: ClipboardList },
  { id: "gangguan", label: "Gangguan", icon: AlertTriangle },
  { id: "pemeliharaan", label: "Pemeliharaan", icon: Settings },
  { id: "terminasi", label: "Terminasi", icon: Network },
];

const TREND_SERIES = [
  {
    key: "INSTALASI",
    label: "Instalasi Baru",
    color: TICKET_TYPE_COLORS.INSTALASI,
  },
  {
    key: "LAPORAN_KHUSUS",
    label: "Laporan Khusus",
    color: TICKET_TYPE_COLORS.LAPORAN_KHUSUS,
  },
  {
    key: "MAINTENANCE",
    label: "Gangguan",
    color: TICKET_TYPE_COLORS.MAINTENANCE,
  },
  {
    key: "PEMELIHARAAN",
    label: "Pemeliharaan",
    color: TICKET_TYPE_COLORS.PEMELIHARAAN,
  },
  {
    key: "TERMINASI",
    label: "Terminasi",
    color: TICKET_TYPE_COLORS.TERMINASI,
  },
];

function DeltaBadge({ delta }) {
  if (!delta) {
    return (
      <span
        title="Sama dengan periode sebelumnya"
        className="shrink-0 rounded-full bg-muted px-2 py-0.5 font-stat text-[10px] font-medium text-muted-foreground"
      >
        0
      </span>
    );
  }
  const up = delta > 0;
  return (
    <span
      title={`${up ? "Naik" : "Turun"} ${formatNumber(Math.abs(delta))} dibanding periode sebelumnya`}
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 font-stat text-[10px] font-semibold",
        up
          ? "bg-success-soft text-success"
          : "bg-warning-soft text-warning"
      )}
    >
      {up ? "+" : "−"}
      {formatNumber(Math.abs(delta))}
    </span>
  );
}

const NUMBER_FORMATTER = new Intl.NumberFormat("id-ID");

function formatNumber(value) {
  return NUMBER_FORMATTER.format(value ?? 0);
}

function formatRupiah(value) {
  if (!value) return "Rp0";
  return `Rp${NUMBER_FORMATTER.format(value)}`;
}

function buildExportHref(periodKey) {
  const params = new URLSearchParams();
  params.set("period", periodKey);
  return `/api/reports/operational/export?${params.toString()}`;
}

function TotalRow({ children }) {
  return (
    <TableRow className="bg-muted/40 font-semibold hover:bg-muted/40">
      {children}
    </TableRow>
  );
}

function MobileRow({ index, title, badge, children }) {
  return (
    <div className="space-y-2 px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-1.5">
          {typeof index === "number" ? (
            <span className="mt-px shrink-0 font-stat text-[11px] text-muted-foreground">
              {index + 1}.
            </span>
          ) : null}
          <p className="min-w-0 break-words text-xs font-semibold text-foreground">
            {title}
          </p>
        </div>
        {badge ? (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 font-stat text-[10px] font-semibold text-muted-foreground">
            {badge}
          </span>
        ) : null}
      </div>
      {children ? <div className="space-y-1.5">{children}</div> : null}
    </div>
  );
}

function MobileField({ label, value, strong = false }) {
  return (
    <div className="flex items-start justify-between gap-3 text-[11px]">
      <span className="min-w-0 text-muted-foreground">{label}</span>
      <span
        className={cn(
          "shrink-0 text-right font-stat text-foreground",
          strong && "font-semibold"
        )}
      >
        {value}
      </span>
    </div>
  );
}

function MobileBreakdown({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5">
      {items.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          className="flex items-center justify-between gap-2 text-[11px]"
        >
          <dt className="min-w-0 truncate text-muted-foreground">
            {item.label}
          </dt>
          <dd className="shrink-0 font-stat font-semibold text-foreground">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function MobileTotal({ label = "Total", value, breakdown }) {
  return (
    <div className="space-y-2 bg-muted/40 px-4 py-3 md:hidden">
      <div className="flex items-center justify-between gap-3 text-xs font-semibold text-foreground">
        <span>{label}</span>
        <span className="shrink-0 font-stat">{value}</span>
      </div>
      {breakdown ? <MobileBreakdown items={breakdown} /> : null}
    </div>
  );
}

function PaginatedTable({
  header,
  rows,
  renderRow,
  totalRow,
  tableClassName,
  renderMobileRow,
  mobileTotal,
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const totalPages = Math.max(Math.ceil(rows.length / pageSize), 1);
  const effectivePage = Math.min(page, totalPages);
  const start = (effectivePage - 1) * pageSize;
  const pagedRows = rows.slice(start, start + pageSize);

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <Table className={tableClassName}>
          <TableHeader>{header}</TableHeader>
          <TableBody>
            {pagedRows.map((row, index) => renderRow(row, start + index))}
            {totalRow}
          </TableBody>
        </Table>
      </div>
      {renderMobileRow ? (
        <div className="divide-y divide-border md:hidden">
          {pagedRows.map((row, index) =>
            renderMobileRow(row, start + index)
          )}
          {mobileTotal}
        </div>
      ) : null}
      <div className="border-t border-border px-4 py-3 sm:px-5">
        <TablePagination
          total={rows.length}
          page={effectivePage}
          pageSize={pageSize}
          totalPages={totalPages}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </div>
    </>
  );
}

function TableCard({ title, description, badge, className, children }) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle>{title}</CardTitle>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {badge ? <Badge variant="outline">{badge}</Badge> : null}
      </CardHeader>
      <CardContent className="p-0 sm:p-0">{children}</CardContent>
    </Card>
  );
}

const PERCENT_FORMATTER = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const PIE_COLORS = [
  { fill: "fill-chart-1", bg: "bg-chart-1" },
  { fill: "fill-chart-2", bg: "bg-chart-2" },
  { fill: "fill-chart-3", bg: "bg-chart-3" },
  { fill: "fill-chart-4", bg: "bg-chart-4" },
  { fill: "fill-chart-5", bg: "bg-chart-5" },
];

function MitraPieChart({ data }) {
  const SIZE = 220;
  const CENTER = SIZE / 2;
  const RADIUS = 104;
  const total = data.mitraTotal.instalasiBaru;
  const rows = data.mitra.filter((row) => row.instalasiBaru > 0);

  const slices = [];
  if (total > 0) {
    let angle = -Math.PI / 2;
    rows.forEach((row, index) => {
      const sweep = (row.instalasiBaru / total) * Math.PI * 2;
      const start = angle;
      const end = angle + sweep;
      angle = end;

      const [x1, y1] = [
        (CENTER + RADIUS * Math.cos(start)).toFixed(2),
        (CENTER + RADIUS * Math.sin(start)).toFixed(2),
      ];
      const [x2, y2] = [
        (CENTER + RADIUS * Math.cos(end)).toFixed(2),
        (CENTER + RADIUS * Math.sin(end)).toFixed(2),
      ];

      slices.push({
        ...row,
        color: PIE_COLORS[index % PIE_COLORS.length],
        share: (row.instalasiBaru / total) * 100,
        isFullCircle: rows.length === 1,
        labelX: (CENTER + RADIUS * 0.62 * Math.cos((start + end) / 2)).toFixed(2),
        labelY: (CENTER + RADIUS * 0.62 * Math.sin((start + end) / 2)).toFixed(2),
        path: `M ${CENTER} ${CENTER} L ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 ${
          sweep > Math.PI ? 1 : 0
        } 1 ${x2} ${y2} Z`,
      });
    });
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle>Rekap per Mitra</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Mitra adalah data reseller. Persentase dihitung dari tiket
            Instalasi Baru dibanding total pelanggan mitra.
          </p>
        </div>
        <Badge variant="outline">
          {formatNumber(total)} Instalasi Baru ·{" "}
          {formatNumber(data.mitraTotal.totalMbps ?? 0)} Mbps
        </Badge>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        <div className="grid gap-5 px-4 pb-5 pt-2 sm:grid-cols-[220px_minmax(0,1fr)] sm:items-center">
          <div className="mx-auto flex size-52 items-center justify-center rounded-full bg-muted/30">
            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className="size-44"
              role="img"
              aria-label="Grafik pai jumlah instalasi baru per mitra"
            >
              {slices.length === 0 ? (
                <circle
                  cx={CENTER}
                  cy={CENTER}
                  r={RADIUS}
                  className="fill-background stroke-border"
                  strokeWidth="1.5"
                />
              ) : slices[0].isFullCircle ? (
                <g>
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={RADIUS}
                    className={slices[0].color.fill}
                  >
                    <title>
                      {`${slices[0].name}: ${formatNumber(slices[0].instalasiBaru)} Instalasi Baru (100,00%) · ${formatNumber(slices[0].customers)} pelanggan (${slices[0].percentageLabel})`}
                    </title>
                  </circle>
                  <text
                    x={CENTER}
                    y={CENTER}
                    textAnchor="middle"
                    dy="0.35em"
                    fontSize="18"
                    fontWeight="600"
                    className="fill-white font-stat"
                  >
                    {PERCENT_FORMATTER.format(100)}%
                  </text>
                </g>
              ) : (
                slices.map((slice) => (
                  <g key={slice.id}>
                    <path
                      d={slice.path}
                      className={cn(slice.color.fill, "stroke-background")}
                      strokeWidth="2"
                    >
                      <title>
                        {`${slice.name}: ${formatNumber(slice.instalasiBaru)} Instalasi Baru (${PERCENT_FORMATTER.format(slice.share)}%) · ${formatNumber(slice.customers)} pelanggan (${slice.percentageLabel})`}
                      </title>
                    </path>
                    {slice.share >= 8 ? (
                      <text
                        x={slice.labelX}
                        y={slice.labelY}
                        textAnchor="middle"
                        dy="0.35em"
                        fontSize="10"
                        fontWeight="600"
                        className="fill-white font-stat"
                      >
                        {PERCENT_FORMATTER.format(slice.share)}%
                      </text>
                    ) : null}
                  </g>
                ))
              )}
            </svg>
          </div>

          {slices.length === 0 ? (
            <div className="text-center sm:text-left">
              <p className="text-xs font-medium text-foreground">
                Belum ada Instalasi Baru
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Belum ada tiket instalasi berstatus selesai pada periode ini.
              </p>
            </div>
          ) : (
            <div className="max-w-xl">
              <ul className="divide-y divide-border/70">
                {slices.map((slice) => (
                  <li
                    key={slice.id}
                    className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span
                      className={cn(
                        "size-2.5 shrink-0 rounded-sm",
                        slice.color.bg
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {slice.name}
                      </p>
                      <p className="font-stat text-[10px] text-muted-foreground">
                        {formatNumber(slice.customers)} pelanggan ·{" "}
                        {formatNumber(slice.totalMbps ?? 0)} Mbps ·{" "}
                        {slice.percentageLabel} dari pelanggan mitra
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-stat text-xs font-semibold text-foreground">
                        {formatNumber(slice.instalasiBaru)} tiket
                      </p>
                      <p className="font-stat text-[10px] text-muted-foreground">
                        {PERCENT_FORMATTER.format(slice.share)}%
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-border/70 pt-2.5 text-[10px] text-muted-foreground">
                {rows.length} dari {data.mitra.length} mitra memiliki
                Instalasi Baru · total {formatNumber(data.mitraTotal.customers)}{" "}
                pelanggan
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function FeeSalesCard({ schedule, totalFee }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0 border-b-0">
        <div>
          <CardTitle>Nilai Fee Sales</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Fee sales per tiket instalasi berdasarkan paket di menu Paket Internet.
          </p>
        </div>
        <div className="w-full rounded-xl border border-border/70 bg-muted/20 px-3 py-2 text-left sm:w-auto sm:text-right">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Total Fee Sales
          </p>
          <p className="font-stat text-sm font-semibold text-primary">
            {formatRupiah(totalFee)}
          </p>
        </div>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">
        {schedule.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Belum ada paket internet dengan nilai fee sales. Atur Fee Sales pada menu Paket Internet.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {schedule.map((item, index) => (
              <li
                key={item.id ?? `${item.name}-${item.speedMbps ?? index}`}
                className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5 text-center"
              >
                <p className="text-[11px] font-medium text-muted-foreground">
                  {item.name || `${item.speedMbps} Mbps`}
                </p>
                <p className="mt-0.5 font-stat text-xs font-semibold text-foreground">
                  {formatRupiah(item.fee)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function InstalasiSection({ data }) {
  const packageMatrix = data.mitraPackages || {
    columns: [],
    rows: [],
    totals: { counts: {}, fees: {}, total: 0, totalFee: 0 },
  };

  return (
    <div className="space-y-4">
      <FeeSalesCard
        schedule={data.feeSchedule}
        totalFee={data.salesTotalFee}
      />

      <TableCard
        title="Rekap Fee Sales per Kecepatan (Mbps)"
        description="Ringkasan untuk manager keuangan: daftar tarif fee per kecepatan paket, jumlah tiket, dan total fee yang harus dibayarkan."
        badge={`${formatNumber(data.speedTotal)} tiket · ${formatRupiah(data.speedTotalFee)}`}
      >
        <PaginatedTable
          tableClassName="min-w-[560px]"
          rows={data.speeds || []}
          header={
            <TableRow>
              <TableHead className="w-12">No</TableHead>
              <TableHead>Kecepatan</TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Fee per Tiket
              </TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Jumlah Tiket
              </TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Total Fee
              </TableHead>
            </TableRow>
          }
          renderRow={(row, index) => (
            <TableRow key={row.label}>
              <TableCell className="text-xs text-muted-foreground">
                {index + 1}
              </TableCell>
              <TableCell className="text-xs font-medium text-foreground">
                {row.label}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs">
                {row.feeMixed
                  ? "Beragam"
                  : row.fee !== null
                    ? formatRupiah(row.fee)
                    : "-"}
              </TableCell>
              <TableCell className="text-right font-stat text-xs font-semibold">
                {formatNumber(row.count)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold">
                {formatRupiah(row.totalFee)}
              </TableCell>
            </TableRow>
          )}
          totalRow={
            <TotalRow>
              <TableCell />
              <TableCell className="text-xs">Total</TableCell>
              <TableCell />
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(data.speedTotal)}
              </TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatRupiah(data.speedTotalFee)}
              </TableCell>
            </TotalRow>
          }
          renderMobileRow={(row, index) => (
            <MobileRow
              key={row.label}
              index={index}
              title={row.label}
              badge={`${formatNumber(row.count)} tiket`}
            >
              <MobileField
                label="Fee per tiket"
                value={
                  row.feeMixed
                    ? "Beragam"
                    : row.fee !== null
                      ? formatRupiah(row.fee)
                      : "-"
                }
              />
              <MobileField
                label="Total fee"
                value={formatRupiah(row.totalFee)}
                strong
              />
            </MobileRow>
          )}
          mobileTotal={
            <MobileTotal
              value={`${formatNumber(data.speedTotal)} tiket · ${formatRupiah(data.speedTotalFee)}`}
            />
          }
        />
      </TableCard>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <SimpleBarCard
          title="Distribusi Paket Internet"
          description="Jumlah tiket instalasi selesai per paket internet."
          items={data.packages.map((row) => ({
            key: row.name,
            label: row.name,
            value: row.count,
          }))}
          total={data.packageTotal}
          unit="tiket"
          maxItems={8}
        />
        <CompositionDonutCard
          title="Status Pelanggan Baru"
          description="Komposisi tiket instalasi berdasarkan layanan."
          items={data.statuses.map((row, index) => ({
            key: row.name,
            label: row.name,
            value: row.count,
            color: CHART_PALETTE[index % CHART_PALETTE.length],
          }))}
          total={data.statusTotal}
          unit="tiket"
          ariaLabel="Grafik donat status pelanggan baru"
        />
      </div>

      <TableCard
        title="Rekap per Sales"
        description="Jumlah tiket instalasi, total Mbps, dan total fee sales berdasarkan sales yang diinput manual pada tiket."
        badge={`${formatNumber(data.salesTotal)} tiket · ${formatNumber(data.salesTotalMbps ?? 0)} Mbps`}
      >
        <PaginatedTable
          tableClassName="min-w-[600px]"
          rows={data.sales}
          header={
            <TableRow>
              <TableHead className="w-12">No</TableHead>
              <TableHead>Sales</TableHead>
              <TableHead className="whitespace-nowrap text-right">Jumlah</TableHead>
              <TableHead className="whitespace-nowrap text-right">Total Mbps</TableHead>
              <TableHead className="whitespace-nowrap text-right">Total Fee</TableHead>
            </TableRow>
          }
          renderRow={(row, index) => (
            <TableRow key={row.name}>
              <TableCell className="text-xs text-muted-foreground">
                {index + 1}
              </TableCell>
              <TableCell className="text-xs text-foreground">{row.name}</TableCell>
              <TableCell className="text-right font-stat text-xs font-semibold">
                {formatNumber(row.count)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold">
                {formatNumber(row.totalMbps ?? 0)} Mbps
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold">
                {formatRupiah(row.totalFee)}
              </TableCell>
            </TableRow>
          )}
          totalRow={
            <TotalRow>
              <TableCell />
              <TableCell className="text-xs">Total</TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(data.salesTotal)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs">
                {formatNumber(data.salesTotalMbps ?? 0)} Mbps
              </TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatRupiah(data.salesTotalFee)}
              </TableCell>
            </TotalRow>
          }
          renderMobileRow={(row, index) => (
            <MobileRow key={row.name} index={index} title={row.name}>
              <MobileField label="Jumlah tiket" value={formatNumber(row.count)} />
              <MobileField
                label="Total Mbps"
                value={`${formatNumber(row.totalMbps ?? 0)} Mbps`}
                strong
              />
              <MobileField
                label="Total fee"
                value={formatRupiah(row.totalFee)}
              />
            </MobileRow>
          )}
          mobileTotal={
            <MobileTotal
              value={`${formatNumber(data.salesTotal)} tiket · ${formatNumber(data.salesTotalMbps ?? 0)} Mbps · ${formatRupiah(data.salesTotalFee)}`}
            />
          }
        />
      </TableCard>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <TableCard
          title="Rekap per Paket"
          description="Jumlah tiket instalasi dan fee sales berdasarkan paket internet."
          badge={`${formatNumber(data.packageTotal)} tiket`}
        >
          <PaginatedTable
            tableClassName="min-w-[540px]"
            rows={data.packages}
            header={
              <TableRow>
                <TableHead className="w-12">No</TableHead>
                <TableHead>Paket</TableHead>
                <TableHead className="whitespace-nowrap text-right">Jumlah</TableHead>
                <TableHead className="whitespace-nowrap text-right">Fee per Tiket</TableHead>
                <TableHead className="whitespace-nowrap text-right">Total Fee</TableHead>
              </TableRow>
            }
            renderRow={(row, index) => (
              <TableRow key={row.name}>
                <TableCell className="text-xs text-muted-foreground">
                  {index + 1}
                </TableCell>
                <TableCell className="text-xs text-foreground">{row.name}</TableCell>
                <TableCell className="text-right font-stat text-xs font-semibold">
                  {formatNumber(row.count)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-stat text-xs">
                  {row.feeMixed
                    ? "Beragam"
                    : row.fee
                      ? formatRupiah(row.fee)
                      : "-"}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold">
                  {formatRupiah(row.totalFee)}
                </TableCell>
              </TableRow>
            )}
            totalRow={
              <TotalRow>
                <TableCell />
                <TableCell className="text-xs">Total</TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {formatNumber(data.packageTotal)}
                </TableCell>
                <TableCell />
                <TableCell className="text-right font-stat text-xs">
                  {formatRupiah(data.packageTotalFee)}
                </TableCell>
              </TotalRow>
            }
            renderMobileRow={(row, index) => (
              <MobileRow
                key={row.name}
                index={index}
                title={row.name}
                badge={`${formatNumber(row.count)} tiket`}
              >
                <MobileField
                  label="Fee per tiket"
                  value={
                    row.feeMixed
                      ? "Beragam"
                      : row.fee
                        ? formatRupiah(row.fee)
                        : "-"
                  }
                />
                <MobileField
                  label="Total fee"
                  value={formatRupiah(row.totalFee)}
                  strong
                />
              </MobileRow>
            )}
            mobileTotal={
              <MobileTotal
                value={`${formatNumber(data.packageTotal)} tiket · ${formatRupiah(data.packageTotalFee)}`}
              />
            }
          />
        </TableCard>

        <TableCard
          title="Status Pelanggan Baru"
          description="Jumlah tiket instalasi berdasarkan layanan."
          badge={`${formatNumber(data.statusTotal)} tiket`}
        >
          <PaginatedTable
            rows={data.statuses}
            header={
              <TableRow>
                <TableHead>Status Pelanggan Baru</TableHead>
                <TableHead className="text-right">Jumlah</TableHead>
              </TableRow>
            }
            renderRow={(row) => (
              <TableRow key={row.name}>
                <TableCell className="text-xs text-foreground">{row.name}</TableCell>
                <TableCell className="text-right font-stat text-xs font-semibold">
                  {formatNumber(row.count)}
                </TableCell>
              </TableRow>
            )}
            totalRow={
              <TotalRow>
                <TableCell className="text-xs">Total</TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {formatNumber(data.statusTotal)}
                </TableCell>
              </TotalRow>
            }
            renderMobileRow={(row, index) => (
              <MobileRow
                key={row.name}
                index={index}
                title={row.name}
                badge={`${formatNumber(row.count)} tiket`}
              />
            )}
            mobileTotal={
              <MobileTotal value={`${formatNumber(data.statusTotal)} tiket`} />
            }
          />
        </TableCard>
      </div>

      <MitraPieChart data={data} />

      <TableCard
        title="Rekap Mbps per Mitra (Reseller)"
        description="Total Mbps dari tiket instalasi selesai pada setiap mitra reseller."
        badge={`${formatNumber(data.mitraTotal.totalMbps ?? 0)} Mbps · ${formatRupiah(data.mitraTotal.totalFee ?? 0)}`}
      >
        <PaginatedTable
          tableClassName="min-w-[640px]"
          rows={data.mitra}
          header={
            <TableRow>
              <TableHead className="w-12">No</TableHead>
              <TableHead>Mitra (Reseller)</TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Instalasi Baru
              </TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Total Mbps
              </TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Total Fee
              </TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Pelanggan
              </TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Persentase
              </TableHead>
            </TableRow>
          }
          renderRow={(row, index) => (
            <TableRow key={row.id}>
              <TableCell className="text-xs text-muted-foreground">
                {index + 1}
              </TableCell>
              <TableCell className="text-xs text-foreground">
                {row.name}
              </TableCell>
              <TableCell className="text-right font-stat text-xs font-semibold">
                {formatNumber(row.instalasiBaru)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold">
                {formatNumber(row.totalMbps ?? 0)} Mbps
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold">
                {formatRupiah(row.totalFee ?? 0)}
              </TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(row.customers)}
              </TableCell>
              <TableCell className="text-right font-stat text-xs">
                {row.percentageLabel}
              </TableCell>
            </TableRow>
          )}
          totalRow={
            <TotalRow>
              <TableCell />
              <TableCell className="text-xs">Total</TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(data.mitraTotal.instalasiBaru)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs">
                {formatNumber(data.mitraTotal.totalMbps ?? 0)} Mbps
              </TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatRupiah(data.mitraTotal.totalFee ?? 0)}
              </TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(data.mitraTotal.customers)}
              </TableCell>
              <TableCell className="text-right font-stat text-xs">
                {data.mitraTotal.percentageLabel}
              </TableCell>
            </TotalRow>
          }
          renderMobileRow={(row, index) => (
            <MobileRow key={row.id} index={index} title={row.name}>
              <MobileField
                label="Total Mbps"
                value={`${formatNumber(row.totalMbps ?? 0)} Mbps`}
                strong
              />
              <MobileField
                label="Total fee"
                value={formatRupiah(row.totalFee ?? 0)}
              />
              <MobileField
                label="Instalasi baru"
                value={formatNumber(row.instalasiBaru)}
              />
              <MobileField
                label="Pelanggan"
                value={formatNumber(row.customers)}
              />
              <MobileField
                label="Persentase"
                value={row.percentageLabel}
              />
            </MobileRow>
          )}
          mobileTotal={
            <MobileTotal
              value={`${formatNumber(data.mitraTotal.totalMbps ?? 0)} Mbps · ${formatRupiah(data.mitraTotal.totalFee ?? 0)} · ${data.mitraTotal.percentageLabel}`}
            />
          }
        />
      </TableCard>

      <TableCard
        title="Rekap Tiket Instalasi Baru per Mitra per Paket"
        description="Jumlah tiket Instalasi Baru selesai pada setiap mitra reseller berdasarkan paket Mbps yang tersedia beserta fee sales."
        badge={`${formatNumber(packageMatrix.totals.total ?? 0)} tiket · ${formatRupiah(packageMatrix.totals.totalFee ?? 0)}`}
      >
        <PaginatedTable
          tableClassName="min-w-max"
          rows={packageMatrix.rows}
          header={
            <TableRow>
              <TableHead className="w-12">No</TableHead>
              <TableHead>Mitra (Reseller)</TableHead>
              {packageMatrix.columns.map((column) => (
                <TableHead
                  key={column.key}
                  className="whitespace-nowrap text-right"
                >
                  {column.name}
                </TableHead>
              ))}
              <TableHead className="whitespace-nowrap text-right">
                Jumlah
              </TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Total Fee
              </TableHead>
            </TableRow>
          }
          renderRow={(row, index) => (
            <TableRow key={row.id}>
              <TableCell className="text-xs text-muted-foreground">
                {index + 1}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-foreground">
                {row.name}
              </TableCell>
              {packageMatrix.columns.map((column) => (
                <TableCell
                  key={`${row.id}-${column.key}`}
                  className="text-right font-stat text-xs"
                >
                  <span className="block">
                    {formatNumber(row.counts[column.key] || 0)}
                  </span>
                  <span className="block text-[10px] font-normal text-muted-foreground">
                    {formatRupiah(row.fees?.[column.key] || 0)}
                  </span>
                </TableCell>
              ))}
              <TableCell className="text-right font-stat text-xs font-semibold">
                {formatNumber(row.total)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold">
                {formatRupiah(row.totalFee ?? 0)}
              </TableCell>
            </TableRow>
          )}
          totalRow={
            <TotalRow>
              <TableCell />
              <TableCell className="text-xs">Total</TableCell>
              {packageMatrix.columns.map((column) => (
                <TableCell
                  key={`total-${column.key}`}
                  className="text-right font-stat text-xs"
                >
                  <span className="block">
                    {formatNumber(packageMatrix.totals.counts[column.key] || 0)}
                  </span>
                  <span className="block text-[10px] font-normal text-muted-foreground">
                    {formatRupiah(packageMatrix.totals.fees?.[column.key] || 0)}
                  </span>
                </TableCell>
              ))}
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(packageMatrix.totals.total ?? 0)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs">
                {formatRupiah(packageMatrix.totals.totalFee ?? 0)}
              </TableCell>
            </TotalRow>
          }
          renderMobileRow={(row, index) => (
            <MobileRow
              key={row.id}
              index={index}
              title={row.name}
              badge={`${formatNumber(row.total)} tiket · ${formatRupiah(row.totalFee ?? 0)}`}
            >
              {packageMatrix.columns.length > 0 ? (
                <MobileBreakdown
                  items={packageMatrix.columns.map((column) => ({
                    label: column.name,
                    value: `${formatNumber(row.counts[column.key] || 0)} · ${formatRupiah(row.fees?.[column.key] || 0)}`,
                  }))}
                />
              ) : null}
            </MobileRow>
          )}
          mobileTotal={
            <MobileTotal
              value={`${formatNumber(packageMatrix.totals.total ?? 0)} tiket · ${formatRupiah(packageMatrix.totals.totalFee ?? 0)}`}
              breakdown={packageMatrix.columns.map((column) => ({
                label: column.name,
                value: `${formatNumber(
                  packageMatrix.totals.counts[column.key] || 0
                )} · ${formatRupiah(packageMatrix.totals.fees?.[column.key] || 0)}`,
              }))}
            />
          }
        />
      </TableCard>
    </div>
  );
}

function LaporanKhususSection({ data }) {
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <CompositionDonutCard
          title="Komposisi Jenis Laporan"
          description="Sebaran Laporan Khusus selesai berdasarkan jenis layanan."
          items={data.types.map((row, index) => ({
            key: row.name,
            label: row.name,
            value: row.count,
            color: CHART_PALETTE[index % CHART_PALETTE.length],
          }))}
          total={data.total}
          unit="laporan"
          ariaLabel="Grafik donat jenis laporan khusus"
        />
        <SimpleBarCard
          title="Laporan Khusus per Mitra"
          description="Mitra dengan jumlah Laporan Khusus terbanyak."
          items={data.mitra.map((row) => ({
            key: row.id,
            label: row.name,
            value: row.total,
          }))}
          total={data.total}
          unit="laporan"
          maxItems={8}
        />
      </div>

      <TableCard
        title="Rekap per Jenis"
        description="Jumlah Laporan Khusus berdasarkan jenis layanan."
        badge={`${formatNumber(data.total)} laporan`}
      >
        <PaginatedTable
          rows={data.types}
          header={
            <TableRow>
              <TableHead className="w-12">No</TableHead>
              <TableHead>Jenis</TableHead>
              <TableHead className="text-right">Jumlah</TableHead>
            </TableRow>
          }
          renderRow={(row, index) => (
            <TableRow key={row.name}>
              <TableCell className="text-xs text-muted-foreground">
                {index + 1}
              </TableCell>
              <TableCell className="text-xs text-foreground">{row.name}</TableCell>
              <TableCell className="text-right font-stat text-xs font-semibold">
                {formatNumber(row.count)}
              </TableCell>
            </TableRow>
          )}
          totalRow={
            <TotalRow>
              <TableCell />
              <TableCell className="text-xs">Total</TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(data.total)}
              </TableCell>
            </TotalRow>
          }
          renderMobileRow={(row, index) => (
            <MobileRow
              key={row.name}
              index={index}
              title={row.name}
              badge={`${formatNumber(row.count)} laporan`}
            />
          )}
          mobileTotal={
            <MobileTotal value={`${formatNumber(data.total)} laporan`} />
          }
        />
      </TableCard>

      <TableCard
        title="Rekap per Mitra"
        description="Sebaran jenis Laporan Khusus pada setiap mitra reseller."
        badge={`${formatNumber(data.total)} laporan`}
      >
        <PaginatedTable
          tableClassName="min-w-max"
          rows={data.mitra}
          header={
            <TableRow>
              <TableHead className="w-12">No</TableHead>
              <TableHead>Mitra</TableHead>
              <TableHead className="text-right">Jumlah Laporan Khusus</TableHead>
              {data.types.map((type) => (
                <TableHead key={type.name} className="text-right">
                  {type.name}
                </TableHead>
              ))}
            </TableRow>
          }
          renderRow={(row, index) => (
            <TableRow key={row.id}>
              <TableCell className="text-xs text-muted-foreground">
                {index + 1}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-foreground">
                {row.name}
              </TableCell>
              <TableCell className="text-right font-stat text-xs font-semibold">
                {formatNumber(row.total)}
              </TableCell>
              {data.types.map((type) => (
                <TableCell
                  key={type.name}
                  className="text-right font-stat text-xs"
                >
                  {formatNumber(row.counts[type.name] || 0)}
                </TableCell>
              ))}
            </TableRow>
          )}
          totalRow={
            <TotalRow>
              <TableCell />
              <TableCell className="text-xs">Total</TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(data.mitraTotal.total)}
              </TableCell>
              {data.types.map((type) => (
                <TableCell
                  key={type.name}
                  className="text-right font-stat text-xs"
                >
                  {formatNumber(data.mitraTotal.counts[type.name] || 0)}
                </TableCell>
              ))}
            </TotalRow>
          }
          renderMobileRow={(row, index) => (
            <MobileRow
              key={row.id}
              index={index}
              title={row.name}
              badge={`${formatNumber(row.total)} laporan`}
            >
              {data.types.length > 0 ? (
                <MobileBreakdown
                  items={data.types.map((type) => ({
                    label: type.name,
                    value: formatNumber(row.counts[type.name] || 0),
                  }))}
                />
              ) : null}
            </MobileRow>
          )}
          mobileTotal={
            <MobileTotal
              value={`${formatNumber(data.mitraTotal.total)} laporan`}
              breakdown={data.types.map((type) => ({
                label: type.name,
                value: formatNumber(data.mitraTotal.counts[type.name] || 0),
              }))}
            />
          }
        />
      </TableCard>
    </div>
  );
}

function GangguanSection({ data }) {
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <CompositionDonutCard
          title="Kategori Gangguan"
          description="Komposisi gangguan selesai berdasarkan tingkat dampak."
          items={(data.categories || []).map((row, index) => ({
            key: row.key,
            label: row.name,
            value: row.count,
            color:
              CHART_PALETTE[
                row.key === "RENDAH"
                  ? 2
                  : row.key === "SEDANG"
                    ? 3
                    : row.key === "TINGGI"
                      ? 1
                      : index
              ] || CHART_PALETTE[index % CHART_PALETTE.length],
          }))}
          total={data.categoryTotal}
          unit="gangguan"
          ariaLabel="Grafik donat kategori gangguan"
        />
        <SimpleBarCard
          title="Gangguan per Mitra"
          description="Mitra dengan jumlah gangguan terbanyak pada periode ini."
          items={data.mitra.map((row) => ({
            key: row.id,
            label: row.name,
            value: row.gangguan,
          }))}
          total={data.total}
          unit="gangguan"
          maxItems={8}
        />
      </div>

      <TableCard
        title="Rekap Gangguan per Mitra"
        description="Jumlah gangguan pada setiap mitra reseller."
        badge={`${formatNumber(data.total)} gangguan`}
      >
        <PaginatedTable
          tableClassName="min-w-max"
          rows={data.types}
          header={
            <TableRow>
              <TableHead className="w-12">No</TableHead>
              <TableHead>Gangguan</TableHead>
              <TableHead className="text-right">Jumlah</TableHead>
              {data.mitraColumns.map((column) => (
                <TableHead key={column.id} className="text-right">
                  {column.name === "Tanpa Mitra"
                    ? column.name
                    : `Mitra ${column.name}`}
                </TableHead>
              ))}
            </TableRow>
          }
          renderRow={(row, index) => (
            <TableRow key={row.name}>
              <TableCell className="text-xs text-muted-foreground">
                {index + 1}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-foreground">
                {row.name}
              </TableCell>
              <TableCell className="text-right font-stat text-xs font-semibold">
                {formatNumber(row.count)}
              </TableCell>
              {row.byMitra.map((count, columnIndex) => (
                <TableCell
                  key={`${row.name}-${data.mitraColumns[columnIndex].id}`}
                  className="text-right font-stat text-xs"
                >
                  {formatNumber(count)}
                </TableCell>
              ))}
            </TableRow>
          )}
          totalRow={
            <TotalRow>
              <TableCell />
              <TableCell className="text-xs">Total</TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(data.total)}
              </TableCell>
              {data.mitraColumns.map((column, index) => (
                <TableCell
                  key={column.id}
                  className="text-right font-stat text-xs"
                >
                  {formatNumber(
                    data.types.reduce(
                      (sum, row) => sum + (row.byMitra[index] || 0),
                      0
                    )
                  )}
                </TableCell>
              ))}
            </TotalRow>
          }
          renderMobileRow={(row, index) => (
            <MobileRow
              key={row.name}
              index={index}
              title={row.name}
              badge={`${formatNumber(row.count)} gangguan`}
            >
              <MobileBreakdown
                items={data.mitraColumns.map((column, columnIndex) => ({
                  label:
                    column.name === "Tanpa Mitra"
                      ? column.name
                      : `Mitra ${column.name}`,
                  value: formatNumber(row.byMitra[columnIndex] || 0),
                }))}
              />
            </MobileRow>
          )}
          mobileTotal={
            <MobileTotal
              value={`${formatNumber(data.total)} gangguan`}
              breakdown={data.mitraColumns.map((column, index) => ({
                label:
                  column.name === "Tanpa Mitra"
                    ? column.name
                    : `Mitra ${column.name}`,
                value: formatNumber(
                  data.types.reduce(
                    (sum, row) => sum + (row.byMitra[index] || 0),
                    0
                  )
                ),
              }))}
            />
          }
        />
      </TableCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <TableCard
          title="Gangguan per Mitra"
          description="Persentase dihitung dari jumlah gangguan dibanding total pelanggan mitra."
        >
          <PaginatedTable
            rows={data.mitra}
            header={
              <TableRow>
                <TableHead className="w-12">No</TableHead>
                <TableHead>Mitra</TableHead>
                <TableHead className="text-right">Gangguan</TableHead>
                <TableHead className="text-right">Pelanggan</TableHead>
                <TableHead className="text-right">Persentase</TableHead>
              </TableRow>
            }
            renderRow={(row, index) => (
              <TableRow key={row.id}>
                <TableCell className="text-xs text-muted-foreground">
                  {index + 1}
                </TableCell>
                <TableCell className="text-xs text-foreground">{row.name}</TableCell>
                <TableCell className="text-right font-stat text-xs font-semibold">
                  {formatNumber(row.gangguan)}
                </TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {formatNumber(row.customers)}
                </TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {row.percentageLabel}
                </TableCell>
              </TableRow>
            )}
            totalRow={
              <TotalRow>
                <TableCell />
                <TableCell className="text-xs">Total</TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {formatNumber(data.mitraTotal.gangguan)}
                </TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {formatNumber(data.mitraTotal.customers)}
                </TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {data.mitraTotal.percentageLabel}
                </TableCell>
              </TotalRow>
            }
            renderMobileRow={(row, index) => (
              <MobileRow key={row.id} index={index} title={row.name}>
                <MobileField
                  label="Gangguan"
                  value={formatNumber(row.gangguan)}
                  strong
                />
                <MobileField
                  label="Pelanggan"
                  value={formatNumber(row.customers)}
                />
                <MobileField
                  label="Persentase"
                  value={row.percentageLabel}
                />
              </MobileRow>
            )}
            mobileTotal={
              <MobileTotal
                value={`${formatNumber(data.mitraTotal.gangguan)} gangguan · ${data.mitraTotal.percentageLabel}`}
              />
            }
          />
        </TableCard>

        <TableCard
          title="Kategori Gangguan"
          description="Jumlah gangguan berdasarkan kategori tingkat dampak."
          badge={`${formatNumber(data.categoryTotal)} gangguan`}
        >
          <PaginatedTable
            rows={data.categories}
            header={
              <TableRow>
                <TableHead>Kategori Gangguan</TableHead>
                <TableHead className="text-right">Jumlah</TableHead>
              </TableRow>
            }
            renderRow={(row) => (
              <TableRow key={row.key}>
                <TableCell className="text-xs text-foreground">{row.name}</TableCell>
                <TableCell className="text-right font-stat text-xs font-semibold">
                  {formatNumber(row.count)}
                </TableCell>
              </TableRow>
            )}
            totalRow={
              <TotalRow>
                <TableCell className="text-xs">Total</TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {formatNumber(data.categoryTotal)}
                </TableCell>
              </TotalRow>
            }
            renderMobileRow={(row, index) => (
              <MobileRow
                key={row.key}
                index={index}
                title={row.name}
                badge={`${formatNumber(row.count)} gangguan`}
              />
            )}
            mobileTotal={
              <MobileTotal
                value={`${formatNumber(data.categoryTotal)} gangguan`}
              />
            }
          />
        </TableCard>
      </div>
    </div>
  );
}

function PemeliharaanSection({ data }) {
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <SimpleBarCard
          title="Per Jenis Pekerjaan"
          description="Komposisi tiket pemeliharaan selesai."
          items={(data.byJobType || []).map((row) => ({
            key: row.key,
            label: row.name,
            value: row.count,
          }))}
          total={data.total}
          unit="tiket"
          maxItems={6}
        />
        <SimpleBarCard
          title="Per Objek Infrastruktur"
          description="Objek yang paling sering dipelihara."
          items={(data.byObject || []).map((row) => ({
            key: row.key,
            label: row.name,
            value: row.count,
          }))}
          total={data.total}
          unit="tiket"
          maxItems={6}
        />
        <SimpleBarCard
          title="Per Prioritas"
          description="Sebaran prioritas tiket pemeliharaan."
          items={(data.byPriority || []).map((row) => ({
            key: row.key,
            label: row.name,
            value: row.count,
          }))}
          total={data.total}
          unit="tiket"
          maxItems={6}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <TableCard
          title="Rekap Pemeliharaan per Jenis Pekerjaan"
          description="Jumlah tiket pemeliharaan selesai berdasarkan jenis pekerjaan."
          badge={`${formatNumber(data.total)} pemeliharaan`}
        >
          <PaginatedTable
            rows={data.byJobType}
            header={
              <TableRow>
                <TableHead className="w-12">No</TableHead>
                <TableHead>Jenis Pekerjaan</TableHead>
                <TableHead className="text-right">Jumlah</TableHead>
              </TableRow>
            }
            renderRow={(row, index) => (
              <TableRow key={row.key}>
                <TableCell className="text-xs text-muted-foreground">
                  {index + 1}
                </TableCell>
                <TableCell className="text-xs text-foreground">
                  {row.name}
                </TableCell>
                <TableCell className="text-right font-stat text-xs font-semibold">
                  {formatNumber(row.count)}
                </TableCell>
              </TableRow>
            )}
            totalRow={
              <TotalRow>
                <TableCell />
                <TableCell className="text-xs">Total</TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {formatNumber(data.total)}
                </TableCell>
              </TotalRow>
            }
            renderMobileRow={(row, index) => (
              <MobileRow
                key={row.key}
                index={index}
                title={row.name}
                badge={`${formatNumber(row.count)} tiket`}
              />
            )}
            mobileTotal={
              <MobileTotal value={`${formatNumber(data.total)} pemeliharaan`} />
            }
          />
        </TableCard>

        <TableCard
          title="Rekap Pemeliharaan per Objek"
          description="Jumlah tiket pemeliharaan selesai berdasarkan objek infrastruktur."
          badge={`${formatNumber(data.total)} pemeliharaan`}
        >
          <PaginatedTable
            rows={data.byObject}
            header={
              <TableRow>
                <TableHead className="w-12">No</TableHead>
                <TableHead>Objek</TableHead>
                <TableHead className="text-right">Jumlah</TableHead>
              </TableRow>
            }
            renderRow={(row, index) => (
              <TableRow key={row.key}>
                <TableCell className="text-xs text-muted-foreground">
                  {index + 1}
                </TableCell>
                <TableCell className="text-xs text-foreground">
                  {row.name}
                </TableCell>
                <TableCell className="text-right font-stat text-xs font-semibold">
                  {formatNumber(row.count)}
                </TableCell>
              </TableRow>
            )}
            totalRow={
              <TotalRow>
                <TableCell />
                <TableCell className="text-xs">Total</TableCell>
                <TableCell className="text-right font-stat text-xs">
                  {formatNumber(data.total)}
                </TableCell>
              </TotalRow>
            }
            renderMobileRow={(row, index) => (
              <MobileRow
                key={row.key}
                index={index}
                title={row.name}
                badge={`${formatNumber(row.count)} tiket`}
              />
            )}
            mobileTotal={
              <MobileTotal value={`${formatNumber(data.total)} pemeliharaan`} />
            }
          />
        </TableCard>
      </div>

      <TableCard
        title="Daftar Tiket Pemeliharaan Selesai"
        description="Rincian tiket pemeliharaan DONE pada periode ini."
        badge={`${formatNumber(data.total)} tiket`}
      >
        <PaginatedTable
          tableClassName="min-w-max"
          rows={data.rows}
          header={
            <TableRow>
              <TableHead>No Tiket</TableHead>
              <TableHead>Jenis Pekerjaan</TableHead>
              <TableHead>Objek</TableHead>
              <TableHead>Nama / ID Objek</TableHead>
              <TableHead>Lokasi</TableHead>
              <TableHead>Prioritas</TableHead>
              <TableHead>Teknisi</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          }
          renderRow={(row) => (
            <TableRow key={row.id}>
              <TableCell className="whitespace-nowrap text-xs font-semibold text-foreground">
                {row.ticketNumber}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-foreground">
                {row.jenisPemeliharaan}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-foreground">
                {row.objek}
              </TableCell>
              <TableCell className="max-w-48 truncate text-xs text-foreground">
                {row.namaObjek}
              </TableCell>
              <TableCell className="max-w-48 truncate text-xs text-foreground">
                {row.lokasi}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-foreground">
                {row.prioritas}
              </TableCell>
              <TableCell className="max-w-48 truncate text-xs text-foreground">
                {row.teknisi}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-foreground">
                {row.status}
              </TableCell>
            </TableRow>
          )}
          renderMobileRow={(row, index) => (
            <MobileRow
              key={row.id}
              index={index}
              title={`${row.ticketNumber} · ${row.namaObjek}`}
              badge={row.status}
            >
              <MobileBreakdown
                items={[
                  { label: "Jenis", value: row.jenisPemeliharaan },
                  { label: "Objek", value: row.objek },
                  { label: "Lokasi", value: row.lokasi },
                  { label: "Teknisi", value: row.teknisi },
                ]}
              />
            </MobileRow>
          )}
        />
      </TableCard>
    </div>
  );
}

function TerminasiSection({ data }) {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <TableCard
        title="Rekap Terminasi per Tipe ODP"
        description="Jumlah tiket terminasi berdasarkan tipe ODP."
        badge={`${formatNumber(data.total)} terminasi`}
      >
        <PaginatedTable
          rows={data.odpTypes}
          header={
            <TableRow>
              <TableHead className="w-12">No</TableHead>
              <TableHead>Terminasi</TableHead>
              <TableHead className="text-right">Jumlah</TableHead>
            </TableRow>
          }
          renderRow={(row, index) => (
            <TableRow key={row.name}>
              <TableCell className="text-xs text-muted-foreground">
                {index + 1}
              </TableCell>
              <TableCell className="text-xs text-foreground">
                {row.name}
              </TableCell>
              <TableCell className="text-right font-stat text-xs font-semibold">
                {formatNumber(row.count)}
              </TableCell>
            </TableRow>
          )}
          totalRow={
            <TotalRow>
              <TableCell />
              <TableCell className="text-xs">Total</TableCell>
              <TableCell className="text-right font-stat text-xs">
                {formatNumber(data.total)}
              </TableCell>
            </TotalRow>
          }
          renderMobileRow={(row, index) => (
            <MobileRow
              key={row.name}
              index={index}
              title={row.name}
              badge={`${formatNumber(row.count)} terminasi`}
            />
          )}
          mobileTotal={
            <MobileTotal value={`${formatNumber(data.total)} terminasi`} />
          }
        />
      </TableCard>

      <SimpleBarCard
        title="Distribusi Tipe ODP"
        description="Perbandingan jumlah terminasi per tipe ODP."
        items={data.odpTypes.map((row) => ({
          key: row.name,
          label: row.name,
          value: row.count,
        }))}
        total={data.total}
        unit="terminasi"
        maxItems={8}
      />
    </div>
  );
}

export function OperationalReport({ report, periodOptions, canExport }) {
  const [activeTab, setActiveTab] = useState("instalasi");
  const exportHref = buildExportHref(report.periodKey);

  const tabCounts = {
    instalasi: report.instalasi.totalTickets,
    "laporan-khusus": report.laporanKhusus.total,
    gangguan: report.gangguan.total,
    pemeliharaan: report.pemeliharaan?.total ?? 0,
    terminasi: report.terminasi.total,
  };

  const overview = report.overview;
  const typeBreakdownByKey = new Map(
    (overview?.typeBreakdown || []).map((row) => [row.key, row])
  );
  const deltaFor = (key) => typeBreakdownByKey.get(key)?.delta ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Laporan"
        title="Laporan Operasional"
        description={`Rekap periode operasional ${report.periodLabel}. Hanya tiket berstatus selesai (DONE) yang dihitung.`}
        actions={
          canExport ? (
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

      <Card className="overflow-hidden">
        <form
          method="get"
          action="/dashboard/reports/operational"
          className="flex flex-col gap-3 border-b border-border bg-muted/20 p-4 sm:flex-row sm:flex-wrap sm:items-end sm:px-5"
        >
          <div className="w-full space-y-1 sm:w-auto sm:min-w-52">
            <label
              htmlFor="operational-period"
              className="block text-[11px] font-semibold text-foreground"
            >
              Periode Operasional
            </label>
            <select
              id="operational-period"
              name="period"
              defaultValue={report.periodKey}
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10"
            >
              {periodOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <button
              type="submit"
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "h-11 w-full justify-center sm:h-10 sm:w-auto"
              )}
            >
              Terapkan
            </button>
            <Link
              href="/dashboard/reports/operational"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "h-11 w-full justify-center sm:h-10 sm:w-auto"
              )}
            >
              Reset
            </Link>
          </div>
        </form>

        <CardContent className="space-y-4 p-4 sm:p-5">
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard
              title="Total Tiket Selesai"
              value={formatNumber(report.summary.totalTickets)}
              subtitle="Seluruh jenis tiket DONE"
              badge={
                <DeltaBadge delta={overview?.deltaTotalTickets ?? 0} />
              }
              icon={Ticket}
              tone="primary"
              className="p-3.5 sm:p-5"
            />
            <StatCard
              title="Instalasi Baru"
              value={formatNumber(report.summary.instalasiBaru)}
              subtitle={`${formatNumber(report.summary.mitraCount)} mitra reseller`}
              badge={<DeltaBadge delta={deltaFor("INSTALASI")} />}
              icon={Package}
              tone="sky"
              className="p-3.5 sm:p-5"
            />
            <StatCard
              title="Laporan Khusus"
              value={formatNumber(report.summary.laporanKhusus)}
              subtitle="Seluruh jenis laporan khusus"
              badge={<DeltaBadge delta={deltaFor("LAPORAN_KHUSUS")} />}
              icon={ClipboardList}
              tone="purple"
              className="p-3.5 sm:p-5"
            />
            <StatCard
              title="Gangguan"
              value={formatNumber(report.summary.gangguan)}
              subtitle="Tiket maintenance selesai"
              badge={<DeltaBadge delta={deltaFor("MAINTENANCE")} />}
              icon={AlertTriangle}
              tone="warning"
              className="p-3.5 sm:p-5"
            />
            <StatCard
              title="Pemeliharaan"
              value={formatNumber(report.summary.pemeliharaan)}
              subtitle="Tiket pemeliharaan selesai"
              badge={<DeltaBadge delta={deltaFor("PEMELIHARAAN")} />}
              icon={Settings}
              tone="success"
              className="p-3.5 sm:p-5"
            />
            <StatCard
              title="Terminasi"
              value={formatNumber(report.summary.terminasi)}
              subtitle="Tiket terminasi selesai"
              badge={<DeltaBadge delta={deltaFor("TERMINASI")} />}
              icon={Network}
              tone="muted"
              className="p-3.5 sm:p-5"
            />
          </section>

          {overview ? (
            <section className="grid items-start gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
              <CompositionDonutCard
                title="Komposisi Tiket Selesai"
                description={`Distribusi seluruh tiket DONE pada periode ${report.periodLabel}.`}
                items={overview.typeBreakdown.map((row) => ({
                  key: row.key,
                  label: row.label,
                  value: row.count,
                  color: TICKET_TYPE_COLORS[row.key],
                }))}
                total={overview.totalTickets}
                unit="tiket"
                ariaLabel="Grafik donat komposisi jenis tiket selesai"
              />
              <ChartCard
                title="Tren Tiket Selesai Harian"
                description={`Jumlah tiket DONE per hari pada periode ${report.periodLabel}.`}
                badge={`Total ${formatChartNumber(overview.totalTickets)} tiket`}
                icon={BarChart3}
              >
                <StackedTrendChart
                  trend={overview.trend}
                  series={TREND_SERIES}
                  unit="tiket"
                />
              </ChartCard>
            </section>
          ) : null}

          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-muted/30 p-1 sm:flex sm:flex-wrap">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex min-w-0 items-center justify-between gap-1.5 rounded-lg px-2.5 py-2.5 text-left text-[11px] font-semibold transition sm:justify-start sm:gap-2 sm:px-3 sm:py-2 sm:text-xs",
                    active
                      ? "bg-card text-primary shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                    <Icon className="size-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 font-stat text-[10px]",
                      active
                        ? "bg-brand-soft text-primary"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {formatNumber(tabCounts[tab.id])}
                  </span>
                </button>
              );
            })}
          </div>

          {activeTab === "instalasi" ? (
            <InstalasiSection data={report.instalasi} />
          ) : null}
          {activeTab === "laporan-khusus" ? (
            <LaporanKhususSection data={report.laporanKhusus} />
          ) : null}
          {activeTab === "gangguan" ? (
            <GangguanSection data={report.gangguan} />
          ) : null}
          {activeTab === "pemeliharaan" ? (
            <PemeliharaanSection data={report.pemeliharaan} />
          ) : null}
          {activeTab === "terminasi" ? (
            <TerminasiSection data={report.terminasi} />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
