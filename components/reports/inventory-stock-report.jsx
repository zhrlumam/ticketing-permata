import Link from "next/link";
import { Download } from "lucide-react";
import {
  ALL_TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/validations/inventory";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TablePagination } from "@/components/reports/table-pagination";
import { EmptyState } from "@/components/shared/states";
import { Button, buttonVariants } from "@/components/ui/button";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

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
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Kode</TableHead>
          <TableHead>Material</TableHead>
          <TableHead>Kategori</TableHead>
          <TableHead>Satuan</TableHead>
          <TableHead>Total Stok</TableHead>
          <TableHead>Stok per Gudang</TableHead>
          <TableHead>Minimum Stok</TableHead>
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
            <TableCell className="text-xs text-muted-foreground">
              {item.categoryName || "-"}
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {item.unit || "-"}
            </TableCell>
            <TableCell className="font-stat text-xs font-semibold text-foreground">
              {item.totalStock || "0"}
            </TableCell>
            <TableCell>
              <StockLocationCell item={item} />
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {item.minimumStock || "0"}
            </TableCell>
            <TableCell className="max-w-[160px] truncate text-xs text-muted-foreground">
              {item.serialNumber || "-"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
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
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Tanggal</TableHead>
          <TableHead>Jenis</TableHead>
          <TableHead>Material</TableHead>
          <TableHead>Jumlah</TableHead>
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
              <span className="text-xs font-medium text-foreground">
                {trx.typeLabel || trx.type || "-"}
              </span>
            </TableCell>
            <TableCell className="text-sm text-foreground">
              {trx.item?.code ? `${trx.item.code} · ` : ""}
              {trx.item?.name || "-"}
            </TableCell>
            <TableCell className="font-stat text-xs font-semibold text-foreground">
              {trx.quantity ?? "-"}
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {trx.fromLocation?.name || "-"}
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {trx.toLocation?.name || "-"}
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {trx.createdBy?.name || "-"}
            </TableCell>
            <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
              {trx.notes || "-"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function InventoryStockReport({ stock, transactions, search, type }) {
  const stockPagination = stock.pagination;
  const transactionPagination = transactions.pagination;

  return (
    <div className="space-y-6">
      <form
        method="get"
        action="/dashboard/reports/inventory-stock"
        className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 p-4 sm:flex-row sm:flex-wrap sm:items-end sm:px-5"
      >
        <div className="w-full space-y-1 sm:w-64">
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
            className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/15"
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
            className="h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/15 sm:w-56"
          >
            <option value="all">Semua Jenis Transaksi</option>
            {ALL_TRANSACTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {TRANSACTION_TYPE_LABELS[t] || t}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit">Terapkan</Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Laporan ini memuatkan laporan persediaan material dan riwayat
          transaksi stok. Gunakan export untuk mendapatkan file Excel.
        </p>
        <Link
          href={buildExportHref({ search, type })}
          className={buttonVariants({ variant: "outline" })}
        >
          <Download className="size-4" />
          Export ke Excel
        </Link>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Laporan Persediaan Material</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Daftar material beserta total stok dan rincian stok per gudang.
          </p>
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
        <CardHeader>
          <CardTitle>Riwayat Transaksi Stok</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Riwayat mutasi stok: tanggal, jenis transaksi, jumlah, asal,
            tujuan, pengguna, dan catatan.
          </p>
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
