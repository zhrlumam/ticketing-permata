import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Download,
  Inbox,
  MapPin,
  Package,
  Ticket,
} from "lucide-react";
import { MaterialUsageFilters } from "@/components/reports/material-usage-filters";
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

function buildPageHref({ periodKey, type, search, source }, page) {
  const params = new URLSearchParams();
  params.set("period", periodKey);
  if (type && type !== "all") params.set("type", type);
  if (source && source !== "all") params.set("source", source);
  if (search) params.set("search", search);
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

export function MaterialUsageReport({
  data,
  summary,
  periodLabel,
  periodOptions,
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
          <a
            href={exportHref}
            className={cn(
              buttonVariants({ variant: "default", size: "default" })
            )}
          >
            <Download className="size-4" />
            Export Excel
          </a>
        }
      />

      <Card className="overflow-hidden">
        <MaterialUsageFilters
          periodOptions={periodOptions}
          periodKey={periodKey}
          type={type}
          search={search}
          source={source}
        />

        <CardContent className="space-y-4 p-4 sm:p-5">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
              title="Material Berbeda"
              value={summary.itemCount}
              subtitle="Jenis material"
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
            </div>
          </div>

          {summary.topMaterials.length > 0 ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Material Paling Banyak Dipakai
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {summary.topMaterials.map((item) => (
                  <Badge key={item.itemId} variant="secondary">
                    {item.name}
                    {item.resellerName ? ` (${item.resellerName})` : ""}
                    {item.source === "RESELLER" ? " · Reseller" : ""}
                    {item.source === "GUDANG_KANTOR" ? " · Kantor" : ""}:{" "}
                    {item.total} {item.unit}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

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

          {pagination.totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-5">
              <p className="text-[11px] text-muted-foreground">
                Halaman {pagination.page} dari {pagination.totalPages}
              </p>
              <div className="flex items-center gap-1.5">
                <Link
                  href={buildPageHref(
                    { periodKey, type, search, source },
                    Math.max(1, pagination.page - 1)
                  )}
                  aria-disabled={pagination.page <= 1}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "xs" }),
                    pagination.page <= 1 && "pointer-events-none opacity-50"
                  )}
                >
                  Sebelumnya
                </Link>
                <Link
                  href={buildPageHref(
                    { periodKey, type, search, source },
                    Math.min(pagination.totalPages, pagination.page + 1)
                  )}
                  aria-disabled={pagination.page >= pagination.totalPages}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "xs" }),
                    pagination.page >= pagination.totalPages &&
                      "pointer-events-none opacity-50"
                  )}
                >
                  Berikutnya
                  <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
