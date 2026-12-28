"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Download,
  Layers,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import { InventoryImportDialog } from "@/components/inventory/inventory-import-dialog";
import {
  InventoryItemDialog,
  InventoryMutationDialog,
  SafetyStockDialog,
} from "@/components/inventory/inventory-dialogs";
import { InventorySubNav } from "@/components/inventory/inventory-nav";
import {
  EntriesSelector,
  FilterDropdown,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { StatCard } from "@/components/shared/stat-card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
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

export function InventoryItemsClient({
  initialData,
  formOptions: initialFormOptions,
  canManageInventory,
  canDeleteInventory = false,
  canMutateInventory,
  roleName,
}) {
  const toast = useToast();

  const [items, setItems] = useState(initialData.items);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [summary, setSummary] = useState(initialData.summary);
  const [formOptions, setFormOptions] = useState(initialFormOptions);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [locationId, setLocationId] = useState("all");
  const [status, setStatus] = useState("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialData.pagination?.limit ?? 10);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [safetyTarget, setSafetyTarget] = useState(null);
  const [mutationTargetItemId, setMutationTargetItemId] = useState(null);

  const isFirstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchItems = useCallback(
    async ({
      targetPage,
      targetSearch,
      targetCategoryId,
      targetLocationId,
      targetStatus,
      targetLowStock = false,
      targetLimit = limit,
      signal,
    } = {}) => {
      setLoading(true);
      setErrorMessage("");

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit),
          categoryId: targetCategoryId || "all",
          locationId: targetLocationId || "all",
          status: targetStatus || "all",
          lowStock: targetLowStock ? "1" : "0",
        });
        if (targetSearch) {
          params.set("search", targetSearch);
        }

        const response = await fetch(
          `/api/inventory/items?${params.toString()}`,
          { signal }
        );
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          setErrorMessage(payload.message || "Gagal memuat data material.");
          return;
        }

        setItems(payload.data);
        setPagination(payload.pagination);
        setSummary(payload.summary);
      } catch (err) {
        if (err.name === "AbortError") return;
        setErrorMessage("Terjadi kesalahan saat mengambil data material.");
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
      // Abaikan kegagalan background refresh opsi
    }
  }, []);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    fetchItems({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetCategoryId: categoryId,
      targetLocationId: locationId,
      targetStatus: status,
      targetLowStock: lowStockOnly,
      targetLimit: limit,
      signal: controller.signal,
    });

    return () => controller.abort();
  }, [
    page,
    debouncedSearch,
    categoryId,
    locationId,
    status,
    lowStockOnly,
    limit,
    fetchItems,
  ]);

  async function handleDeleteItem() {
    if (!deleteTarget) return;
    setDeletingItem(true);
    setDeleteError("");
    try {
      const response = await fetch(`/api/inventory/items/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        setDeleteError(payload.message || "Gagal menghapus material.");
        return;
      }
      const wasOnlyItemOnPage = items.length === 1 && page > 1;
      setDeleteTarget(null);
      if (wasOnlyItemOnPage) {
        toast.success(payload.message || "Material berhasil dihapus.");
        setPage((prev) => Math.max(prev - 1, 1));
        refreshMaterialOptions();
      } else {
        refreshAll(payload.message || "Material berhasil dihapus.");
      }
    } catch {
      setDeleteError("Terjadi kesalahan saat menghapus material.");
    } finally {
      setDeletingItem(false);
    }
  }

  function refreshAll(msg) {
    if (msg) toast.success(msg);
    fetchItems({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetCategoryId: categoryId,
      targetLocationId: locationId,
      targetStatus: status,
      targetLowStock: lowStockOnly,
    });
    refreshMaterialOptions();
  }

  const categoryFilterOptions = useMemo(
    () => [
      { value: "all", label: "Semua Kategori", searchText: "semua kategori" },
      ...formOptions.categories.map((c) => ({
        value: c.id,
        label: c.code ? `${c.code} - ${c.name}` : c.name,
        searchText: `${c.code || ""} ${c.name}`,
      })),
    ],
    [formOptions.categories]
  );

  const locationFilterOptions = useMemo(
    () => [
      { value: "all", label: "Semua Gudang Stock", searchText: "semua gudang" },
      ...formOptions.locations.map((l) => ({
        value: l.id,
        label: l.name,
        sublabel: l.code || undefined,
        searchText: `${l.name} ${l.code || ""}`,
      })),
    ],
    [formOptions.locations]
  );

  const materialDownloadParams = new URLSearchParams();
  if (debouncedSearch) materialDownloadParams.set("search", debouncedSearch);
  if (categoryId && categoryId !== "all") {
    materialDownloadParams.set("categoryId", categoryId);
  }
  if (locationId && locationId !== "all") {
    materialDownloadParams.set("locationId", locationId);
  }
  if (status && status !== "all") {
    materialDownloadParams.set("status", status);
  }
  const materialDownloadHref = `/api/inventory/export${
    materialDownloadParams.toString()
      ? `?${materialDownloadParams.toString()}`
      : ""
  }`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Data Material & Stok"
        description="Sumber utama material yang digunakan teknisi di lapangan. Stok tersimpan per gudang dan berkurang otomatis saat tiket DONE."
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <a
              href={materialDownloadHref}
              download
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "w-full sm:w-auto"
              )}
            >
              <Download className="size-4" />
              Download Material
            </a>
            {canManageInventory ? (
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => setImportOpen(true)}
              >
                <Upload className="size-4" />
                Import Material
              </Button>
            ) : null}
            {canManageInventory ? (
              <Button
                type="button"
                className="w-full sm:w-auto"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="size-4" />
                Tambah Material
              </Button>
            ) : null}
          </div>
        }
      />

      <InventorySubNav roleName={roleName} />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          title="Total Material"
          value={summary.totalItems ?? summary.total ?? 0}
          subtitle="Terdaftar di inventaris"
          icon={Package}
          tone="primary"
        />
        <StatCard
          title="Material Aktif"
          value={summary.activeItems ?? summary.active ?? 0}
          subtitle="Tersedia untuk tiket"
          icon={Layers}
          tone="success"
        />
        <StatCard
          title="Gudang Stock Aktif"
          value={summary.locationsCount ?? 0}
          subtitle="Gudang & titik penyimpanan"
          icon={MapPin}
          tone="purple"
        />
        <StatCard
          title="Stok Menipis"
          value={summary.lowStockCount ?? 0}
          subtitle={
            lowStockOnly
              ? "Filter aktif — klik untuk tampilkan semua"
              : "Klik untuk melihat material stok menipis"
          }
          icon={AlertTriangle}
          tone={(summary.lowStockCount ?? 0) > 0 ? "warning" : "muted"}
          active={lowStockOnly}
          onClick={() => {
            setLowStockOnly((previous) => !previous);
            setPage(1);
          }}
        />
      </section>

      <Card className="overflow-hidden">
        <div className="mb-2.5 flex items-center px-4 pt-4 sm:px-6">
          <EntriesSelector
            value={limit}
            disabled={loading}
            options={[
              { value: "10", label: "10" },
              { value: "20", label: "20" },
              { value: "40", label: "40" },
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
            placeholder="Cari kode, nama, merek, serial, kategori..."
            ariaLabel="Cari material"
          />

          <SearchableCombobox
            className="col-span-1"
            value={categoryId}
            onChange={(val) => {
              setCategoryId(val || "all");
              setPage(1);
            }}
            options={categoryFilterOptions}
            placeholder="Filter kategori..."
            clearable={false}
            ariaLabel="Filter kategori material"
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
            ariaLabel="Filter gudang stock"
          />

          <FilterDropdown
            className="col-span-1"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            options={[
              { value: "all", label: "Semua Status" },
              { value: "active", label: "Aktif" },
              { value: "inactive", label: "Nonaktif" },
            ]}
            ariaLabel="Filter status material"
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

        {lowStockOnly ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-warning-soft/60 px-4 py-2.5 text-xs text-warning sm:px-6">
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-3.5 shrink-0" />
              Menampilkan hanya material dengan stok menipis (
              {summary.lowStockCount ?? 0})
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLowStockOnly(false);
                setPage(1);
              }}
            >
              Tampilkan Semua Material
            </Button>
          </div>
        ) : null}

        {errorMessage ? (
          <ErrorState
            title="Gagal memuat data material"
            message={errorMessage}
            onRetry={() => refreshAll()}
          />
        ) : loading && items.length === 0 ? (
          <LoadingState message="Memuat daftar material..." />
        ) : items.length === 0 ? (
          <EmptyState
            icon={lowStockOnly ? AlertTriangle : Package}
            title={
              lowStockOnly ? "Tidak ada material stok menipis" : "Belum ada data material"
            }
            description={
              lowStockOnly
                ? "Semua material aktif berada di atas batas minimum/safety stock untuk filter yang dipilih."
                : debouncedSearch || categoryId !== "all" || locationId !== "all"
                  ? "Tidak ada material yang sesuai dengan filter."
                  : "Tambahkan kategori, gudang stock, dan data material agar teknisi dapat memilih material pada tiket."
            }
            action={
              lowStockOnly ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setLowStockOnly(false);
                    setPage(1);
                  }}
                >
                  Tampilkan Semua Material
                </Button>
              ) : canManageInventory ? (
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
              {items.map((item) => (
                <div key={item.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-stat text-xs font-semibold text-primary">
                        {item.code || "Tanpa Kode"}
                      </p>
                      <p className="truncate text-sm font-semibold text-foreground">
                        {item.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.categoryCode ? `${item.categoryCode} · ` : ""}
                        {item.categoryName || item.category?.name || "-"} · Satuan: {item.unit}
                      </p>
                      {item.brand ? (
                        <p className="text-xs text-muted-foreground">
                          Merek / Tipe: {item.brand}
                        </p>
                      ) : null}
                      {item.serialNumber ? (
                        <p className="text-xs text-muted-foreground">
                          SN: {item.serialNumber}
                        </p>
                      ) : null}
                      <p className="text-xs text-muted-foreground">
                        Min. stok: {item.minimumStock} {item.unit}
                      </p>
                    </div>
                    <StatusBadge isActive={item.isActive} />
                  </div>

                  <div className="rounded-xl bg-background/70 p-2.5 text-xs">
                    <div className="flex items-center justify-between font-semibold">
                      <span>Total Stok</span>
                      <span className="font-stat text-foreground">
                        {item.totalStock} {item.unit}
                      </span>
                    </div>
                    {item.balances.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {item.balances.map((b) => (
                          <Badge key={b.id} variant="outline" className="text-[10px]">
                            {b.locationName || b.location?.name}: {b.quantity} {item.unit}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Belum ada stok di gudang mana pun.
                      </p>
                    )}
                  </div>

                  {canMutateInventory ||
                  canManageInventory ||
                  canDeleteInventory ? (
                    <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-2.5 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
                      {canMutateInventory ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full sm:w-auto"
                          onClick={() => setMutationTargetItemId(item.id)}
                        >
                          <ArrowLeftRight className="size-3.5" />
                          Mutasi
                        </Button>
                      ) : null}
                      {canManageInventory ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full sm:w-auto"
                            onClick={() => setSafetyTarget(item)}
                          >
                            <ShieldAlert className="size-3.5" />
                            Safety
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full sm:w-auto"
                            onClick={() => setEditTarget(item)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        </>
                      ) : null}
                      {canDeleteInventory ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          className="w-full sm:w-auto"
                          onClick={() => {
                            setDeleteError("");
                            setDeleteTarget(item);
                          }}
                        >
                          <Trash2 className="size-3.5" />
                          Hapus
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode</TableHead>
                    <TableHead>Nama Material</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead>Stok per Gudang</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageInventory || canMutateInventory || canDeleteInventory ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-stat text-xs font-semibold text-primary">
                        {item.code || "-"}
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold text-foreground">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Satuan: {item.unit}
                          {item.brand ? ` · Merek/Tipe: ${item.brand}` : ""}
                          {item.serialNumber ? ` · SN: ${item.serialNumber}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.categoryCode ? (
                            <Badge variant="outline" className="font-stat text-[10px]">
                              {item.categoryCode}
                            </Badge>
                          ) : null}
                          <span>{item.categoryName || item.category?.name || "-"}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {item.balances.length === 0 ? (
                          <span className="text-xs text-muted-foreground">
                            Belum ada stok
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {item.balances.map((b) => {
                              const low =
                                Number(b.safetyStock) > 0 &&
                                Number(b.quantity) <= Number(b.safetyStock);
                              return (
                                <Badge
                                  key={b.id}
                                  variant={low ? "warning" : "outline"}
                                  className="text-[11px]"
                                >
                                  {b.locationName || b.location?.name}: {b.quantity} {item.unit}
                                </Badge>
                              );
                            })}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-stat text-xs font-semibold text-foreground">
                        <p>
                          {item.totalStock} {item.unit}
                        </p>
                        <p className="text-[10px] font-normal text-muted-foreground">
                          Min. {item.minimumStock} {item.unit}
                        </p>
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={item.isActive} />
                      </TableCell>
                      {canManageInventory || canMutateInventory || canDeleteInventory ? (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canMutateInventory ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setMutationTargetItemId(item.id)}
                              >
                                <ArrowLeftRight className="size-3.5" />
                                Mutasi
                              </Button>
                            ) : null}
                            {canManageInventory ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  onClick={() => setSafetyTarget(item)}
                                  title="Atur Safety Stock"
                                >
                                  <ShieldAlert className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  onClick={() => setEditTarget(item)}
                                >
                                  <Pencil className="size-3.5" />
                                  Edit
                                </Button>
                              </>
                            ) : null}
                            {canDeleteInventory ? (
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                onClick={() => {
                                  setDeleteError("");
                                  setDeleteTarget(item);
                                }}
                                title="Hapus Material"
                              >
                                <Trash2 className="size-3.5" />
                                Hapus
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      ) : null}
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
          currentCount={items.length}
          limit={pagination.limit ?? limit}
          itemLabel="material"
          loading={loading}
          onPageChange={setPage}
        />
      </Card>

      {canManageInventory ? (
        <>
          <InventoryImportDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            locations={formOptions.locations}
            onSuccess={(msg) => {
              setPage(1);
              if (msg) toast.success(msg);
              fetchItems({
                targetPage: 1,
                targetSearch: debouncedSearch,
                targetCategoryId: categoryId,
                targetLocationId: locationId,
                targetStatus: status,
                targetLowStock: lowStockOnly,
              });
              refreshMaterialOptions();
            }}
          />

          <InventoryItemDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            categories={formOptions.categories}
            units={formOptions.units}
            onSuccess={(_created, msg) => {
              setPage(1);
              refreshAll(msg);
            }}
          />

          <InventoryItemDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            item={editTarget}
            categories={formOptions.categories}
            units={formOptions.units}
            onSuccess={(_updated, msg) => refreshAll(msg)}
          />

          <SafetyStockDialog
            open={Boolean(safetyTarget)}
            onOpenChange={(open) => {
              if (!open) setSafetyTarget(null);
            }}
            item={safetyTarget}
            locations={formOptions.locations}
            onSuccess={(_updated, msg) => refreshAll(msg)}
          />
        </>
      ) : null}

      {canMutateInventory ? (
        <InventoryMutationDialog
          open={mutationTargetItemId !== null}
          onOpenChange={(open) => {
            if (!open) setMutationTargetItemId(null);
          }}
          items={formOptions.items}
          locations={formOptions.locations}
          balances={formOptions.balances}
          doneTickets={formOptions.doneTickets}
          initialItemId={mutationTargetItemId || ""}
          onSuccess={(_trx, msg) => refreshAll(msg)}
        />
      ) : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingItem) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <DialogContent maxWidth="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="size-5 text-danger" />
              Hapus Material?
            </DialogTitle>
            <DialogDescription>
              Material berikut akan dihapus permanen dari data inventaris.
            </DialogDescription>
          </DialogHeader>

          {deleteTarget ? (
            <dl className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Material</dt>
                <dd className="font-semibold">{deleteTarget.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Kode</dt>
                <dd className="font-stat font-semibold">{deleteTarget.code || "-"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Total Stok Saat Ini</dt>
                <dd className="font-stat font-semibold">
                  {deleteTarget.totalStock} {deleteTarget.unit}
                </dd>
              </div>
            </dl>
          ) : null}

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Material yang sudah memiliki riwayat transaksi atau pemakaian pada tiket
            tidak dapat dihapus — gunakan Edit untuk menonaktifkannya.
            Tindakan ini tercatat di audit log.
          </p>

          {deleteError ? (
            <p role="alert" className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs text-danger">
              {deleteError}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError("");
              }}
              disabled={deletingItem}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteItem}
              disabled={deletingItem}
            >
              <Trash2 className="size-4" />
              {deletingItem ? "Menghapus..." : "Ya, Hapus Material"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
