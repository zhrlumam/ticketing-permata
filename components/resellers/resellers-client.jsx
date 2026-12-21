"use client";

import { useMemo, useState } from "react";
import {
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Store,
  Trash2,
  Users,
} from "lucide-react";
import { ResellerFormDialog } from "@/components/resellers/reseller-dialogs";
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

function AreaBadgeList({ areas = [], maxVisible = 3 }) {
  if (areas.length === 0) {
    return <span className="text-xs text-muted-foreground">-</span>;
  }

  const visible = areas.slice(0, maxVisible);
  const hidden = areas.slice(maxVisible);
  const fullLabel = areas
    .map((area) => `${area.code} — ${area.name}`)
    .join("\n");

  return (
    <div
      className="flex max-w-full flex-wrap items-center gap-1.5"
      title={fullLabel}
    >
      {visible.map((area) => (
        <Badge
          key={area.id}
          variant="outline"
          title={`${area.code} — ${area.name}`}
          className="shrink-0"
        >
          {area.code}
        </Badge>
      ))}
      {hidden.length > 0 ? (
        <Badge
          variant="muted"
          className="shrink-0"
          title={`Area lainnya:\n${hidden
            .map((area) => `${area.code} — ${area.name}`)
            .join("\n")}`}
        >
          +{hidden.length} area
        </Badge>
      ) : null}
    </div>
  );
}

export function ResellersClient({
  initialResellers,
  initialAreas = [],
  canManageResellers,
}) {
  const toast = useToast();
  const [resellers, setResellers] = useState(initialResellers);
  const [areas] = useState(initialAreas);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [areaFilter, setAreaFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  const fetchResellers = async ({ areaId = areaFilter } = {}) => {
    setLoading(true);
    setErrorMessage("");
    try {
      const params = new URLSearchParams();
      if (areaId !== "all") params.set("areaId", areaId);

      const response = await fetch(`/api/resellers?${params.toString()}`);
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal memuat data reseller.");
        return;
      }
      setResellers(payload.data);
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengambil data reseller.");
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return resellers;
    return resellers.filter(
      (reseller) =>
        reseller.name.toLowerCase().includes(q) ||
        (reseller.areas || []).some(
          (area) =>
            area.code.toLowerCase().includes(q) ||
            area.name.toLowerCase().includes(q)
        )
    );
  }, [resellers, search]);

  const totalCustomers = resellers.reduce(
    (total, reseller) => total + reseller.customersCount,
    0
  );

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchResellers();
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * limit, currentPage * limit),
    [filtered, currentPage, limit]
  );

  function renderDeleteButton(reseller, size = "xs") {
    if (!canManageResellers) return null;

    const isUsed =
      reseller.customersCount > 0 ||
      reseller.installationTicketsCount > 0;

    return (
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => {
          setDeleteError("");
          setDeleteTarget(reseller);
        }}
        title={isUsed ? "Hapus paksa reseller" : "Hapus reseller"}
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
        title="Reseller"
        description="Kelola reseller ISP beserta areanya agar setiap pelanggan dapat dihubungkan ke reseller penanggung jawab."
        actions={
          canManageResellers ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Reseller
            </Button>
          ) : null
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatCard
          title="Total Reseller"
          value={resellers.length}
          subtitle="Reseller terdaftar"
          icon={Store}
          tone="primary"
        />
        <StatCard
          title="Pelanggan Terhubung"
          value={totalCustomers}
          subtitle="Pada reseller yang ditampilkan"
          icon={Users}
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
          <div className="order-3 col-span-2 flex min-w-0 flex-1 flex-col gap-2.5 sm:order-none sm:max-w-2xl sm:flex-row sm:items-center sm:gap-3">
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
                placeholder="Cari nama reseller atau area..."
                ariaLabel="Cari reseller"
              />
            </div>
            <select
              value={areaFilter}
              onChange={(e) => {
                const nextArea = e.target.value;
                setAreaFilter(nextArea);
                fetchResellers({ areaId: nextArea });
              }}
              aria-label="Filter area"
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10 sm:w-48"
            >
              <option value="all">Semua Area</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.code} — {area.name}
                </option>
              ))}
            </select>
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
            title="Gagal memuat reseller"
            message={errorMessage}
            onRetry={() => refresh()}
          />
        ) : loading && resellers.length === 0 ? (
          <LoadingState message="Memuat data reseller..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Store}
            title={
              search || areaFilter !== "all"
                ? "Reseller tidak ditemukan"
                : "Belum ada data reseller"
            }
            description={
              search || areaFilter !== "all"
                ? "Ubah kata kunci atau filter area untuk mencari reseller lain."
                : "Tambahkan reseller terlebih dahulu agar dapat dipilih pada Data Pelanggan."
            }
            action={
              canManageResellers && !search && areaFilter === "all" ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Reseller
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {paginated.map((reseller) => (
                <div key={reseller.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {reseller.name}
                      </p>
                      <div className="mt-1.5">
                        <AreaBadgeList
                          areas={reseller.areas || []}
                          maxVisible={3}
                        />
                      </div>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {reseller.customersCount} pelanggan
                    </Badge>
                  </div>
                  {canManageResellers ? (
                    <div className="flex items-center gap-2 border-t border-border/60 pt-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1 sm:flex-none"
                        onClick={() => setEditTarget(reseller)}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                      {renderDeleteButton(reseller, "sm")}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Reseller</TableHead>
                    <TableHead>Area Layanan</TableHead>
                    <TableHead>Pelanggan</TableHead>
                    {canManageResellers ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map((reseller) => (
                    <TableRow key={reseller.id}>
                      <TableCell className="font-semibold text-foreground">
                        {reseller.name}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        <AreaBadgeList
                          areas={reseller.areas || []}
                          maxVisible={3}
                        />
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {reseller.customersCount} pelanggan
                        </Badge>
                      </TableCell>
                      {canManageResellers ? (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setEditTarget(reseller)}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                            {renderDeleteButton(reseller)}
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

      {canManageResellers ? (
        <>
          <ResellerFormDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            areas={areas}
            onSuccess={(_created, msg) => refresh(msg)}
          />
          <ResellerFormDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            reseller={editTarget}
            areas={areas}
            onSuccess={(_updated, msg) => refresh(msg)}
          />
          <ConfirmDialog
            open={Boolean(deleteTarget)}
            onOpenChange={(open) => {
              if (!open) setDeleteTarget(null);
            }}
            title={
              deleteTarget &&
              (deleteTarget.customersCount > 0 ||
                deleteTarget.installationTicketsCount > 0)
                ? "Hapus Paksa Reseller?"
                : "Hapus Reseller?"
            }
            description={
              deleteTarget
                ? deleteTarget.customersCount > 0 ||
                  deleteTarget.installationTicketsCount > 0
                  ? `Reseller "${deleteTarget.name}" masih terhubung ke pelanggan atau tiket instalasi. Relasi reseller akan dilepas dan data reseller dihapus permanen.`
                  : `Reseller "${deleteTarget.name}" akan dihapus permanen.`
                : ""
            }
            confirmLabel={
              deleteTarget &&
              (deleteTarget.customersCount > 0 ||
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
                deleteTarget.customersCount > 0 ||
                deleteTarget.installationTicketsCount > 0;
              setDeleteLoading(true);
              setDeleteError("");
              try {
                const url = isUsed
                  ? `/api/resellers/${deleteTarget.id}?force=true`
                  : `/api/resellers/${deleteTarget.id}`;
                const response = await fetch(url, {
                  method: "DELETE",
                });
                const payload = await response.json();
                if (!response.ok || !payload.success) {
                  throw new Error(
                    payload.message || "Gagal menghapus reseller."
                  );
                }
                const deletedId = deleteTarget.id;
                setResellers((prev) =>
                  prev.filter((item) => item.id !== deletedId)
                );
                setDeleteTarget(null);
                toast.success(
                  payload.message || "Reseller berhasil dihapus."
                );
                fetchResellers();
              } catch (err) {
                setDeleteError(err.message || "Gagal menghapus reseller.");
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
