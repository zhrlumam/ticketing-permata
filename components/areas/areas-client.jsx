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
import { SearchInput } from "@/components/shared/data-controls";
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
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deletingId, setDeletingId] = useState(null);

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

  async function handleDelete(area) {
    const confirmed = window.confirm(
      `Hapus area ${area.code} — ${area.name}? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;

    setDeletingId(area.id);
    try {
      const response = await fetch(`/api/areas/${area.id}`, {
        method: "DELETE",
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus area.");
        return;
      }

      toast.success(payload.message || "Area berhasil dihapus.");
      fetchAreas();
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghapus area.");
    } finally {
      setDeletingId(null);
    }
  }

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
        onClick={() => handleDelete(area)}
        disabled={isUsed || deletingId === area.id}
        title={
          isUsed
            ? "Area masih digunakan oleh reseller, pelanggan, atau tiket Instalasi."
            : "Hapus area"
        }
        className={cn(isUsed && "opacity-60")}
      >
        {deletingId === area.id ? (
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

      <section className="grid gap-4 sm:grid-cols-2">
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
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex-1 sm:max-w-md">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Cari kode atau nama area..."
              ariaLabel="Cari area"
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
              {filtered.map((area) => (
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
                    <Badge variant="secondary">
                      {area.resellersCount} reseller
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {area.customersCount} pelanggan terhubung
                  </p>
                  {canManageAreas ? (
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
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
                  {filtered.map((area) => (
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
        </>
      ) : null}
    </div>
  );
}
