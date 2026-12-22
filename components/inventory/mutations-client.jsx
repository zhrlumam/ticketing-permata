"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { InventoryMutationDialog } from "@/components/inventory/inventory-dialogs";
import { InventorySubNav } from "@/components/inventory/inventory-nav";
import {
  EntriesSelector,
  FilterDropdown,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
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
import { cn } from "@/lib/utils";
import {
  ALL_TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/validations/inventory";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const TYPE_BADGE_MAP = {
  STOK_MASUK: "success",
  STOK_KELUAR: "warning",
  PEMAKAIAN_TIKET: "info",
  TRANSFER: "secondary",
  PENYESUAIAN_MASUK: "success",
  PENYESUAIAN_KELUAR: "destructive",
};

export function MutationsClient({
  initialData,
  formOptions: initialFormOptions,
  canMutateInventory,
  roleName,
}) {
  const toast = useToast();

  const [transactions, setTransactions] = useState(initialData.items);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [formOptions, setFormOptions] = useState(initialFormOptions);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [type, setType] = useState("all");
  const [itemId, setItemId] = useState("all");
  const [locationId, setLocationId] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialData.pagination?.limit ?? 15);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [mutationOpen, setMutationOpen] = useState(false);
  const isFirstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchTransactions = useCallback(
    async ({
      targetPage,
      targetSearch,
      targetType,
      targetItemId,
      targetLocationId,
      targetLimit = limit,
      signal,
    } = {}) => {
      setLoading(true);
      setErrorMessage("");

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit),
          type: targetType || "all",
          itemId: targetItemId || "all",
          locationId: targetLocationId || "all",
        });
        if (targetSearch) {
          params.set("search", targetSearch);
        }

        const response = await fetch(
          `/api/inventory/transactions?${params.toString()}`,
          { signal }
        );
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          setErrorMessage(
            payload.message || "Gagal memuat riwayat mutasi stok."
          );
          return;
        }

        setTransactions(payload.data);
        setPagination(payload.pagination);
      } catch (err) {
        if (err.name === "AbortError") return;
        setErrorMessage("Terjadi kesalahan saat mengambil riwayat transaksi.");
      } finally {
        setLoading(false);
      }
    },
    [limit]
  );

  const refreshMaterialOptions = useCallback(async () => {
    try {
      const response = await fetch("/api/tickets/material-options");
      const payload = await response.json();
      if (response.ok && payload.success && payload.data) {
        setFormOptions((prev) => ({
          ...prev,
          items: payload.data.items,
          locations: payload.data.locations,
          balances: payload.data.balances,
        }));
      }
    } catch {
      // Abaikan kegagalan background refresh
    }
  }, []);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    fetchTransactions({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetType: type,
      targetItemId: itemId,
      targetLocationId: locationId,
      targetLimit: limit,
      signal: controller.signal,
    });

    return () => controller.abort();
  }, [page, debouncedSearch, type, itemId, locationId, limit, fetchTransactions]);

  function refreshAll(msg) {
    if (msg) toast.success(msg);
    fetchTransactions({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetType: type,
      targetItemId: itemId,
      targetLocationId: locationId,
    });
    refreshMaterialOptions();
  }

  const itemFilterOptions = useMemo(
    () => [
      { value: "all", label: "Semua Material", searchText: "semua material" },
      ...formOptions.items.map((i) => ({
        value: i.id,
        label: i.code ? `${i.code} — ${i.name}` : i.name,
        searchText: `${i.code || ""} ${i.name}`,
      })),
    ],
    [formOptions.items]
  );

  const locationFilterOptions = useMemo(
    () => [
      { value: "all", label: "Semua Gudang", searchText: "semua gudang" },
      ...formOptions.locations.map((l) => ({
        value: l.id,
        label: l.name,
        searchText: `${l.name} ${l.code || ""}`,
      })),
    ],
    [formOptions.locations]
  );

  const typeOptions = [
    { value: "all", label: "Semua Jenis Transaksi" },
    ...ALL_TRANSACTION_TYPES.map((t) => ({
      value: t,
      label: TRANSACTION_TYPE_LABELS[t],
    })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Mutasi & Riwayat Stok"
        description="Catat stok masuk, keluar, transfer antar gudang, penyesuaian/pembalikan tiket DONE, serta pantau seluruh riwayat transaksi."
        actions={
          canMutateInventory ? (
            <Button type="button" onClick={() => setMutationOpen(true)}>
              <Plus className="size-4" />
              Catat Mutasi Stok
            </Button>
          ) : null
        }
      />

      <InventorySubNav roleName={roleName} />

      <Card className="overflow-hidden">
        <div className="flex items-center px-4 pt-4 sm:px-6">
          <EntriesSelector
            value={limit}
            disabled={loading}
            options={[
              { value: "10", label: "10" },
              { value: "15", label: "15" },
              { value: "25", label: "25" },
              { value: "50", label: "50" },
            ]}
            onChange={(value) => {
              setLimit(value);
              setPage(1);
            }}
          />
        </div>
        <div className="grid grid-cols-1 gap-2.5 border-b border-border bg-muted/25 p-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-5">
          <SearchInput
            className="sm:col-span-2 lg:col-span-1"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            onClear={() => {
              setSearch("");
              setPage(1);
            }}
            placeholder="Cari material, no. ref, tiket..."
            ariaLabel="Cari transaksi stok"
          />

          <FilterDropdown
            className="col-span-1"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            options={typeOptions}
            ariaLabel="Filter jenis transaksi"
          />

          <SearchableCombobox
            className="col-span-1"
            value={itemId}
            onChange={(val) => {
              setItemId(val || "all");
              setPage(1);
            }}
            options={itemFilterOptions}
            placeholder="Filter material..."
            clearable={false}
            ariaLabel="Filter material"
          />

          <SearchableCombobox
            className="col-span-1"
            value={locationId}
            onChange={(val) => {
              setLocationId(val || "all");
              setPage(1);
            }}
            options={locationFilterOptions}
            placeholder="Filter gudang..."
            clearable={false}
            ariaLabel="Filter gudang"
          />

          <Button
            type="button"
            variant="outline"
            onClick={() => refreshAll()}
            disabled={loading}
            className="col-span-1 w-full"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            Muat Ulang
          </Button>
        </div>

        {errorMessage ? (
          <ErrorState
            title="Gagal memuat riwayat stok"
            message={errorMessage}
            onRetry={() => refreshAll()}
          />
        ) : loading && transactions.length === 0 ? (
          <LoadingState message="Memuat riwayat transaksi stok..." />
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="Belum ada transaksi stok"
            description="Setiap stok masuk, keluar, transfer, penyesuaian, dan pemakaian material tiket DONE akan tercatat di sini."
            action={
              canMutateInventory ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setMutationOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Catat Mutasi Stok
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="relative">
            {loading ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
                <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground shadow-sm">
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                  Memperbarui...
                </span>
              </div>
            ) : null}

            {/* Mobile Card List */}
            <div className="divide-y divide-border md:hidden">
              {transactions.map((trx) => (
                <div key={trx.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Badge variant={TYPE_BADGE_MAP[trx.type] || "outline"}>
                        {trx.typeLabel}
                      </Badge>
                      <p className="mt-1 truncate text-sm font-semibold text-foreground">
                        {trx.item?.code ? `${trx.item.code} · ` : ""}
                        {trx.item?.name || "-"}
                      </p>
                    </div>
                    <p className="font-stat shrink-0 text-sm font-semibold text-foreground">
                      {trx.quantity} {trx.item?.unit || ""}
                    </p>
                  </div>

                  <div className="text-xs text-muted-foreground">
                    {trx.fromLocation ? `Dari: ${trx.fromLocation.name}` : ""}
                    {trx.fromLocation && trx.toLocation ? " → " : ""}
                    {trx.toLocation ? `Ke: ${trx.toLocation.name}` : ""}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>
                      {DATE_TIME_FORMATTER.format(new Date(trx.createdAt))}
                    </span>
                    {trx.createdBy ? (
                      <span>Pengguna: {trx.createdBy.name}</span>
                    ) : null}
                    {trx.ticket ? (
                      <Link
                        href={`/dashboard/tickets/${trx.ticket.id}`}
                        className="font-stat font-semibold text-primary hover:underline"
                      >
                        Tiket {trx.ticket.ticketNumber}
                      </Link>
                    ) : trx.referenceNumber ? (
                      <span>Ref: {trx.referenceNumber}</span>
                    ) : null}
                  </div>
                  {trx.notes ? (
                    <p className="text-xs text-muted-foreground">{trx.notes}</p>
                  ) : null}
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead>Material</TableHead>
                    <TableHead>Jumlah</TableHead>
                    <TableHead>Gudang (Asal → Tujuan)</TableHead>
                    <TableHead>Pengguna</TableHead>
                    <TableHead>Referensi / Tiket</TableHead>
                    <TableHead>Catatan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((trx) => (
                    <TableRow key={trx.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {DATE_TIME_FORMATTER.format(new Date(trx.createdAt))}
                      </TableCell>
                      <TableCell>
                        <Badge variant={TYPE_BADGE_MAP[trx.type] || "outline"}>
                          {trx.typeLabel}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold text-foreground">
                          {trx.item?.name || "-"}
                        </p>
                        {trx.item?.code ? (
                          <p className="font-stat text-[11px] text-primary">
                            {trx.item.code}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="font-stat text-xs font-semibold text-foreground">
                        {trx.quantity} {trx.item?.unit || ""}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {trx.fromLocation ? trx.fromLocation.name : "-"}
                        {trx.fromLocation && trx.toLocation ? " → " : ""}
                        {!trx.fromLocation && trx.toLocation
                          ? `→ ${trx.toLocation.name}`
                          : trx.fromLocation && trx.toLocation
                            ? trx.toLocation.name
                            : ""}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {trx.createdBy?.name || "-"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {trx.ticket ? (
                          <Link
                            href={`/dashboard/tickets/${trx.ticket.id}`}
                            className="font-stat font-semibold text-primary hover:underline"
                          >
                            {trx.ticket.ticketNumber}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">
                            {trx.referenceNumber || "-"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {trx.notes || "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          currentCount={transactions.length}
          limit={pagination.limit ?? limit}
          itemLabel="transaksi"
          loading={loading}
          onPageChange={setPage}
        />
      </Card>

      {canMutateInventory ? (
        <InventoryMutationDialog
          open={mutationOpen}
          onOpenChange={setMutationOpen}
          items={formOptions.items}
          locations={formOptions.locations}
          balances={formOptions.balances}
          doneTickets={formOptions.doneTickets}
          onSuccess={(_trx, msg) => {
            setPage(1);
            refreshAll(msg);
          }}
        />
      ) : null}
    </div>
  );
}
