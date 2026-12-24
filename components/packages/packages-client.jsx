"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pencil, Plus, RefreshCw, Trash2, Wifi } from "lucide-react";
import { PackageFormDialog } from "@/components/packages/package-dialogs";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  FilterDropdown,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/states";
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

const RUPIAH_FORMATTER = new Intl.NumberFormat("id-ID");

function formatRupiah(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "Rp0";
  return `Rp${RUPIAH_FORMATTER.format(amount)}`;
}

export function PackagesClient({ initialPackages, canManagePackages }) {
  const toast = useToast();
  const [packages, setPackages] = useState(initialPackages);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const isFirstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPackages = useCallback(
    async ({ targetSearch, signal } = {}) => {
      setLoading(true);
      setErrorMessage("");
      try {
        const params = new URLSearchParams();
        const q = targetSearch ?? debouncedSearch;
        if (q) params.set("search", q);

        const res = await fetch(`/api/service-packages?${params.toString()}`, {
          signal,
        });
        const payload = await res.json();
        if (!res.ok || !payload.success) {
          setErrorMessage(payload.message || "Gagal memuat daftar paket.");
          return;
        }
        setPackages(payload.data);
      } catch (err) {
        if (err.name === "AbortError") return;
        setErrorMessage("Terjadi kesalahan saat mengambil data paket.");
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch]
  );

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const controller = new AbortController();
    fetchPackages({ targetSearch: debouncedSearch, signal: controller.signal });
    return () => controller.abort();
  }, [debouncedSearch, fetchPackages]);

  function handleRefresh(message) {
    if (message) toast.success(message);
    fetchPackages({ targetSearch: debouncedSearch });
  }

  const activeCount = packages.filter((p) => p.isActive).length;

  const totalPages = Math.max(1, Math.ceil(packages.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => packages.slice((currentPage - 1) * limit, currentPage * limit),
    [packages, currentPage, limit]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operasional"
        title="Paket Internet"
        description="Kelola daftar paket internet agar dapat dipilih langsung saat menambah atau mengedit Data Pelanggan."
        actions={
          canManagePackages ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Paket
            </Button>
          ) : null
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatCard
          title="Total Paket"
          value={packages.length}
          subtitle="Terdaftar di database"
          icon={Wifi}
          tone="primary"
        />
        <StatCard
          title="Paket Aktif"
          value={activeCount}
          subtitle="Tersedia pada pilihan pelanggan"
          icon={Wifi}
          tone="success"
        />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6">
          <div className="order-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground sm:order-none sm:gap-2 sm:text-sm">
            <span>Show</span>
            <FilterDropdown
              ariaLabel="Jumlah data per halaman"
              className="w-24 sm:w-20"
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
          <div className="order-3 w-full min-w-0 sm:order-none sm:max-w-md sm:flex-1">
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
              placeholder="Cari nama atau keterangan paket..."
              ariaLabel="Cari paket"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => handleRefresh()}
            disabled={loading}
            className="order-2 w-full sm:order-none sm:w-auto"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            Muat Ulang
          </Button>
        </div>

        {errorMessage ? (
          <ErrorState
            title="Gagal memuat paket"
            message={errorMessage}
            onRetry={() => handleRefresh()}
          />
        ) : loading && packages.length === 0 ? (
          <LoadingState message="Memuat daftar paket..." />
        ) : packages.length === 0 ? (
          <EmptyState
            icon={Wifi}
            title="Belum ada paket internet"
            description="Tambahkan paket internet agar dapat dipilih langsung pada form Data Pelanggan."
            action={
              canManagePackages ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Paket
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-border md:hidden">
              {paginated.map((pkg) => (
                <div key={pkg.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {pkg.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {pkg.speedMbps ? `${pkg.speedMbps} Mbps` : "Kecepatan belum diisi"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Fee Sales:{" "}
                        <span className="font-stat font-semibold text-foreground">
                          {formatRupiah(pkg.salesFee)}
                        </span>
                      </p>
                    </div>
                    <StatusBadge isActive={pkg.isActive} />
                  </div>
                  {pkg.description ? (
                    <p className="text-xs text-muted-foreground">
                      {pkg.description}
                    </p>
                  ) : null}
                  {canManagePackages ? (
                    <div className="flex items-center gap-2 border-t border-border/60 pt-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1 sm:flex-none"
                        onClick={() => setEditTarget(pkg)}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Hapus paket ${pkg.name}`}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(pkg);
                        }}
                      >
                        <Trash2 className="size-3.5" />
                        Hapus
                      </Button>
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
                    <TableHead>Nama Paket</TableHead>
                    <TableHead>Kecepatan</TableHead>
                    <TableHead>Fee Sales</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map((pkg) => (
                    <TableRow key={pkg.id}>
                      <TableCell className="font-semibold text-foreground">
                        {pkg.name}
                      </TableCell>
                      <TableCell className="font-stat text-xs text-primary">
                        {pkg.speedMbps ? `${pkg.speedMbps} Mbps` : "-"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-stat text-xs font-semibold text-foreground">
                        {formatRupiah(pkg.salesFee)}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {pkg.description || "-"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={pkg.isActive} />
                      </TableCell>
                      <TableCell className="text-right">
                        {canManagePackages ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setEditTarget(pkg)}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              aria-label={`Hapus paket ${pkg.name}`}
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => {
                                setDeleteError("");
                                setDeleteTarget(pkg);
                              }}
                            >
                              <Trash2 className="size-3.5" />
                              Hapus
                            </Button>
                          </div>
                        ) : null}
                      </TableCell>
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
          totalItems={packages.length}
          currentCount={paginated.length}
          limit={limit}
          itemLabel="entries"
          loading={loading}
          onPageChange={setPage}
        />
      </Card>

      {canManagePackages ? (
        <>
          <PackageFormDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            onSuccess={(_created, msg) => handleRefresh(msg)}
          />

          <PackageFormDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            pkg={editTarget}
            onSuccess={(_updated, msg) => handleRefresh(msg)}
          />

          <ConfirmDialog
            open={Boolean(deleteTarget)}
            onOpenChange={(open) => {
              if (!open) setDeleteTarget(null);
            }}
            title="Hapus Paket Internet?"
            description={
              deleteTarget
                ? `Paket "${deleteTarget.name}" akan dihapus permanen. Relasi paket pada pelanggan dan tiket akan dilepas.`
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
                const res = await fetch(
                  `/api/service-packages/${deleteTarget.id}`,
                  { method: "DELETE" }
                );
                const json = await res.json();
                if (!res.ok || !json.success) {
                  throw new Error(
                    json.message || "Gagal menghapus paket internet."
                  );
                }
                const deletedId = deleteTarget.id;
                setPackages((prev) =>
                  prev.filter((item) => item.id !== deletedId)
                );
                setDeleteTarget(null);
                handleRefresh(json.message);
              } catch (err) {
                setDeleteError(
                  err.message || "Gagal menghapus paket internet."
                );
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
