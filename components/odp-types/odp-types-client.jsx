"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { OdpTypeFormDialog } from "@/components/odp-types/odp-type-dialogs";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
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
import { StatusBadge } from "@/components/shared/status-badge";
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

export function OdpTypesClient({
  initialOdpTypes,
  canManageOdpTypes,
}) {
  const toast = useToast();
  const [items, setItems] = useState(initialOdpTypes);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  const fetchOdpTypes = async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/odp-types");
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal memuat tipe ODP.");
        return;
      }
      setItems(payload.data);
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengambil tipe ODP.");
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, search]);

  const activeCount = items.filter((item) => item.isActive).length;

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchOdpTypes();
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * limit, currentPage * limit),
    [filtered, currentPage, limit]
  );

  function renderDeleteButton(item, size = "xs") {
    if (!canManageOdpTypes) return null;

    return (
      <Button
        type="button"
        variant="outline"
        size={size}
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => {
          setDeleteError("");
          setDeleteTarget(item);
        }}
      >
        <Trash2 className="size-3.5" />
        Hapus
      </Button>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operasional"
        title="Tipe ODP"
        description="Kelola tipe ODP yang muncul sebagai pilihan pada form tiket Terminasi."
        actions={
          canManageOdpTypes ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Tipe ODP
            </Button>
          ) : null
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatCard
          title="Total Tipe ODP"
          value={items.length}
          subtitle="Terdaftar di master"
          icon={Network}
          tone="primary"
        />
        <StatCard
          title="Tipe ODP Aktif"
          value={activeCount}
          subtitle="Muncul di dropdown Terminasi"
          icon={CheckCircle2}
          tone="success"
        />
      </section>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 gap-2.5 border-b border-border bg-muted/25 p-4 sm:flex sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6">
          <div className="order-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground sm:order-none sm:gap-2 sm:text-sm">
            <span>Show</span>
            <FilterDropdown
              ariaLabel="Jumlah data per halaman"
              className="w-16 sm:w-20"
              value={String(limit)}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              options={[
                { value: "10", label: "10" },
                { value: "25", label: "25" },
                { value: "50", label: "50" },
                { value: "100", label: "100" },
              ]}
            />
            <span>entries</span>
          </div>
          <div className="order-3 col-span-2 min-w-0 flex-1 sm:order-none sm:max-w-md">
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
              placeholder="Cari tipe ODP..."
              ariaLabel="Cari tipe ODP"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => refresh()}
            disabled={loading}
            className="order-2 col-span-1 w-full sm:order-none sm:w-auto"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            Muat Ulang
          </Button>
        </div>

        {errorMessage ? (
          <ErrorState
            title="Gagal memuat tipe ODP"
            message={errorMessage}
            onRetry={() => refresh()}
          />
        ) : loading && items.length === 0 ? (
          <LoadingState message="Memuat tipe ODP..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Network}
            title={
              search ? "Tipe ODP tidak ditemukan" : "Belum ada tipe ODP"
            }
            description={
              search
                ? "Ubah kata kunci pencarian."
                : "Tambahkan tipe ODP agar bisa dipilih pada form tiket Terminasi."
            }
            action={
              canManageOdpTypes && !search ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Tipe ODP
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {paginated.map((item) => (
                <div key={item.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {item.name}
                    </p>
                    <StatusBadge isActive={item.isActive} />
                  </div>
                  {canManageOdpTypes ? (
                    <div className="flex items-center gap-2 border-t border-border/60 pt-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1 sm:flex-none"
                        onClick={() => setEditTarget(item)}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                      {renderDeleteButton(item, "sm")}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Tipe ODP</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageOdpTypes ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-semibold text-foreground">
                        {item.name}
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={item.isActive} />
                      </TableCell>
                      {canManageOdpTypes ? (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setEditTarget(item)}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                            {renderDeleteButton(item)}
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
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          totalItems={filtered.length}
          currentCount={paginated.length}
          limit={limit}
          itemLabel="entries"
          loading={loading}
          onPageChange={setPage}
        />
      </Card>

      {canManageOdpTypes ? (
        <>
          <OdpTypeFormDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            onSuccess={(_created, msg) => refresh(msg)}
          />
          <OdpTypeFormDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            odpType={editTarget}
            onSuccess={(_updated, msg) => refresh(msg)}
          />
          <ConfirmDialog
            open={Boolean(deleteTarget)}
            onOpenChange={(open) => {
              if (!open) setDeleteTarget(null);
            }}
            title="Hapus Tipe ODP?"
            description={
              deleteTarget
                ? `Tipe ODP "${deleteTarget.name}" akan dihapus permanen.`
                : ""
            }
            confirmLabel="Hapus"
            variant="destructive"
            loading={deleteLoading}
            errorMessage={deleteError}
            onConfirm={async () => {
              if (!deleteTarget) return;
              setDeleteLoading(true);
              setDeleteError("");
              try {
                const response = await fetch(
                  `/api/odp-types/${deleteTarget.id}`,
                  { method: "DELETE" }
                );
                const payload = await response.json();
                if (!response.ok || !payload.success) {
                  throw new Error(
                    payload.message || "Gagal menghapus tipe ODP."
                  );
                }
                const deletedId = deleteTarget.id;
                setItems((prev) =>
                  prev.filter((item) => item.id !== deletedId)
                );
                setDeleteTarget(null);
                toast.success(
                  payload.message || "Tipe ODP berhasil dihapus."
                );
                fetchOdpTypes();
              } catch (err) {
                setDeleteError(err.message || "Gagal menghapus tipe ODP.");
              } finally {
                setDeleteLoading(false);
              }
            }}
          />
        </>
      ) : null}
    </div>
  );
}
