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
import { SearchInput } from "@/components/shared/data-controls";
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
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deletingId, setDeletingId] = useState(null);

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

  async function handleDelete(item) {
    const confirmed = window.confirm(
      `Hapus tipe ODP "${item.name}"? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;

    setDeletingId(item.id);
    try {
      const response = await fetch(`/api/odp-types/${item.id}`, {
        method: "DELETE",
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus tipe ODP.");
        return;
      }

      toast.success(payload.message || "Tipe ODP berhasil dihapus.");
      fetchOdpTypes();
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghapus tipe ODP.");
    } finally {
      setDeletingId(null);
    }
  }

  function renderDeleteButton(item, size = "xs") {
    if (!canManageOdpTypes) return null;

    return (
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => handleDelete(item)}
        disabled={deletingId === item.id}
      >
        {deletingId === item.id ? (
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

      <section className="grid gap-4 sm:grid-cols-2">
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
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex-1 sm:max-w-md">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Cari tipe ODP..."
              ariaLabel="Cari tipe ODP"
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
              {filtered.map((item) => (
                <div key={item.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {item.name}
                    </p>
                    <StatusBadge isActive={item.isActive} />
                  </div>
                  {canManageOdpTypes ? (
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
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
                  {filtered.map((item) => (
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
        </>
      ) : null}
    </div>
  );
}
