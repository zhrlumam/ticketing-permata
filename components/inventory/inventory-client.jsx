"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  History,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Plus,
  RefreshCw,
} from "lucide-react";
import {
  InventoryItemDialog,
  StockMutationDialog,
} from "@/components/inventory/inventory-dialogs";
import {
  FilterDropdown,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import {
  INVENTORY_TRANSACTION_LABELS,
  INVENTORY_TRANSACTION_TYPES,
} from "@/lib/inventory-constants";
import { cn } from "@/lib/utils";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

export function InventoryClient({
  initialItems,
  initialTransactions,
  categories,
  locations,
  canManageInventory,
  canMutateStock,
}) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState("items");

  const [items, setItems] = useState(initialItems.items);
  const [itemsPagination, setItemsPagination] = useState(initialItems.pagination);
  const [summary, setSummary] = useState(initialItems.summary);
  const [itemSearch, setItemSearch] = useState("");
  const [debouncedItemSearch, setDebouncedItemSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [locationId, setLocationId] = useState("all");
  const [itemPage, setItemPage] = useState(1);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemsError, setItemsError] = useState("");

  const [transactions, setTransactions] = useState(initialTransactions.items);
  const [txPagination, setTxPagination] = useState(initialTransactions.pagination);
  const [txSearch, setTxSearch] = useState("");
  const [debouncedTxSearch, setDebouncedTxSearch] = useState("");
  const [txType, setTxType] = useState("all");
  const [txPage, setTxPage] = useState(1);
  const [txLoading, setTxLoading] = useState(false);
  const [txError, setTxError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [mutateOpen, setMutateOpen] = useState(false);
  const [mutateItemId, setMutateItemId] = useState("");

  const isFirstItemsRender = useRef(true);
  const isFirstTxRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedItemSearch(itemSearch.trim()), 300);
    return () => clearTimeout(timer);
  }, [itemSearch]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedTxSearch(txSearch.trim()), 300);
    return () => clearTimeout(timer);
  }, [txSearch]);

  const fetchItems = useCallback(
    async ({ page, search, catId, locId, signal } = {}) => {
      setItemsLoading(true);
      setItemsError("");
      try {
        const params = new URLSearchParams({
          page: String(page ?? itemPage),
          limit: "15",
          categoryId: catId ?? categoryId,
          locationId: locId ?? locationId,
        });
        const q = search ?? debouncedItemSearch;
        if (q) params.set("search", q);

        const res = await fetch(`/api/inventory/items?${params.toString()}`, {
          signal,
        });
        const payload = await res.json();
        if (!res.ok || !payload.success) {
          setItemsError(payload.message || "Gagal memuat data material.");
          return;
        }
        setItems(payload.data);
        setItemsPagination(payload.pagination);
        setSummary(payload.summary);
      } catch (err) {
        if (err.name === "AbortError") return;
        setItemsError("Terjadi kesalahan saat mengambil data material.");
      } finally {
        setItemsLoading(false);
      }
    },
    [itemPage, categoryId, locationId, debouncedItemSearch]
  );

  const fetchTransactions = useCallback(
    async ({ page, search, type, signal } = {}) => {
      setTxLoading(true);
      setTxError("");
      try {
        const params = new URLSearchParams({
          page: String(page ?? txPage),
          limit: "15",
          type: type ?? txType,
        });
        const q = search ?? debouncedTxSearch;
        if (q) params.set("search", q);

        const res = await fetch(
          `/api/inventory/transactions?${params.toString()}`,
          { signal }
        );
        const payload = await res.json();
        if (!res.ok || !payload.success) {
          setTxError(payload.message || "Gagal memuat riwayat transaksi.");
          return;
        }
        setTransactions(payload.data);
        setTxPagination(payload.pagination);
      } catch (err) {
        if (err.name === "AbortError") return;
        setTxError("Terjadi kesalahan saat mengambil riwayat transaksi.");
      } finally {
        setTxLoading(false);
      }
    },
    [txPage, txType, debouncedTxSearch]
  );

  useEffect(() => {
    if (isFirstItemsRender.current) {
      isFirstItemsRender.current = false;
      return;
    }
    const controller = new AbortController();
    fetchItems({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchItems]);

  useEffect(() => {
    if (isFirstTxRender.current) {
      isFirstTxRender.current = false;
      return;
    }
    const controller = new AbortController();
    fetchTransactions({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchTransactions]);

  function handleSuccessRefresh(message) {
    if (message) toast.success(message);
    fetchItems();
    fetchTransactions();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Material &amp; Stok"
        description="Kelola master material, kategori Retail &amp; Serpo, lokasi stok (Kantor, MGR, Server), dan riwayat transaksi."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canMutateStock ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMutateItemId("");
                  setMutateOpen(true);
                }}
                disabled={items.length === 0}
              >
                <ArrowLeftRight className="size-4" />
                Mutasi Stok
              </Button>
            ) : null}
            {canManageInventory ? (
              <Button type="button" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                Tambah Material
              </Button>
            ) : null}
          </div>
        }
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Material"
          value={summary.total}
          subtitle={`${summary.active} aktif`}
          icon={Package}
          tone="primary"
        />
        <StatCard
          title="Kategori"
          value={categories.length}
          subtitle={categories.map((c) => c.name).join(" · ") || "-"}
          icon={Package}
          tone="purple"
        />
        <StatCard
          title="Lokasi Stok"
          value={locations.length}
          subtitle={locations.map((l) => l.name).join(" · ") || "-"}
          icon={MapPin}
          tone="success"
        />
      </section>

      {/* Tab Switcher */}
      <div className="flex gap-2 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("items")}
          className={cn(
            "inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition sm:text-sm",
            activeTab === "items"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Package className="size-4" />
          Data Material &amp; Stok
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("transactions")}
          className={cn(
            "inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition sm:text-sm",
            activeTab === "transactions"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <History className="size-4" />
          Riwayat Transaksi
        </button>
      </div>

      {activeTab === "items" ? (
        <Card className="overflow-hidden">
          <div className="grid gap-3 border-b border-border bg-muted/25 p-4 sm:grid-cols-12 sm:px-6">
            <div className="sm:col-span-5">
              <SearchInput
                value={itemSearch}
                onChange={(e) => {
                  setItemSearch(e.target.value);
                  setItemPage(1);
                }}
                onClear={() => {
                  setItemSearch("");
                  setItemPage(1);
                }}
                placeholder="Cari nama atau kode material..."
                ariaLabel="Cari material"
              />
            </div>

            <div className="sm:col-span-3">
              <FilterDropdown
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setItemPage(1);
                }}
                options={[
                  { value: "all", label: "Semua Kategori" },
                  ...categories.map((c) => ({ value: c.id, label: c.name })),
                ]}
                ariaLabel="Filter kategori"
              />
            </div>

            <div className="sm:col-span-2">
              <FilterDropdown
                value={locationId}
                onChange={(e) => {
                  setLocationId(e.target.value);
                  setItemPage(1);
                }}
                options={[
                  { value: "all", label: "Semua Lokasi" },
                  ...locations.map((l) => ({ value: l.id, label: l.name })),
                ]}
                ariaLabel="Filter lokasi"
              />
            </div>

            <div className="flex justify-end sm:col-span-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => fetchItems()}
                disabled={itemsLoading}
                className="w-full sm:w-auto"
              >
                <RefreshCw
                  className={cn("size-3.5", itemsLoading && "animate-spin")}
                />
                Muat Ulang
              </Button>
            </div>
          </div>

          {itemsError ? (
            <ErrorState
              title="Gagal memuat material"
              message={itemsError}
              onRetry={() => fetchItems()}
            />
          ) : itemsLoading && items.length === 0 ? (
            <LoadingState message="Memuat daftar material..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Package}
              title="Belum ada data material"
              description="Tambahkan material beserta stok awal secara manual pada tombol Tambah Material."
              action={
                canManageInventory ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setCreateOpen(true)}
                  >
                    <Plus className="size-3.5" />
                    Tambah Material
                  </Button>
                ) : null
              }
            />
          ) : (
            <div className="relative">
              {itemsLoading ? (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
                  <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground shadow-sm">
                    <Loader2 className="size-3.5 animate-spin text-primary" />
                    Memperbarui...
                  </span>
                </div>
              ) : null}

              {/* Mobile Cards */}
              <div className="divide-y divide-border md:hidden">
                {items.map((item) => (
                  <div key={item.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.code ? `Kode: ${item.code} · ` : ""}
                          {item.categoryName} · {item.unit}
                        </p>
                      </div>
                      <Badge variant="secondary">
                        {item.totalStock} {item.unit}
                      </Badge>
                    </div>

                    {item.balances.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {item.balances.map((b) => (
                          <span
                            key={b.id}
                            className="rounded-lg border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-foreground"
                          >
                            {b.locationName}: <strong>{b.quantity}</strong>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        Belum ada stok di lokasi mana pun.
                      </p>
                    )}

                    <div className="flex gap-2 pt-1">
                      {canMutateStock ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => {
                            setMutateItemId(item.id);
                            setMutateOpen(true);
                          }}
                        >
                          <ArrowLeftRight className="size-3.5" />
                          Mutasi
                        </Button>
                      ) : null}
                      {canManageInventory ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditTarget(item)}
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama Material</TableHead>
                      <TableHead>Kode Material</TableHead>
                      <TableHead>Kategori</TableHead>
                      <TableHead>Lokasi</TableHead>
                      <TableHead>Stok</TableHead>
                      <TableHead>Satuan</TableHead>
                      <TableHead>Keterangan</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-semibold text-foreground">
                          {item.name}
                        </TableCell>
                        <TableCell className="font-stat text-xs text-primary">
                          {item.code || "-"}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{item.categoryName}</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.balances.length > 0
                            ? item.balances.map((b) => b.locationName).join(", ")
                            : "-"}
                        </TableCell>
                        <TableCell>
                          {item.balances.length > 0 ? (
                            <div className="space-y-0.5 text-xs">
                              {item.balances.map((b) => (
                                <div key={b.id}>
                                  <span className="text-muted-foreground">
                                    {b.locationName}:{" "}
                                  </span>
                                  <strong className="font-stat text-foreground">
                                    {b.quantity}
                                  </strong>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="font-stat text-xs text-muted-foreground">
                              0
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-foreground">
                          {item.unit}
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                          {item.description || "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canMutateStock ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => {
                                  setMutateItemId(item.id);
                                  setMutateOpen(true);
                                }}
                              >
                                <ArrowLeftRight className="size-3.5" />
                                Mutasi
                              </Button>
                            ) : null}
                            {canManageInventory ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setEditTarget(item)}
                              >
                                <Pencil className="size-3.5" />
                                Edit
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          <Pagination
            page={itemsPagination.page}
            totalPages={itemsPagination.totalPages}
            totalItems={itemsPagination.total}
            currentCount={items.length}
            itemLabel="material"
            loading={itemsLoading}
            onPageChange={setItemPage}
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="grid gap-3 border-b border-border bg-muted/25 p-4 sm:grid-cols-12 sm:px-6">
            <div className="sm:col-span-6">
              <SearchInput
                value={txSearch}
                onChange={(e) => {
                  setTxSearch(e.target.value);
                  setTxPage(1);
                }}
                onClear={() => {
                  setTxSearch("");
                  setTxPage(1);
                }}
                placeholder="Cari material, kode, referensi, atau alasan..."
                ariaLabel="Cari transaksi stok"
              />
            </div>

            <div className="sm:col-span-4">
              <FilterDropdown
                value={txType}
                onChange={(e) => {
                  setTxType(e.target.value);
                  setTxPage(1);
                }}
                options={[
                  { value: "all", label: "Semua Jenis Transaksi" },
                  ...INVENTORY_TRANSACTION_TYPES.map((t) => ({
                    value: t,
                    label: INVENTORY_TRANSACTION_LABELS[t],
                  })),
                ]}
                ariaLabel="Filter jenis transaksi"
              />
            </div>

            <div className="flex justify-end sm:col-span-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => fetchTransactions()}
                disabled={txLoading}
                className="w-full sm:w-auto"
              >
                <RefreshCw
                  className={cn("size-3.5", txLoading && "animate-spin")}
                />
                Muat Ulang
              </Button>
            </div>
          </div>

          {txError ? (
            <ErrorState
              title="Gagal memuat transaksi"
              message={txError}
              onRetry={() => fetchTransactions()}
            />
          ) : txLoading && transactions.length === 0 ? (
            <LoadingState message="Memuat riwayat transaksi..." />
          ) : transactions.length === 0 ? (
            <EmptyState
              icon={History}
              title="Belum ada transaksi stok"
              description="Setiap stok awal, stok masuk, transfer, penyesuaian, dan pemakaian tiket akan tercatat di sini."
            />
          ) : (
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Material</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead>Jumlah</TableHead>
                    <TableHead>Asal → Tujuan</TableHead>
                    <TableHead>Pengguna</TableHead>
                    <TableHead>Alasan / Catatan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {DATE_TIME_FORMATTER.format(new Date(tx.createdAt))}
                      </TableCell>
                      <TableCell>
                        <p className="text-xs font-semibold text-foreground">
                          {tx.item?.name || "-"}
                        </p>
                        {tx.item?.code ? (
                          <p className="text-[10px] text-muted-foreground">
                            {tx.item.code}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{tx.typeLabel}</Badge>
                      </TableCell>
                      <TableCell className="font-stat text-xs font-semibold text-foreground">
                        {tx.quantity} {tx.item?.unit || ""}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {tx.fromLocation?.name || "-"} →{" "}
                        {tx.toLocation?.name || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {tx.createdBy?.name || "Sistem"}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {tx.ticket?.ticketNumber
                          ? `[${tx.ticket.ticketNumber}] `
                          : ""}
                        {tx.notes || "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Mobile Transaction Cards */}
          {transactions.length > 0 ? (
            <div className="divide-y divide-border md:hidden">
              {transactions.map((tx) => (
                <div key={tx.id} className="space-y-1.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">
                      {tx.item?.name || "-"}
                    </p>
                    <Badge variant="outline">{tx.typeLabel}</Badge>
                  </div>
                  <p className="font-stat text-xs font-semibold text-primary">
                    {tx.quantity} {tx.item?.unit || ""} ·{" "}
                    {tx.fromLocation?.name || "-"} →{" "}
                    {tx.toLocation?.name || "-"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {tx.createdBy?.name || "Sistem"} ·{" "}
                    {DATE_TIME_FORMATTER.format(new Date(tx.createdAt))}
                  </p>
                  {tx.notes ? (
                    <p className="text-xs text-muted-foreground">{tx.notes}</p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          <Pagination
            page={txPagination.page}
            totalPages={txPagination.totalPages}
            totalItems={txPagination.total}
            currentCount={transactions.length}
            itemLabel="transaksi"
            loading={txLoading}
            onPageChange={setTxPage}
          />
        </Card>
      )}

      {canManageInventory ? (
        <>
          <InventoryItemDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            categories={categories}
            locations={locations}
            onSuccess={(_created, msg) => handleSuccessRefresh(msg)}
          />

          <InventoryItemDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            item={editTarget}
            categories={categories}
            locations={locations}
            onSuccess={(_updated, msg) => handleSuccessRefresh(msg)}
          />
        </>
      ) : null}

      {canMutateStock ? (
        <StockMutationDialog
          open={mutateOpen}
          onOpenChange={setMutateOpen}
          items={items}
          locations={locations}
          defaultItemId={mutateItemId}
          onSuccess={(_tx, msg) => handleSuccessRefresh(msg)}
        />
      ) : null}
    </div>
  );
}
