"use client";

import { useCallback, useMemo, useState } from "react";
import { MapPin, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { StockLocationDialog } from "@/components/inventory/inventory-dialogs";
import { InventorySubNav } from "@/components/inventory/inventory-nav";
import {
  EntriesSelector,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export function LocationsClient({
  initialLocations,
  resellerOptions = [],
  canManageInventory,
  canDeleteInventory = false,
  roleName,
}) {
  const toast = useToast();
  const [locations, setLocations] = useState(initialLocations);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingLocation, setDeletingLocation] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const fetchLocations = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/inventory/locations");
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal memuat gudang stock.");
        return;
      }
      setLocations(payload.data);
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengambil gudang stock.");
    } finally {
      setLoading(false);
    }
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        (loc.code && loc.code.toLowerCase().includes(q)) ||
        (loc.description && loc.description.toLowerCase().includes(q)) ||
        (loc.resellerName &&
          loc.resellerName.toLowerCase().includes(q)) ||
        (loc.typeLabel && loc.typeLabel.toLowerCase().includes(q))
    );
  }, [locations, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * limit, safePage * limit);

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchLocations();
  }

  async function handleDeleteLocation() {
    if (!deleteTarget) return;
    setDeletingLocation(true);
    setDeleteError("");
    try {
      const response = await fetch(`/api/inventory/locations/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        setDeleteError(payload.message || "Gagal menghapus gudang stock.");
        return;
      }
      setDeleteTarget(null);
      refresh(payload.message || "Gudang stock berhasil dihapus.");
    } catch {
      setDeleteError("Terjadi kesalahan saat menghapus gudang stock.");
    } finally {
      setDeletingLocation(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Gudang Stock"
        description="Kelola titik penyimpanan stok material seperti Kantor, MGR, Server, Gudang Mitra, dan Teknisi. Gudang reseller tidak memiliki saldo stok."
        actions={
          canManageInventory ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Gudang
            </Button>
          ) : null
        }
      />

      <InventorySubNav roleName={roleName} />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex-1 sm:max-w-md">
            <SearchInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onClear={() => {
                setSearch("");
                setPage(1);
              }}
              placeholder="Cari kode atau nama gudang stock..."
              ariaLabel="Cari gudang stock"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <EntriesSelector
              value={limit}
              disabled={loading}
              onChange={(value) => {
                setLimit(value);
                setPage(1);
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => refresh()}
              disabled={loading}
              className="w-full sm:w-auto"
            >
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
              Muat Ulang
            </Button>
          </div>
        </div>

        {errorMessage ? (
          <ErrorState
            title="Gagal memuat gudang"
            message={errorMessage}
            onRetry={() => refresh()}
          />
        ) : loading && locations.length === 0 ? (
          <LoadingState message="Memuat gudang stock..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="Belum ada gudang stock"
            description="Tambahkan gudang stock agar material dapat dicatat berdasarkan gudang penyimpanannya."
            action={
              canManageInventory ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Gudang
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {paged.map((loc) => (
                <div key={loc.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-stat text-xs font-semibold text-primary">
                        {loc.code || "Tanpa Kode"}
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        {loc.name}
                      </p>
                    </div>
                    <StatusBadge isActive={loc.isActive} />
                  </div>
                  {loc.description ? (
                    <p className="text-xs text-muted-foreground">
                      {loc.description}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-start justify-between gap-2 pt-1">
                    <div className="flex min-w-0 flex-wrap gap-1.5">
                      <Badge
                        variant={loc.type === "RESELLER" ? "secondary" : "outline"}
                      >
                        {loc.typeLabel || (loc.type === "RESELLER" ? "Reseller" : "Kantor")}
                        {loc.type === "RESELLER" && loc.resellerName
                          ? `: ${loc.resellerName}`
                          : ""}
                      </Badge>
                      <Badge variant="outline">
                        {loc.type === "RESELLER"
                          ? "Tanpa saldo stok"
                          : `${loc.balancesCount} material tersimpan`}
                      </Badge>
                    </div>
                    {canManageInventory || canDeleteInventory ? (
                      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                        {canManageInventory ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditTarget(loc)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        ) : null}
                        {canDeleteInventory ? (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => {
                              setDeleteError("");
                              setDeleteTarget(loc);
                            }}
                          >
                            <Trash2 className="size-3.5" />
                            Hapus
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode</TableHead>
                    <TableHead>Nama Gudang</TableHead>
                    <TableHead>Jenis Gudang</TableHead>
                    <TableHead>Deskripsi</TableHead>
                    <TableHead>Material Tercatat</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageInventory || canDeleteInventory ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((loc) => (
                    <TableRow key={loc.id}>
                      <TableCell className="font-stat text-xs font-semibold text-primary">
                        {loc.code || "-"}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {loc.name}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            loc.type === "RESELLER" ? "secondary" : "outline"
                          }
                        >
                          {loc.typeLabel ||
                            (loc.type === "RESELLER" ? "Reseller" : "Kantor")}
                        </Badge>
                        {loc.type === "RESELLER" && loc.resellerName ? (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {loc.resellerName}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                        {loc.description || "-"}
                      </TableCell>
                      <TableCell>
                        {loc.type === "RESELLER" ? (
                          <span className="text-xs text-muted-foreground">
                            Tanpa saldo stok
                          </span>
                        ) : (
                          <Badge variant="outline">
                            {loc.balancesCount} material
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={loc.isActive} />
                      </TableCell>
                      {canManageInventory || canDeleteInventory ? (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canManageInventory ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setEditTarget(loc)}
                              >
                                <Pencil className="size-3.5" />
                                Edit
                              </Button>
                            ) : null}
                            {canDeleteInventory ? (
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                onClick={() => {
                                  setDeleteError("");
                                  setDeleteTarget(loc);
                                }}
                                title="Hapus Gudang Stock"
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
          </>
        )}

        {filtered.length > 0 ? (
          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            currentCount={paged.length}
            limit={limit}
            itemLabel="gudang"
            loading={loading}
            onPageChange={setPage}
          />
        ) : null}
      </Card>

      {canManageInventory ? (
        <>
          <StockLocationDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            resellerOptions={resellerOptions}
            onSuccess={(_created, msg) => refresh(msg)}
          />
          <StockLocationDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            location={editTarget}
            resellerOptions={resellerOptions}
            onSuccess={(_updated, msg) => refresh(msg)}
          />
        </>
      ) : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingLocation) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <DialogContent maxWidth="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="size-5 text-danger" />
              Hapus Gudang Stock?
            </DialogTitle>
            <DialogDescription>
              Gudang berikut akan dihapus permanen dari data inventaris.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget ? (
            <dl className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Gudang</dt>
                <dd className="font-semibold">{deleteTarget.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Kode</dt>
                <dd className="font-stat font-semibold">{deleteTarget.code || "-"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Material Tercatat</dt>
                <dd className="font-stat font-semibold">{deleteTarget.balancesCount} material</dd>
              </div>
            </dl>
          ) : null}
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Gudang yang masih memiliki saldo, riwayat transaksi, atau pemakaian
            pada tiket tidak dapat dihapus — gunakan Edit untuk menonaktifkannya.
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
              disabled={deletingLocation}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteLocation}
              disabled={deletingLocation}
            >
              <Trash2 className="size-4" />
              {deletingLocation ? "Menghapus..." : "Ya, Hapus Gudang"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
