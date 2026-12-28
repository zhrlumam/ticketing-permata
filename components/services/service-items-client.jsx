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
import {
  SERVICE_CATEGORY_BADGE_VARIANTS,
  SERVICE_CATEGORY_LABELS,
  supportsServiceCategory,
} from "@/lib/service-item-constants";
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

const CATEGORY_BADGE_VARIANT = SERVICE_CATEGORY_BADGE_VARIANTS;

function TypeBadge({ type }) {
  return (
    <Badge variant={TYPE_BADGE_VARIANT[type] || "outline"}>
      {TICKET_TYPE_LABELS[type] || type}
    </Badge>
  );
}

function CategoryBadge({ type, category }) {
  if (!supportsServiceCategory(type)) {
    return <span className="text-xs text-muted-foreground">-</span>;
  }

  if (!category) {
    return <Badge variant="muted">Belum diatur</Badge>;
  }

  return (
    <Badge variant={CATEGORY_BADGE_VARIANT[category] || "outline"}>
      {SERVICE_CATEGORY_LABELS[category] || category}
    </Badge>
  );
}

function StatusToggle({
  checked,
  disabled = false,
  loading = false,
  onToggle,
  label,
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        disabled={disabled || loading}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors",
          checked
            ? "border-primary bg-primary"
            : "border-border bg-muted",
          (disabled || loading) && "cursor-not-allowed opacity-60"
        )}
      >
        <span
          className={cn(
            "pointer-events-none block size-4 rounded-full bg-white shadow-sm transition-transform",
            checked ? "translate-x-5" : "translate-x-0.5"
          )}
        />
      </button>
      {loading ? (
        <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
      ) : (
        <span className="text-xs font-medium text-muted-foreground">
          {checked ? "Aktif" : "Nonaktif"}
        </span>
      )}
    </div>
  );
}

export function ServiceItemsClient({
  initialServiceItems,
  canManageServiceItems,
}) {
  const toast = useToast();
  const [items, setItems] = useState(initialServiceItems);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [typeFilter, setTypeFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [togglingId, setTogglingId] = useState(null);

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

  async function handleToggleStatus(item) {
    if (!canManageServiceItems || togglingId) return;

    const nextActive = !item.isActive;
    setTogglingId(item.id);
    setItems((prev) =>
      prev.map((current) =>
        current.id === item.id
          ? { ...current, isActive: nextActive }
          : current
      )
    );

    try {
      const response = await fetch(`/api/service-items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: item.type,
          name: item.name,
          category: item.category ?? null,
          isActive: nextActive,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        throw new Error(payload.message || "Gagal mengubah status layanan.");
      }

      toast.success(
        nextActive
          ? "Layanan berhasil diaktifkan."
          : "Layanan berhasil dinonaktifkan."
      );
    } catch (err) {
      setItems((prev) =>
        prev.map((current) =>
          current.id === item.id
            ? { ...current, isActive: item.isActive }
            : current
        )
      );
      toast.error(err.message || "Gagal mengubah status layanan.");
    } finally {
      setTogglingId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * limit, currentPage * limit),
    [filtered, currentPage, limit]
  );

  function renderDeleteButton(item, size = "xs") {
    if (!canManageServiceItems) return null;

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

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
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
          className="col-span-2 sm:col-span-1"
          title="Jenis Terisi"
          value={`${usedTypes}/4`}
          subtitle="Maintenance, Laporan Khusus, Instalasi, Terminasi"
          icon={Layers}
          tone="purple"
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
          <div className="order-3 flex w-full min-w-0 flex-col gap-2.5 sm:order-none sm:max-w-2xl sm:flex-1 sm:flex-row sm:items-center sm:gap-3">
            <div className="min-w-0 flex-1">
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
            className="order-2 w-full sm:order-none sm:w-auto"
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
              {paginated.map((item) => (
                <div key={item.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {item.name}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <TypeBadge type={item.type} />
                        {item.type === "MAINTENANCE" ? (
                          <CategoryBadge
                            type={item.type}
                            category={item.category}
                          />
                        ) : null}
                      </div>
                    </div>
                    <StatusToggle
                      checked={item.isActive}
                      disabled={!canManageServiceItems}
                      loading={togglingId === item.id}
                      onToggle={() => handleToggleStatus(item)}
                      label={`Ubah status ${item.name}`}
                    />
                  </div>
                  {canManageServiceItems ? (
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
                    <TableHead>Jenis Layanan</TableHead>
                    <TableHead>Nama Layanan / Kendala</TableHead>
                    <TableHead>Kategori Gangguan</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageServiceItems ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <TypeBadge type={item.type} />
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {item.name}
                      </TableCell>
                      <TableCell>
                        <CategoryBadge
                          type={item.type}
                          category={item.category}
                        />
                      </TableCell>
                      <TableCell>
                        <StatusToggle
                          checked={item.isActive}
                          disabled={!canManageServiceItems}
                          loading={togglingId === item.id}
                          onToggle={() => handleToggleStatus(item)}
                          label={`Ubah status ${item.name}`}
                        />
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
          <ConfirmDialog
            open={Boolean(deleteTarget)}
            onOpenChange={(open) => {
              if (!open) setDeleteTarget(null);
            }}
            title="Hapus Layanan?"
            description={
              deleteTarget
                ? `Layanan "${deleteTarget.name}" (${TICKET_TYPE_LABELS[deleteTarget.type]}) akan dihapus permanen.`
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
                  `/api/service-items/${deleteTarget.id}`,
                  { method: "DELETE" }
                );
                const payload = await response.json();
                if (!response.ok || !payload.success) {
                  throw new Error(
                    payload.message || "Gagal menghapus layanan."
                  );
                }
                const deletedId = deleteTarget.id;
                setItems((prev) =>
                  prev.filter((item) => item.id !== deletedId)
                );
                setDeleteTarget(null);
                toast.success(
                  payload.message || "Layanan berhasil dihapus."
                );
                fetchServiceItems();
              } catch (err) {
                setDeleteError(err.message || "Gagal menghapus layanan.");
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
