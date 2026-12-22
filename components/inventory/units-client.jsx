"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Ruler,
  Trash2,
} from "lucide-react";
import { InventorySubNav } from "@/components/inventory/inventory-nav";
import { MaterialUnitDialog } from "@/components/inventory/inventory-dialogs";
import {
  EntriesSelector,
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

export function UnitsClient({
  initialUnits,
  canManageInventory,
  canDeleteInventory = false,
}) {
  const toast = useToast();
  const [units, setUnits] = useState(initialUnits);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  const fetchUnits = async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/inventory/units");
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal memuat satuan material.");
        return;
      }
      setUnits(payload.data);
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengambil satuan material.");
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return units;
    return units.filter(
      (unit) =>
        unit.name.toLowerCase().includes(q) ||
        (unit.description || "").toLowerCase().includes(q)
    );
  }, [units, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * limit, safePage * limit);

  const activeCount = units.filter((unit) => unit.isActive).length;

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchUnits();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    setDeleteError("");
    try {
      const response = await fetch(`/api/inventory/units/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        setDeleteError(payload.message || "Gagal menghapus satuan material.");
        return;
      }
      setDeleteTarget(null);
      toast.success(payload.message || "Satuan material berhasil dihapus.");
      fetchUnits();
    } catch {
      setDeleteError("Terjadi kesalahan jaringan saat menghapus satuan.");
    } finally {
      setDeletingId(null);
    }
  }

  function renderDeleteButton(unit, size = "xs") {
    if (!canDeleteInventory) return null;
    const isUsed = unit.itemsCount > 0;

    return (
      <Button
        type="button"
        variant="destructive"
        size={size}
        onClick={() => {
          setDeleteError("");
          setDeleteTarget(unit);
        }}
        disabled={isUsed || deletingId === unit.id}
        title={
          isUsed
            ? "Satuan masih digunakan oleh material."
            : "Hapus satuan"
        }
        className={cn(isUsed && "opacity-60")}
      >
        {deletingId === unit.id ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Trash2 className="size-3.5" />
        )}
        Hapus
      </Button>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Satuan Material"
        description="Kelola daftar satuan material yang digunakan pada Data Material & Stok."
        actions={
          canManageInventory ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Satuan
            </Button>
          ) : null
        }
      />

      <InventorySubNav />

      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatCard
          title="Total Satuan"
          value={units.length}
          subtitle="Terdaftar di master"
          icon={Ruler}
          tone="primary"
        />
        <StatCard
          title="Satuan Aktif"
          value={activeCount}
          subtitle="Muncul di dropdown material"
          icon={CheckCircle2}
          tone="success"
        />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6">
          <div className="min-w-0 flex-1 sm:max-w-md">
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
              placeholder="Cari nama atau keterangan satuan..."
              ariaLabel="Cari satuan material"
            />
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap sm:gap-3">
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
              className="flex-1 sm:flex-none"
            >
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
              Muat Ulang
            </Button>
          </div>
        </div>

        {errorMessage ? (
          <ErrorState
            title="Gagal memuat satuan"
            message={errorMessage}
            onRetry={() => refresh()}
          />
        ) : loading && units.length === 0 ? (
          <LoadingState message="Memuat satuan material..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Ruler}
            title={
              search ? "Satuan tidak ditemukan" : "Belum ada satuan material"
            }
            description={
              search
                ? "Ubah kata kunci pencarian."
                : "Tambahkan satuan seperti PCS, METER, ROLL, atau UNIT."
            }
            action={
              canManageInventory && !search ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Satuan
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {paged.map((unit) => (
                <div key={unit.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-stat text-sm font-semibold text-foreground">
                        {unit.name}
                      </p>
                      {unit.description ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {unit.description}
                        </p>
                      ) : null}
                    </div>
                    <StatusBadge isActive={unit.isActive} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Badge variant="outline">
                      {unit.itemsCount} material
                    </Badge>
                  </div>
                  {canManageInventory || canDeleteInventory ? (
                    <div className="flex items-center gap-2 border-t border-border/60 pt-2.5">
                      {canManageInventory ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="flex-1 sm:flex-none"
                          onClick={() => setEditTarget(unit)}
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                      ) : null}
                      {renderDeleteButton(unit, "sm")}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Satuan</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead>Material</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageInventory || canDeleteInventory ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((unit) => (
                    <TableRow key={unit.id}>
                      <TableCell className="font-stat font-semibold text-foreground">
                        {unit.name}
                      </TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                        {unit.description || "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {unit.itemsCount} material
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={unit.isActive} />
                      </TableCell>
                      {canManageInventory || canDeleteInventory ? (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canManageInventory ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setEditTarget(unit)}
                              >
                                <Pencil className="size-3.5" />
                                Edit
                              </Button>
                            ) : null}
                            {renderDeleteButton(unit)}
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
            itemLabel="satuan"
            loading={loading}
            onPageChange={setPage}
          />
        ) : null}
      </Card>

      {canManageInventory ? (
        <>
          <MaterialUnitDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            onSuccess={(_created, msg) => refresh(msg)}
          />
          <MaterialUnitDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            unit={editTarget}
            onSuccess={(_updated, msg) => refresh(msg)}
          />
        </>
      ) : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingId) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <DialogContent maxWidth="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="size-5 text-danger" />
              Hapus Satuan Material?
            </DialogTitle>
            <DialogDescription>
              Satuan berikut akan dihapus permanen dari data inventaris.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget ? (
            <dl className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Satuan</dt>
                <dd className="font-stat font-semibold">{deleteTarget.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Dipakai Oleh</dt>
                <dd className="font-stat font-semibold">{deleteTarget.itemsCount} material</dd>
              </div>
            </dl>
          ) : null}
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Satuan yang masih digunakan material tidak dapat dihapus.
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
              disabled={Boolean(deletingId)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              disabled={Boolean(deletingId)}
            >
              <Trash2 className="size-4" />
              {deletingId ? "Menghapus..." : "Ya, Hapus Satuan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
