"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Layers,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { ServiceItemFormDialog } from "@/components/services/service-item-dialogs";
import { SearchInput } from "@/components/shared/data-controls";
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
import {
  TICKET_TYPE_LABELS,
  TICKET_TYPE_OPTIONS,
} from "@/lib/ticket-constants";
import { cn } from "@/lib/utils";

const TYPE_BADGE_VARIANT = {
  MAINTENANCE: "warning",
  LAPORAN_KHUSUS: "info",
  INSTALASI: "success",
  TERMINASI: "muted",
};

function TypeBadge({ type }) {
  return (
    <Badge variant={TYPE_BADGE_VARIANT[type] || "outline"}>
      {TICKET_TYPE_LABELS[type] || type}
    </Badge>
  );
}

export function ServiceItemsClient({
  initialServiceItems,
  canManageServiceItems,
}) {
  const toast = useToast();
  const [items, setItems] = useState(initialServiceItems);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createType, setCreateType] = useState("MAINTENANCE");
  const [editTarget, setEditTarget] = useState(null);

  const fetchServiceItems = async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/service-items");
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal memuat data layanan.");
        return;
      }
      setItems(payload.data);
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengambil data layanan.");
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return items.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (TICKET_TYPE_LABELS[item.type] || item.type)
          .toLowerCase()
          .includes(q)
      );
    });
  }, [items, search, typeFilter]);

  const activeCount = items.filter((item) => item.isActive).length;
  const usedTypes = new Set(items.map((item) => item.type)).size;
  const emptyType =
    typeFilter === "all" ? "MAINTENANCE" : typeFilter;

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchServiceItems();
  }

  function openCreate() {
    setCreateType(emptyType);
    setCreateOpen(true);
  }

  async function handleDelete(item) {
    const confirmed = window.confirm(
      `Hapus layanan "${item.name}" (${TICKET_TYPE_LABELS[item.type]})? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;

    setDeletingId(item.id);
    try {
      const response = await fetch(`/api/service-items/${item.id}`, {
        method: "DELETE",
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus layanan.");
        return;
      }

      toast.success(payload.message || "Layanan berhasil dihapus.");
      fetchServiceItems();
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghapus layanan.");
    } finally {
      setDeletingId(null);
    }
  }

  function renderDeleteButton(item, size = "xs") {
    if (!canManageServiceItems) return null;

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
        title="Layanan"
        description="Kelola daftar layanan/kendala per jenis tiket: Maintenance, Laporan Khusus, Instalasi, dan Terminasi."
        actions={
          canManageServiceItems ? (
            <Button type="button" onClick={openCreate}>
              <Plus className="size-4" />
              Tambah Layanan
            </Button>
          ) : null
        }
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Layanan"
          value={items.length}
          subtitle="Seluruh jenis tiket"
          icon={ListChecks}
          tone="primary"
        />
        <StatCard
          title="Layanan Aktif"
          value={activeCount}
          subtitle="Muncul di dropdown formulir tiket"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          title="Jenis Terisi"
          value={`${usedTypes}/4`}
          subtitle="Maintenance, Laporan Khusus, Instalasi, Terminasi"
          icon={Layers}
          tone="purple"
        />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-1 flex-col gap-3 sm:max-w-2xl sm:flex-row sm:items-center">
            <div className="flex-1">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch("")}
                placeholder="Cari nama layanan..."
                ariaLabel="Cari layanan"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter jenis layanan"
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10 sm:w-48"
            >
              <option value="all">Semua Jenis</option>
              {TICKET_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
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
            title="Gagal memuat layanan"
            message={errorMessage}
            onRetry={() => refresh()}
          />
        ) : loading && items.length === 0 ? (
          <LoadingState message="Memuat data layanan..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title={
              search || typeFilter !== "all"
                ? "Layanan tidak ditemukan"
                : "Belum ada data layanan"
            }
            description={
              search || typeFilter !== "all"
                ? "Ubah kata kunci atau filter jenis layanan."
                : "Tambahkan layanan agar muncul sebagai dropdown pada formulir tiket."
            }
            action={
              canManageServiceItems ? (
                <Button type="button" size="sm" onClick={openCreate}>
                  <Plus className="size-3.5" />
                  Tambah Layanan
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
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {item.name}
                      </p>
                      <div className="mt-1">
                        <TypeBadge type={item.type} />
                      </div>
                    </div>
                    <StatusBadge isActive={item.isActive} />
                  </div>
                  {canManageServiceItems ? (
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
                    <TableHead>Jenis Layanan</TableHead>
                    <TableHead>Nama Layanan / Kendala</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageServiceItems ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <TypeBadge type={item.type} />
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {item.name}
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={item.isActive} />
                      </TableCell>
                      {canManageServiceItems ? (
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

      {canManageServiceItems ? (
        <>
          <ServiceItemFormDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            defaultType={createType}
            onSuccess={(_created, msg) => refresh(msg)}
          />
          <ServiceItemFormDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            serviceItem={editTarget}
            onSuccess={(_updated, msg) => refresh(msg)}
          />
        </>
      ) : null}
    </div>
  );
}
