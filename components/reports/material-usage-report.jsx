"use client";

import Link from "next/link";
import {
  Boxes,
  Download,
  Inbox,
  MapPin,
  Package,
  Ticket,
} from "lucide-react";
import { MaterialUsageFilters } from "@/components/reports/material-usage-filters";
import {
  CHART_PALETTE,
  ChartCard,
  CompositionDonutCard,
  HorizontalBarList,
  SimpleBarCard,
  TICKET_TYPE_COLORS,
} from "@/components/reports/operational-charts";
import { TablePagination } from "@/components/reports/table-pagination";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/states";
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
import { cn } from "@/lib/utils";

function buildPageHref({ periodKey, type, search, source }, page, limit) {
  const params = new URLSearchParams();
  params.set("period", periodKey);
  if (type && type !== "all") params.set("type", type);
  if (source && source !== "all") params.set("source", source);
  if (search) params.set("search", search);
  params.set("limit", String(limit));
  params.set("page", String(page));
  return `/dashboard/reports/material-usage?${params.toString()}`;
}

function buildExportHref({ periodKey, type, search, source }) {
  const params = new URLSearchParams();
  params.set("period", periodKey);
  if (type && type !== "all") params.set("type", type);
  if (source && source !== "all") params.set("source", source);
  if (search) params.set("search", search);
  return `/api/reports/material-usage/export?${params.toString()}`;
}

function ResellerMaterialSection({ summary }) {
  const { resellers, materials, resellerColumns, totals } = summary;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle>Rekap Pemakaian Material per Mitra (Reseller)</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Seluruh pemakaian material pada tiket pelanggan mitra reseller, baik
            dari gudang kantor maupun gudang reseller. Jumlah bersih setelah
            retur.
          </p>
        </div>
        <Badge variant="outline">{totals.resellerCount} mitra</Badge>
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        {resellers.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="Belum ada pemakaian material mitra"
            description="Belum ada pemakaian material pada tiket pelanggan mitra reseller untuk periode dan filter ini."
            className="py-10"
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto border-b border-border md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reseller</TableHead>
                    <TableHead className="text-right">Tiket</TableHead>
                    <TableHead className="text-right">Pemakaian</TableHead>
                    <TableHead>Material yang Dipakai</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {resellers.map((reseller) => (
                    <TableRow key={reseller.key}>
                      <TableCell className="whitespace-nowrap text-xs font-semibold text-foreground">
                        {reseller.name}
                      </TableCell>
                      <TableCell className="text-right font-stat text-xs">
                        {reseller.ticketCount}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right font-stat text-xs text-muted-foreground">
                        <span className="block">{reseller.lineCount} baris</span>
                        <span className="block text-[10px]">
                          Kantor {reseller.officeLineCount ?? 0} · Reseller{" "}
                          {reseller.resellerLineCount ?? 0}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {reseller.items.map((item) => (
                            <Badge key={item.key} variant="outline">
                              {item.name} · {item.quantityLabel} {item.unit}
                              {item.returnedTotal > 0
                                ? ` (retur ${item.returnedLabel})`
                                : ""}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y divide-border border-b border-border md:hidden">
              {resellers.map((reseller) => (
                <div key={reseller.key} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-sm font-semibold text-foreground">
                      {reseller.name}
                    </p>
                    <Badge variant="secondary" className="shrink-0">
                      {reseller.ticketCount} tiket
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {reseller.lineCount} baris pemakaian · Kantor{" "}
                    {reseller.officeLineCount ?? 0} · Reseller{" "}
                    {reseller.resellerLineCount ?? 0}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {reseller.items.map((item) => (
                      <Badge key={item.key} variant="outline">
                        {item.name} · {item.quantityLabel} {item.unit}
                        {item.returnedTotal > 0
                          ? ` (retur ${item.returnedLabel})`
                          : ""}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Matriks Material × Mitra (Reseller)
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Angka bersih setelah dikurangi retur yang terhubung ke
                pemakaian mitra tersebut, gabungan gudang kantor dan gudang
                reseller.
              </p>
              <div className="mt-2 hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Material</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      {resellerColumns.map((column) => (
                        <TableHead
                          key={column.key}
                          className="whitespace-nowrap text-right"
                        >
                          {column.name}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {materials.map((material) => (
                      <TableRow key={material.key}>
                        <TableCell className="text-xs text-foreground">
                          <span className="font-stat mr-1 text-primary">
                            {material.code || "-"}
                          </span>
                          {material.name}
                          <span className="ml-1 text-muted-foreground">
                            ({material.unit})
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right font-stat text-xs font-semibold">
                          {material.totalLabel}
                        </TableCell>
                        {resellerColumns.map((column) => (
                          <TableCell
                            key={column.key}
                            className="text-right font-stat text-xs"
                          >
                            {material.byReseller[column.key] ?? "-"}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/40 font-semibold hover:bg-muted/40">
                      <TableCell className="text-xs">Total</TableCell>
                      <TableCell className="whitespace-nowrap text-right font-stat text-xs">
                        {totals.totalByUnit
                          .map((entry) => `${entry.totalLabel} ${entry.unit}`)
                          .join(" · ") || "-"}
                      </TableCell>
                      {resellerColumns.map((column) => {
                        const reseller = resellers.find(
                          (item) => item.key === column.key
                        );
                        return (
                          <TableCell
                            key={column.key}
                            className="whitespace-nowrap text-right font-stat text-xs"
                          >
                            {reseller?.totalByUnit
                              .map(
                                (entry) => `${entry.totalLabel} ${entry.unit}`
                              )
                              .join(" · ") || "-"}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div className="mt-2 space-y-2 md:hidden">
                {materials.map((material) => (
                  <div
                    key={material.key}
                    className="rounded-xl border border-border bg-background/60 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 font-semibold text-foreground">
                        <span className="font-stat mr-1 text-primary">
                          {material.code || "-"}
                        </span>
                        {material.name}
                        <span className="ml-1 font-normal text-muted-foreground">
                          ({material.unit})
                        </span>
                      </p>
                      <span className="font-stat shrink-0 font-semibold">
                        {material.totalLabel}
                      </span>
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                      {resellerColumns.map((column) => (
                        <div
                          key={column.key}
                          className="flex items-center justify-between gap-2"
                        >
                          <dt className="min-w-0 truncate text-muted-foreground">
                            {column.name}
                          </dt>
                          <dd className="font-stat font-medium">
                            {material.byReseller[column.key] ?? "-"}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
                <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs">
                  <div className="flex items-start justify-between gap-2 font-semibold">
                    <span>Total</span>
                    <span className="font-stat text-right">
                      {totals.totalByUnit
                        .map((entry) => `${entry.totalLabel} ${entry.unit}`)
                        .join(" · ") || "-"}
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                    {resellerColumns.map((column) => {
                      const reseller = resellers.find(
                        (item) => item.key === column.key
                      );
                      return (
                        <div
                          key={column.key}
                          className="flex items-center justify-between gap-2"
                        >
                          <dt className="min-w-0 truncate text-muted-foreground">
                            {column.name}
                          </dt>
                          <dd className="font-stat text-right font-medium">
                            {reseller?.totalByUnit
                              .map((entry) => `${entry.totalLabel} ${entry.unit}`)
                              .join(" · ") || "-"}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function MaterialUsageReport({
  data,
  summary,
  resellerSummary,
  periodLabel,
  periodOptions,
  canExport = false,
}) {
  const { items, pagination, periodKey, type, search, source } = data;
  const exportHref = buildExportHref({ periodKey, type, search, source });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Laporan"
        title="Laporan Penggunaan Material"
        description={`Periode operasional: ${periodLabel}. Data berasal dari pemakaian material pada tiket.`}
        actions={
          canExport ? (
            <a
              href={exportHref}
              className={cn(
                buttonVariants({ variant: "default", size: "default" })
              )}
            >
              <Download className="size-4" />
              Export Excel
            </a>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <MaterialUsageFilters
          periodOptions={periodOptions}
          periodKey={periodKey}
          type={type}
          search={search}
          source={source}
          limit={pagination.limit}
        />

        <CardContent className="space-y-4 p-4 sm:p-5">
          <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard
              title="Pemakaian Material"
              value={summary.usageCount}
              subtitle="Baris pemakaian"
              icon={Package}
              tone="primary"
            />
            <StatCard
              title="Tiket dengan Material"
              value={summary.ticketCount}
              subtitle="Tiket terkait"
              icon={Ticket}
              tone="sky"
            />
            <StatCard
              title="Jenis Material"
              value={summary.itemCount}
              subtitle="Unik per sumber"
              icon={Boxes}
              tone="purple"
            />
            <StatCard
              title="Gudang Terlibat"
              value={summary.locationCount}
              subtitle="Gudang asal material"
              icon={MapPin}
              tone="warning"
            />
          </section>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">
              Jenis Material
            </span>{" "}
            menghitung material unik per sumber (Gudang Kantor dan Reseller).
            Material yang sama dari dua sumber dihitung terpisah.
          </p>

          <section className="grid items-start gap-4 lg:grid-cols-3">
            <CompositionDonutCard
              title="Sumber Material"
              description="Perbandingan baris pemakaian dari gudang kantor dan reseller."
              items={[
                {
                  key: "GUDANG_KANTOR",
                  label: "Gudang Kantor",
                  value: summary.officeCount || 0,
                  color: "var(--chart-1)",
                },
                {
                  key: "RESELLER",
                  label: "Reseller",
                  value: summary.resellerCount || 0,
                  color: "var(--chart-2)",
                },
              ]}
              total={summary.usageCount}
              unit="baris"
              ariaLabel="Grafik donat sumber material"
            />
            <SimpleBarCard
              title="Pemakaian per Jenis Tiket"
              description="Jumlah baris pemakaian material pada tiap jenis tiket."
              items={(summary.byTicketType || []).map((row, index) => ({
                key: row.key,
                label: row.name,
                value: row.count,
                color:
                  TICKET_TYPE_COLORS[row.key] ||
                  CHART_PALETTE[index % CHART_PALETTE.length],
              }))}
              total={summary.usageCount}
              unit="baris"
              maxItems={8}
            />
            <SimpleBarCard
              title="Sebaran Gudang Material"
              description="Jumlah baris pemakaian material per gudang asal."
              items={(summary.byLocation || []).map((row, index) => ({
                key: row.key,
                label: row.name,
                value: row.count,
                color: CHART_PALETTE[index % CHART_PALETTE.length],
              }))}
              total={summary.usageCount}
              unit="baris"
              maxItems={8}
            />
          </section>

          <ChartCard
            title="Material Paling Banyak Dipakai"
            description="Peringkat material berdasarkan jumlah baris pemakaian (Kantor dan Reseller dihitung per sumber)."
            badge={`${summary.itemCount} jenis material`}
            icon={Package}
          >
            <HorizontalBarList
              items={(summary.materialRanking || []).map((item, index) => ({
                key: item.key,
                label: `${item.name} · ${item.sourceLabel}${
                  item.resellerName ? ` (${item.resellerName})` : ""
                } · ${item.totalLabel} ${item.unit}`,
                value: item.lines,
                color: CHART_PALETTE[index % CHART_PALETTE.length],
              }))}
              unit="baris"
              maxItems={8}
              emptyText="Belum ada pemakaian material pada filter ini."
            />
          </ChartCard>

          <div className="grid gap-3 rounded-xl border border-border bg-muted/20 p-3.5 md:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Total per Satuan
              </p>
              {summary.totalsByUnit.length === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Belum ada pemakaian.
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {summary.totalsByUnit.map((item) => (
                    <Badge key={item.unit} variant="outline">
                      {item.total} {item.unit}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Status Stok
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant="success">
                  {summary.deductedCount} sudah dikurangi
                </Badge>
                <Badge variant="warning">
                  {summary.pendingCount} belum dikurangi
                </Badge>
                <Badge variant="outline">
                  Kantor: {summary.officeCount || 0} baris
                </Badge>
                <Badge variant="secondary">
                  Reseller: {summary.resellerCount || 0} baris
                </Badge>
              </div>
              {summary.resellerCount > 0 ? (
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  Material reseller tetap tercatat di laporan tanpa memotong
                  stok gudang kantor.
                </p>
              ) : null}
            </div>
          </div>

        </CardContent>
      </Card>

      <ResellerMaterialSection summary={resellerSummary} />

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Detail Pemakaian Material</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {pagination.total} baris pada periode ini.
            </p>
          </div>
          <Badge variant="outline">{pagination.total} baris</Badge>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {items.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="Belum ada pemakaian material"
              description="Tidak ada data yang sesuai dengan periode, jenis tiket, atau pencarian."
              className="py-12"
            />
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Tiket</TableHead>
                      <TableHead>Jenis</TableHead>
                      <TableHead>Pelanggan / Aktivitas</TableHead>
                      <TableHead>Teknisi</TableHead>
                      <TableHead>Material</TableHead>
                      <TableHead>Gudang</TableHead>
                      <TableHead>Jumlah</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Catatan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {item.dateLabel}
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/dashboard/tickets/${item.ticketId}`}
                            className="font-stat text-xs font-semibold text-primary hover:underline"
                          >
                            {item.ticketNumber}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {item.ticketTypeLabel}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-48 truncate text-xs text-foreground">
                          {item.customerName}
                        </TableCell>
                        <TableCell className="max-w-40 truncate text-xs text-muted-foreground">
                          {item.technicians.length > 0
                            ? item.technicians.join(", ")
                            : "Belum diambil"}
                        </TableCell>
                        <TableCell className="text-xs text-foreground">
                          <span className="font-stat mr-1 text-primary">
                            {item.itemCode || "-"}
                          </span>
                          {item.itemName}
                          {item.resellerName ? (
                            <span className="ml-1 text-muted-foreground">
                              · {item.resellerName}
                            </span>
                          ) : item.categoryName ? (
                            <span className="ml-1 text-muted-foreground">
                              · {item.categoryName}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.locationName ||
                            (item.source === "RESELLER"
                              ? "Gudang Reseller"
                              : "-")}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-stat text-xs font-semibold text-foreground">
                          {item.quantity} {item.itemUnit}
                        </TableCell>
                        <TableCell>
                          {item.source === "RESELLER" ? (
                            <Badge variant="secondary">Material Reseller</Badge>
                          ) : (
                            <Badge
                              variant={item.isDeducted ? "success" : "warning"}
                            >
                              {item.isDeducted
                                ? "Sudah dikurangi"
                                : "Belum dikurangi"}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="max-w-48 truncate text-xs text-muted-foreground">
                          {item.notes || "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y divide-border md:hidden">
                {items.map((item) => (
                  <div key={item.id} className="space-y-2 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/dashboard/tickets/${item.ticketId}`}
                        className="font-stat text-xs font-semibold text-primary hover:underline"
                      >
                        {item.ticketNumber}
                      </Link>
                      <Badge variant="secondary">
                        {item.ticketTypeLabel}
                      </Badge>
                      {item.source === "RESELLER" ? (
                        <Badge variant="secondary">Material Reseller</Badge>
                      ) : (
                        <Badge
                          variant={item.isDeducted ? "success" : "warning"}
                        >
                          {item.isDeducted
                            ? "Sudah dikurangi"
                            : "Belum dikurangi"}
                        </Badge>
                      )}
                    </div>

                    <p className="truncate text-sm font-medium text-foreground">
                      {item.customerName}
                    </p>

                    <div className="rounded-xl border border-border bg-muted/20 p-3 text-xs">
                      <p className="font-semibold text-foreground">
                        <span className="font-stat mr-1 text-primary">
                          {item.itemCode || "-"}
                        </span>
                        {item.itemName}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        {item.quantity} {item.itemUnit} ·{" "}
                        {item.locationName ||
                          (item.source === "RESELLER"
                            ? "Gudang Reseller"
                            : "-")}
                      </p>
                      {item.resellerName ? (
                        <p className="mt-0.5 text-muted-foreground">
                          Reseller: {item.resellerName}
                        </p>
                      ) : item.categoryName ? (
                        <p className="mt-0.5 text-muted-foreground">
                          Kategori: {item.categoryName}
                        </p>
                      ) : null}
                      {item.notes ? (
                        <p className="mt-0.5 text-muted-foreground">
                          Catatan: {item.notes}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>{item.dateLabel}</span>
                      <span className="truncate">
                        {item.technicians.length > 0
                          ? item.technicians.join(", ")
                          : "Belum diambil"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {pagination.total > 0 ? (
            <div className="border-t border-border px-4 py-3 sm:px-5">
              <TablePagination
                total={pagination.total}
                page={pagination.page}
                pageSize={pagination.limit}
                totalPages={pagination.totalPages}
                hrefBase="/dashboard/reports/material-usage"
                hrefParams={{ period: periodKey, type, source, search }}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
