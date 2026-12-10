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

export function ResellersClient({
  initialResellers,
  initialAreas = [],
  canManageResellers,
}) {
  const toast = useToast();
  const [resellers, setResellers] = useState(initialResellers);
  const [areas] = useState(initialAreas);
  const [search, setSearch] = useState("");
  const [areaFilter, setAreaFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [deletingId, setDeletingId] = useState(null);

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

  async function handleDelete(reseller) {
    const confirmed = window.confirm(
      `Hapus reseller ${reseller.name}? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;

    setDeletingId(reseller.id);
    try {
      const response = await fetch(`/api/resellers/${reseller.id}`, {
        method: "DELETE",
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus reseller.");
        return;
      }

      toast.success(payload.message || "Reseller berhasil dihapus.");
      fetchResellers();
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghapus reseller.");
    } finally {
      setDeletingId(null);
    }
  }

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
        onClick={() => handleDelete(reseller)}
        disabled={isUsed || deletingId === reseller.id}
        title={
          isUsed
            ? "Reseller masih memiliki pelanggan atau tiket Instalasi."
            : "Hapus reseller"
        }
        className={cn(isUsed && "opacity-60")}
      >
        {deletingId === reseller.id ? (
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

      <section className="grid gap-4 sm:grid-cols-2">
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
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-1 flex-col gap-3 sm:max-w-2xl sm:flex-row sm:items-center">
            <div className="flex-1">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch("")}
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
            className="w-full sm:w-auto"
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
              {filtered.map((reseller) => (
                <div key={reseller.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {reseller.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {reseller.areas?.length
                          ? reseller.areas
                              .map((area) => `${area.code} — ${area.name}`)
                              .join(" · ")
                          : "Tanpa area"}
                      </p>
                    </div>
                    <Badge variant="secondary">
                      {reseller.customersCount} pelanggan
                    </Badge>
                  </div>
                  {canManageResellers ? (
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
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
                    <TableHead>Area</TableHead>
                    <TableHead>Pelanggan</TableHead>
                    {canManageResellers ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((reseller) => (
                    <TableRow key={reseller.id}>
                      <TableCell className="font-semibold text-foreground">
                        {reseller.name}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {reseller.areas?.length ? (
                          <div className="flex flex-wrap gap-1">
                            {reseller.areas.map((area) => (
                              <Badge
                                key={area.id}
                                variant="outline"
                                title={area.name}
                              >
                                {area.code}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          "-"
                        )}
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
        </>
      ) : null}
    </div>
  );
}
