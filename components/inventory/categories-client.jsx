"use client";

import { useCallback, useMemo, useState } from "react";
import { FolderTree, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { InventoryCategoryDialog } from "@/components/inventory/inventory-dialogs";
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

export function CategoriesClient({
  initialCategories,
  canManageInventory,
  canDeleteInventory = false,
}) {
  const toast = useToast();
  const [categories, setCategories] = useState(initialCategories);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingCategory, setDeletingCategory] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/inventory/categories");
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal memuat kategori material.");
        return;
      }
      setCategories(payload.data);
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengambil kategori material.");
    } finally {
      setLoading(false);
    }
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (cat) =>
        cat.name.toLowerCase().includes(q) ||
        (cat.code && cat.code.toLowerCase().includes(q)) ||
        (cat.description && cat.description.toLowerCase().includes(q))
    );
  }, [categories, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * limit, safePage * limit);

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchCategories();
  }

  async function handleDeleteCategory() {
    if (!deleteTarget) return;
    setDeletingCategory(true);
    setDeleteError("");
    try {
      const response = await fetch(`/api/inventory/categories/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        setDeleteError(payload.message || "Gagal menghapus kategori material.");
        return;
      }
      setDeleteTarget(null);
      refresh(payload.message || "Kategori material berhasil dihapus.");
    } catch {
      setDeleteError("Terjadi kesalahan saat menghapus kategori material.");
    } finally {
      setDeletingCategory(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Kategori Material"
        description="Kelompokkan data material agar pencarian dan pelaporan stok tetap rapi."
        actions={
          canManageInventory ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Kategori
            </Button>
          ) : null
        }
      />

      <InventorySubNav />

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
              placeholder="Cari kode, nama, atau deskripsi kategori..."
              ariaLabel="Cari kategori material"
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
            title="Gagal memuat kategori"
            message={errorMessage}
            onRetry={() => refresh()}
          />
        ) : loading && categories.length === 0 ? (
          <LoadingState message="Memuat kategori material..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FolderTree}
            title="Belum ada kategori material"
            description="Tambahkan kategori terlebih dahulu sebelum menambahkan material baru."
            action={
              canManageInventory ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Kategori
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {paged.map((cat) => (
                <div key={cat.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {cat.code ? (
                          <Badge variant="outline" className="font-stat text-[10px]">
                            {cat.code}
                          </Badge>
                        ) : null}
                        <p className="text-sm font-semibold text-foreground">
                          {cat.name}
                        </p>
                      </div>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {cat.itemsCount} item
                    </Badge>
                  </div>
                  {cat.description ? (
                    <p className="text-xs text-muted-foreground">
                      {cat.description}
                    </p>
                  ) : null}
                  {canManageInventory || canDeleteInventory ? (
                    <div className="flex items-center gap-2 border-t border-border/60 pt-2.5">
                      {canManageInventory ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="flex-1 sm:flex-none"
                          onClick={() => setEditTarget(cat)}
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
                          className="flex-1 sm:flex-none"
                          onClick={() => {
                            setDeleteError("");
                            setDeleteTarget(cat);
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

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode</TableHead>
                    <TableHead>Nama Kategori</TableHead>
                    <TableHead>Deskripsi</TableHead>
                    <TableHead>Jumlah Material</TableHead>
                    {canManageInventory || canDeleteInventory ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((cat) => (
                    <TableRow key={cat.id}>
                      <TableCell>
                        {cat.code ? (
                          <Badge variant="outline" className="font-stat">
                            {cat.code}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {cat.name}
                      </TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                        {cat.description || "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{cat.itemsCount} item</Badge>
                      </TableCell>
                      {canManageInventory || canDeleteInventory ? (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canManageInventory ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setEditTarget(cat)}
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
                                  setDeleteTarget(cat);
                                }}
                                title="Hapus Kategori"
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
            itemLabel="kategori"
            loading={loading}
            onPageChange={setPage}
          />
        ) : null}
      </Card>

      {canManageInventory ? (
        <>
          <InventoryCategoryDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            onSuccess={(_created, msg) => refresh(msg)}
          />
          <InventoryCategoryDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            category={editTarget}
            onSuccess={(_updated, msg) => refresh(msg)}
          />
        </>
      ) : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingCategory) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <DialogContent maxWidth="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="size-5 text-danger" />
              Hapus Kategori Material?
            </DialogTitle>
            <DialogDescription>
              Kategori berikut akan dihapus permanen dari data inventaris.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget ? (
            <dl className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Kode Kategori</dt>
                <dd className="font-stat font-semibold">
                  {deleteTarget.code || "-"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Kategori</dt>
                <dd className="font-semibold">{deleteTarget.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Jumlah Material</dt>
                <dd className="font-stat font-semibold">{deleteTarget.itemsCount} item</dd>
              </div>
            </dl>
          ) : null}
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Kategori yang masih digunakan material tidak dapat dihapus.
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
              disabled={deletingCategory}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteCategory}
              disabled={deletingCategory}
            >
              <Trash2 className="size-4" />
              {deletingCategory ? "Menghapus..." : "Ya, Hapus Kategori"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
