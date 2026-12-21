"use client";

import { useMemo, useState } from "react";
import {
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Store,
  Trash2,
} from "lucide-react";
import { AreaFormDialog } from "@/components/areas/area-dialogs";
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

export function AreasClient({ initialAreas, canManageAreas }) {
  const toast = useToast();
  const [areas, setAreas] = useState(initialAreas);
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

  const fetchAreas = async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/areas");
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal memuat data area.");
        return;
      }
      setAreas(payload.data);
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengambil data area.");
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return areas;
    return areas.filter(
      (area) =>
        area.code.toLowerCase().includes(q) ||
        area.name.toLowerCase().includes(q)
    );
  }, [areas, search]);

  const totalResellers = areas.reduce(
    (total, area) => total + area.resellersCount,
    0
  );

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchAreas();
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * limit, currentPage * limit),
    [filtered, currentPage, limit]
  );

  function renderDeleteButton(area, size = "xs") {
    if (!canManageAreas) return null;

    const isUsed =
      area.resellersCount > 0 ||
      area.customersCount > 0 ||
      area.installationTicketsCount > 0;

    return (
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => {
          setDeleteError("");
          setDeleteTarget(area);
        }}
        title={isUsed ? "Hapus paksa area" : "Hapus area"}
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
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
        title="Area / Kode Area"
        description="Kelola kode wilayah yang digunakan sebagai pilihan area pada Data Pelanggan dan Reseller."
        actions={
          canManageAreas ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Area
            </Button>
          ) : null
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatCard
          title="Total Area"
          value={areas.length}
          subtitle="Kode area terdaftar"
          icon={MapPin}
          tone="primary"
        />
        <StatCard
          title="Relasi Reseller–Area"
          value={totalResellers}
          subtitle="Satu reseller dapat melayani beberapa area"
          icon={Store}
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
              placeholder="Cari kode atau nama area..."
              ariaLabel="Cari area"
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
            title="Gagal memuat area"
            message={errorMessage}
            onRetry={() => refresh()}
          />
        ) : loading && areas.length === 0 ? (
          <LoadingState message="Memuat data area..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title={
              search ? "Area tidak ditemukan" : "Belum ada data area"
            }
            description={
              search
                ? "Ubah kata kunci untuk mencari area lain."
                : "Tambahkan area terlebih dahulu agar dapat dipilih pada Data Pelanggan dan Reseller."
            }
            action={
              canManageAreas && !search ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Area
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {paginated.map((area) => (
                <div key={area.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-stat text-xs font-semibold text-primary">
                        {area.code}
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        {area.name}
                      </p>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {area.resellersCount} reseller
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {area.customersCount} pelanggan terhubung
                  </p>
                  {canManageAreas ? (
                    <div className="flex items-center gap-2 border-t border-border/60 pt-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1 sm:flex-none"
                        onClick={() => setEditTarget(area)}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                      {renderDeleteButton(area, "sm")}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode Area</TableHead>
                    <TableHead>Nama Area</TableHead>
                    <TableHead>Reseller</TableHead>
                    <TableHead>Pelanggan</TableHead>
                    {canManageAreas ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map((area) => (
                    <TableRow key={area.id}>
                      <TableCell className="font-stat text-xs font-semibold text-primary">
                        {area.code}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {area.name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {area.resellersCount} reseller
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {area.customersCount} pelanggan
                        </Badge>
                      </TableCell>
                      {canManageAreas ? (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setEditTarget(area)}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                            {renderDeleteButton(area)}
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

      {canManageAreas ? (
        <>
          <AreaFormDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            onSuccess={(_created, msg) => refresh(msg)}
          />
          <AreaFormDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            area={editTarget}
            onSuccess={(_updated, msg) => refresh(msg)}
          />
          <ConfirmDialog
            open={Boolean(deleteTarget)}
            onOpenChange={(open) => {
              if (!open) setDeleteTarget(null);
            }}
            title={
              deleteTarget &&
              (deleteTarget.resellersCount > 0 ||
                deleteTarget.customersCount > 0 ||
                deleteTarget.installationTicketsCount > 0)
                ? "Hapus Paksa Area?"
                : "Hapus Area?"
            }
            description={
              deleteTarget
                ? deleteTarget.resellersCount > 0 ||
                  deleteTarget.customersCount > 0 ||
                  deleteTarget.installationTicketsCount > 0
                  ? `Area "${deleteTarget.code} — ${deleteTarget.name}" masih terhubung ke reseller, pelanggan, atau tiket instalasi. Relasi area akan dilepas dan data area dihapus permanen.`
                  : `Area "${deleteTarget.code} — ${deleteTarget.name}" akan dihapus permanen.`
                : ""
            }
            confirmLabel={
              deleteTarget &&
              (deleteTarget.resellersCount > 0 ||
                deleteTarget.customersCount > 0 ||
                deleteTarget.installationTicketsCount > 0)
                ? "Hapus Paksa"
                : "Hapus"
            }
            variant="destructive"
            loading={deleteLoading}
            errorMessage={deleteError}
            onConfirm={async () => {
              if (!deleteTarget) return;
              const isUsed =
                deleteTarget.resellersCount > 0 ||
                deleteTarget.customersCount > 0 ||
                deleteTarget.installationTicketsCount > 0;
              setDeleteLoading(true);
              setDeleteError("");
              try {
                const url = isUsed
                  ? `/api/areas/${deleteTarget.id}?force=true`
                  : `/api/areas/${deleteTarget.id}`;
                const response = await fetch(url, {
                  method: "DELETE",
                });
                const payload = await response.json();
                if (!response.ok || !payload.success) {
                  throw new Error(
                    payload.message || "Gagal menghapus area."
                  );
                }
                const deletedId = deleteTarget.id;
                setAreas((prev) =>
                  prev.filter((item) => item.id !== deletedId)
                );
                setDeleteTarget(null);
                toast.success(payload.message || "Area berhasil dihapus.");
                fetchAreas();
              } catch (err) {
                setDeleteError(err.message || "Gagal menghapus area.");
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
