"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  Download,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  EntriesSelector,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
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

const BAR_COLORS = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
];

function formatNumber(value) {
  return NUMBER_FORMATTER.format(value ?? 0);
}

function formatRupiah(value) {
  return RUPIAH_FORMATTER.format(value ?? 0);
}

function formatPercent(value) {
  return `${PERCENT_FORMATTER.format(value ?? 0)}%`;
}

function ResellerBarChart({ rows, total }) {
  const max = rows[0]?.total || 0;

  if (rows.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-xs text-muted-foreground sm:px-5">
        Belum ada data omset pada periode ini.
      </p>
    );
  }

  return (
    <ul className="space-y-3 px-4 py-4 sm:px-5">
      {rows.map((row, index) => (
        <li key={row.name}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-xs font-semibold text-foreground">
              {row.name}
            </span>
            <span className="shrink-0 font-stat text-xs text-muted-foreground">
              {formatNumber(row.count)} pelanggan · {formatPercent(row.share)}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <div className="h-3.5 flex-1 overflow-hidden rounded-md bg-muted/60">
              <div
                className={cn(
                  "h-full rounded-md transition-all",
                  BAR_COLORS[index % BAR_COLORS.length]
                )}
                style={{
                  width: max > 0 ? `${Math.max((row.total / max) * 100, 1.5)}%` : "0%",
                }}
              />
            </div>
            <span className="w-36 shrink-0 text-right font-stat text-xs font-semibold text-foreground sm:w-44">
              {formatRupiah(row.total)}
            </span>
          </div>
        </li>
      ))}
      <li className="border-t border-border pt-3 text-xs text-muted-foreground">
        Total {formatRupiah(total)} dari {rows.length} reseller
      </li>
    </ul>
  );
}

function TrendChart({ trend }) {
  const max = Math.max(...trend.map((item) => item.totalAmount), 0);

  if (trend.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-xs text-muted-foreground sm:px-5">
        Belum ada riwayat omset.
      </p>
    );
  }

  return (
    <div className="flex h-44 items-end gap-2 px-4 pb-4 pt-6 sm:gap-3 sm:px-5">
      {trend.map((item, index) => (
        <div
          key={item.periodKey}
          className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
          title={`${item.periodLabel}: ${formatRupiah(item.totalAmount)} (${formatNumber(item.entryCount)} pelanggan)`}
        >
          <span className="max-w-full truncate font-stat text-[10px] text-muted-foreground">
            {Math.round(item.totalAmount / 1000000)}jt
          </span>
          <div
            className={cn(
              "w-full max-w-10 rounded-t-md",
              index === trend.length - 1 ? "bg-chart-1" : "bg-chart-3"
            )}
            style={{
              height: `${max > 0 ? Math.max((item.totalAmount / max) * 100, 3) : 3}%`,
              minHeight: 6,
            }}
          />
          <span className="max-w-full truncate text-[10px] font-medium text-muted-foreground">
            {item.periodLabel.split(" ").slice(0, 2).join(" ")}
          </span>
        </div>
      ))}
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
        <div className="overflow-x-auto">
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
                    <TableCell className="text-xs text-foreground">{row.name}</TableCell>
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
      </CardContent>
    </Card>
  );
}

function UploadOmsetCard({ canUpload, defaultPeriod, hasDataForPeriod }) {
  const router = useRouter();
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [period, setPeriod] = useState(defaultPeriod || "");
  const [status, setStatus] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  if (!canUpload) return null;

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
      router.refresh();
    } catch {
      setStatus({ type: "error", message: "Upload omset gagal. Periksa koneksi lalu coba lagi." });
    } finally {
      setIsUploading(false);
    }
  }

  const inputClass =
    "h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15";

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
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="w-full space-y-1 sm:w-44">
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
          <div className="w-full space-y-1 sm:min-w-72 sm:flex-1 sm:max-w-md">
            <label htmlFor="revenue-file" className="block text-[11px] font-semibold">
              File Excel (.xlsx)
            </label>
            <input
              id="revenue-file"
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={isUploading}
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "disabled:cursor-not-allowed disabled:opacity-60"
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
        title="Ganti Data Periode Ini?"
        description="Periode ini sudah ada data omset. Upload akan menggantikan data sebelumnya secara permanen."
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
    <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <EntriesSelector
        value={limit}
        onChange={(value) => onLimitChange(value)}
      />
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Search:</span>
        <SearchInput
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onClear={() => onQueryChange("")}
          placeholder={placeholder}
          ariaLabel={ariaLabel}
          className="w-full sm:w-72"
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
          <div className="overflow-x-auto">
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

function CustomerComparisonCard({ comparison, periodLabel }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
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
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">No</TableHead>
                    <TableHead>Nama Pelanggan</TableHead>
                    <TableHead>Username</TableHead>
                    <TableHead>Reseller</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Paket</TableHead>
                    <TableHead className="text-right">
                      Bayar Terakhir ({comparison.previousPeriodLabel})
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((customer, index) => (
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
                      <TableCell className="text-right font-stat text-xs font-semibold text-warning">
                        {formatRupiah(customer.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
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

function DeletePeriodButton({ periodKey, periodLabel, entryCount, totalAmount }) {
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
        className={cn(buttonVariants({ variant: "destructive", size: "default" }))}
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
            <a href={exportHref} className={cn(buttonVariants({ variant: "default", size: "default" }))}>
              <Download className="size-4" />
              Export Excel
            </a>
          ) : null
        }
      />

      <UploadOmsetCard
        canUpload={canUpload}
        defaultPeriod={report.periodKey}
        hasDataForPeriod={report.hasData}
      />

      {report.hasData ? (
        <>
          <Card className="overflow-hidden">
            <form
              method="get"
              action="/dashboard/reports/revenue"
              className="flex flex-col gap-3 border-b border-border bg-muted/20 p-4 sm:flex-row sm:flex-wrap sm:items-end sm:px-5"
            >
              <div className="w-full space-y-1 sm:w-auto sm:min-w-52">
                <label htmlFor="revenue-period" className="block text-[11px] font-semibold">
                  Periode Omset
                </label>
                <select
                  id="revenue-period"
                  name="period"
                  defaultValue={report.periodKey}
                  className="h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                >
                  {report.periodOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <button
                  type="submit"
                  className={cn(buttonVariants({ variant: "default", size: "default" }))}
                >
                  Terapkan
                </button>
                <Link
                  href="/dashboard/reports/revenue"
                  className={cn(buttonVariants({ variant: "outline", size: "default" }))}
                >
                  Reset
                </Link>
                {canDelete ? (
                  <DeletePeriodButton
                    periodKey={report.periodKey}
                    periodLabel={report.periodLabel}
                    entryCount={report.summary.entryCount}
                    totalAmount={report.summary.totalAmount}
                  />
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground sm:ml-auto">
                {report.import.fileName} · oleh {report.import.uploadedByName}
              </p>
            </form>

            <CardContent className="space-y-4 p-4 sm:p-5">
              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
