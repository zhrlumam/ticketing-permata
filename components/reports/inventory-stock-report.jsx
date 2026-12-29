"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  Download,
  MapPin,
  Package,
} from "lucide-react";
import {
  ALL_TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/validations/inventory";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  ChartCard,
  CompositionDonutCard,
  SimpleBarCard,
} from "@/components/reports/operational-charts";
import { TablePagination } from "@/components/reports/table-pagination";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function formatNumber(value) {
  return NUMBER_FORMATTER.format(value ?? 0);
}

function formatTransactionDate(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

function buildExportHref({ search, type }) {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (type && type !== "all") params.set("type", type);
  const query = params.toString();
  return `/api/reports/inventory-stock/export${query ? `?${query}` : ""}`;
}

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-2)",
  "var(--chart-3)",
  "#0EA5E9",
];

function StockLocationCell({ item }) {
  if (!item || item.balances.length === 0) return <span>-</span>;
  return (
    <span className="text-xs text-muted-foreground">
      {item.balances
        .map((balance) => `${balance.locationName}: ${balance.quantity}`)
        .join("; ")}
    </span>
  );
}

function StockTable({ items }) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="Belum ada data material"
        description="Tidak ada material yang cocok dengan filter pencarian ini."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[860px]">
        <TableHeader>
          <TableRow>
            <TableHead>Kode</TableHead>
            <TableHead>Material</TableHead>
            <TableHead>Kategori</TableHead>
            <TableHead>Satuan</TableHead>
            <TableHead className="text-right">Total Stok</TableHead>
            <TableHead>Stok per Gudang</TableHead>
            <TableHead className="text-right">Minimum Stok</TableHead>
            <TableHead>Serial Number</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                {item.code || "-"}
              </TableCell>
              <TableCell className="text-sm font-semibold text-foreground">
                {item.name}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                {item.categoryName || "-"}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {item.unit || "-"}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold text-foreground">
                {item.totalStock || "0"}
              </TableCell>
              <TableCell>
                <StockLocationCell item={item} />
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs text-muted-foreground">
                {item.minimumStock || "0"}
              </TableCell>
              <TableCell className="max-w-[160px] truncate text-xs text-muted-foreground">
                {item.serialNumber || "-"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function TransactionTable({ transactions }) {
  if (transactions.length === 0) {
    return (
      <EmptyState
        title="Belum ada transaksi stok"
        description="Tidak ada transaksi stok yang cocok dengan filter ini."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[900px]">
        <TableHeader>
          <TableRow>
            <TableHead>Tanggal</TableHead>
            <TableHead>Jenis</TableHead>
            <TableHead>Material</TableHead>
            <TableHead className="text-right">Jumlah</TableHead>
            <TableHead>Asal</TableHead>
            <TableHead>Tujuan</TableHead>
            <TableHead>Pengguna</TableHead>
            <TableHead>Catatan</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transactions.map((trx) => (
            <TableRow key={trx.id}>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                {formatTransactionDate(trx.createdAt)}
              </TableCell>
              <TableCell>
                <Badge variant="secondary">
                  {trx.typeLabel || trx.type || "-"}
                </Badge>
              </TableCell>
              <TableCell className="text-sm text-foreground">
                {trx.item?.code ? (
                  <span className="font-stat mr-1 text-primary">
                    {trx.item.code} ·
                  </span>
                ) : null}
                {trx.item?.name || "-"}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold text-foreground">
                {trx.quantity ?? "-"}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                {trx.fromLocation?.name || "-"}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                {trx.toLocation?.name || "-"}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                {trx.createdBy?.name || "-"}
              </TableCell>
              <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                {trx.notes || "-"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function LowStockList({ items }) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-xs text-success">
        Semua material dengan batas minimum stok berada di atas ambang aman.
      </div>
    );
  }
  return (
    <ul className="divide-y divide-border/60">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">
              {item.name}
            </p>
            <p className="font-stat text-[10px] text-muted-foreground">
              {item.code || "-"} · min {item.minimumStockLabel} {item.unit}
            </p>
          </div>
          <Badge variant="warning" className="shrink-0">
            Stok {item.totalStockLabel} {item.unit}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function InventoryStockReport({
  stock,
  transactions,
  summary,
  search,
  type,
  canExport = false,
}) {
  const stockPagination = stock.pagination;
  const transactionPagination = transactions.pagination;
  const chartSummary = summary || {
    totalItems: stockPagination.total,
    activeItems: 0,
    inactiveItems: 0,
    lowStockCount: 0,
    locationsCount: 0,
    categories: [],
    units: [],
    locations: [],
    lowStockItems: [],
    transactionTypes: [],
    transactionTotal: transactionPagination.total,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Laporan"
        title="Laporan Persediaan Material"
        description="Pantau persediaan material, sebaran stok per gudang, material stok menipis, dan riwayat mutasi stok."
        actions={
          canExport ? (
            <Link
              href={buildExportHref({ search, type })}
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "w-full justify-center sm:w-auto"
              )}
            >
              <Download className="size-4" />
              Export Excel
            </Link>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <form
          method="get"
          action="/dashboard/reports/inventory-stock"
          className="flex flex-col gap-3 border-b border-border bg-muted/20 p-4 sm:flex-row sm:flex-wrap sm:items-end sm:px-5"
        >
          <div className="w-full space-y-1 sm:w-72">
            <label
              htmlFor="inventory-report-search"
              className="block text-[11px] font-semibold text-foreground"
            >
              Cari material / kode / serial
            </label>
            <input
              id="inventory-report-search"
              name="search"
              defaultValue={search || ""}
              placeholder="Contoh: Kabel, FO-0001, SN-..."
              className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground outline-none transition hover:border-primary/40 focus:border-primary focus:ring-3 focus:ring-primary/15"
            />
          </div>
          <div className="w-full space-y-1 sm:w-56">
            <label
              htmlFor="inventory-report-type"
              className="block text-[11px] font-semibold text-foreground"
            >
              Jenis transaksi
            </label>
            <select
              id="inventory-report-type"
              name="type"
              defaultValue={type || "all"}
              className="h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-sm text-foreground outline-none transition hover:border-primary/40 focus:border-primary focus:ring-3 focus:ring-primary/15"
            >
              <option value="all">Semua Jenis Transaksi</option>
              {ALL_TRANSACTION_TYPES.map((item) => (
                <option key={item} value={item}>
                  {TRANSACTION_TYPE_LABELS[item] || item}
                </option>
              ))}
            </select>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <Button type="submit" className="h-10 w-full sm:w-auto">
              Terapkan
            </Button>
            <Link
              href="/dashboard/reports/inventory-stock"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "h-10 w-full justify-center sm:w-auto"
              )}
            >
              Reset
            </Link>
          </div>
        </form>

        <CardContent className="space-y-4 p-4 sm:p-5">
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard
              title="Total Material"
              value={formatNumber(chartSummary.totalItems)}
              subtitle="Seluruh material terdaftar"
              icon={Package}
              tone="primary"
            />
            <StatCard
              title="Material Aktif"
              value={formatNumber(chartSummary.activeItems)}
              subtitle={`${formatNumber(chartSummary.inactiveItems)} nonaktif`}
              icon={Boxes}
              tone="sky"
            />
            <StatCard
              title="Stok Menipis"
              value={formatNumber(chartSummary.lowStockCount)}
              subtitle="Menyentuh batas minimum"
              icon={AlertTriangle}
              tone="warning"
            />
            <StatCard
              title="Gudang Aktif"
              value={formatNumber(chartSummary.locationsCount)}
              subtitle="Lokasi penyimpanan stok"
              icon={MapPin}
              tone="purple"
            />
            <StatCard
              title="Transaksi Stok"
              value={formatNumber(chartSummary.transactionTotal)}
              subtitle="Sesuai filter transaksi"
              icon={ArrowLeftRight}
              tone="success"
            />
          </section>

          <section className="grid items-start gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
            <CompositionDonutCard
              title="Status Material"
              description="Perbandingan material aktif dan nonaktif."
              items={[
                {
                  key: "aktif",
                  label: "Aktif",
                  value: chartSummary.activeItems,
                  color: "var(--chart-4)",
                },
                {
                  key: "nonaktif",
                  label: "Nonaktif",
                  value: chartSummary.inactiveItems,
                  color: "var(--chart-5)",
                },
              ]}
              total={chartSummary.totalItems}
              unit="material"
              ariaLabel="Grafik donat status material"
            />
            <SimpleBarCard
              title="Material per Kategori"
              description="Jumlah material pada setiap kategori persediaan."
              items={chartSummary.categories.map((row, index) => ({
                key: row.key,
                label: row.name,
                value: row.count,
                color: CHART_COLORS[index % CHART_COLORS.length],
              }))}
              total={chartSummary.totalItems}
              unit="material"
              maxItems={10}
            />
          </section>

          <section className="grid items-start gap-4 lg:grid-cols-3">
            <SimpleBarCard
              title="Material per Satuan"
              description="Jumlah material berdasarkan satuan stok."
              items={chartSummary.units.map((row, index) => ({
                key: row.key,
                label: `${row.name} · stok ${row.totalStockLabel}`,
                value: row.count,
                color: CHART_COLORS[index % CHART_COLORS.length],
              }))}
              total={chartSummary.totalItems}
              unit="material"
              maxItems={8}
            />
            <SimpleBarCard
              title="Sebaran Material per Gudang"
              description="Jumlah material yang memiliki saldo stok di gudang."
              items={chartSummary.locations.map((row, index) => ({
                key: row.key,
                label: row.name,
                value: row.count,
                color: CHART_COLORS[index % CHART_COLORS.length],
              }))}
              total={chartSummary.locations.reduce(
                (sum, row) => sum + row.count,
                0
              )}
              unit="material"
              maxItems={8}
            />
            <CompositionDonutCard
              title="Jenis Transaksi Stok"
              description="Komposisi mutasi stok sesuai filter jenis transaksi."
              items={chartSummary.transactionTypes.map((row, index) => ({
                key: row.key,
                label: row.name,
                value: row.count,
                color: CHART_COLORS[index % CHART_COLORS.length],
              }))}
              total={chartSummary.transactionTotal}
              unit="transaksi"
              ariaLabel="Grafik donat jenis transaksi stok"
            />
          </section>

          <ChartCard
            title="Material Stok Menipis"
            description="Material aktif yang saldonya sudah menyentuh batas minimum atau belum memiliki saldo."
            badge={`${formatNumber(chartSummary.lowStockCount)} material`}
            icon={AlertTriangle}
          >
            <LowStockList items={chartSummary.lowStockItems} />
          </ChartCard>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Laporan Persediaan Material</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Daftar material beserta total stok dan rincian stok per gudang.
            </p>
          </div>
          <Badge variant="outline">
            {formatNumber(stockPagination.total)} material
          </Badge>
        </CardHeader>
        <CardContent className="p-0">
          <StockTable items={stock.items} />
          <div className="border-t border-border p-4">
            <TablePagination
              total={stockPagination.total}
              page={stockPagination.page}
              pageSize={stockPagination.limit}
              totalPages={stockPagination.totalPages}
              hrefBase="/dashboard/reports/inventory-stock"
              hrefParams={{ search, type }}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Riwayat Transaksi Stok</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Riwayat mutasi stok: tanggal, jenis transaksi, jumlah, asal,
              tujuan, pengguna, dan catatan.
            </p>
          </div>
          <Badge variant="outline">
            {formatNumber(transactionPagination.total)} transaksi
          </Badge>
        </CardHeader>
        <CardContent className="p-0">
          <TransactionTable transactions={transactions.items} />
          <div className="border-t border-border p-4">
            <TablePagination
              total={transactionPagination.total}
              page={transactionPagination.page}
              pageSize={transactionPagination.limit}
              totalPages={transactionPagination.totalPages}
              hrefBase="/dashboard/reports/inventory-stock"
              hrefParams={{ search, type }}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
