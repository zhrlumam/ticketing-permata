"use client";

import { useCallback, useMemo, useState } from "react";
import { FolderTree, Pencil, Plus, RefreshCw } from "lucide-react";
import { InventoryCategoryDialog } from "@/components/inventory/inventory-dialogs";
import { InventorySubNav } from "@/components/inventory/inventory-nav";
import { SearchInput } from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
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

export function CategoriesClient({ initialCategories, canManageInventory }) {
  const toast = useToast();
  const [categories, setCategories] = useState(initialCategories);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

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
        (cat.description && cat.description.toLowerCase().includes(q))
    );
  }, [categories, search]);

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchCategories();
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
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex-1 sm:max-w-md">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Cari nama atau deskripsi kategori..."
              ariaLabel="Cari kategori material"
            />
          </div>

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
              {filtered.map((cat) => (
                <div key={cat.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {cat.name}
                    </p>
                    <Badge variant="secondary">{cat.itemsCount} item</Badge>
                  </div>
                  {cat.description ? (
                    <p className="text-xs text-muted-foreground">
                      {cat.description}
                    </p>
                  ) : null}
                  {canManageInventory ? (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEditTarget(cat)}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Kategori</TableHead>
                    <TableHead>Deskripsi</TableHead>
                    <TableHead>Jumlah Material</TableHead>
                    {canManageInventory ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((cat) => (
                    <TableRow key={cat.id}>
                      <TableCell className="font-semibold text-foreground">
                        {cat.name}
                      </TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                        {cat.description || "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{cat.itemsCount} item</Badge>
                      </TableCell>
                      {canManageInventory ? (
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setEditTarget(cat)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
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
    </div>
  );
}
