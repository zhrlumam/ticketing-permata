"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pencil, Plus, RefreshCw, Wifi } from "lucide-react";
import { PackageFormDialog } from "@/components/packages/package-dialogs";
import { SearchInput } from "@/components/shared/data-controls";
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

export function PackagesClient({ initialPackages, canManagePackages }) {
  const toast = useToast();
  const [packages, setPackages] = useState(initialPackages);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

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

      <section className="grid gap-4 sm:grid-cols-2">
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
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex-1 sm:max-w-md">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Cari nama atau keterangan paket..."
              ariaLabel="Cari paket"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => handleRefresh()}
            disabled={loading}
            className="w-full sm:w-auto"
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
              {packages.map((pkg) => (
                <div key={pkg.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {pkg.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {pkg.speedMbps ? `${pkg.speedMbps} Mbps` : "Kecepatan belum diisi"}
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
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditTarget(pkg)}
                    >
                      <Pencil className="size-3.5" />
                      Edit
                    </Button>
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
                    <TableHead>Keterangan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {packages.map((pkg) => (
                    <TableRow key={pkg.id}>
                      <TableCell className="font-semibold text-foreground">
                        {pkg.name}
                      </TableCell>
                      <TableCell className="font-stat text-xs text-primary">
                        {pkg.speedMbps ? `${pkg.speedMbps} Mbps` : "-"}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {pkg.description || "-"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={pkg.isActive} />
                      </TableCell>
                      <TableCell className="text-right">
                        {canManagePackages ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setEditTarget(pkg)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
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
        </>
      ) : null}
    </div>
  );
}
