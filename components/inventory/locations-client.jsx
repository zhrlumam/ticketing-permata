"use client";

import { useCallback, useMemo, useState } from "react";
import { MapPin, Pencil, Plus, RefreshCw } from "lucide-react";
import { StockLocationDialog } from "@/components/inventory/inventory-dialogs";
import { InventorySubNav } from "@/components/inventory/inventory-nav";
import { SearchInput } from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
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
import { cn } from "@/lib/utils";

export function LocationsClient({
  initialLocations,
  resellerOptions = [],
  canManageInventory,
}) {
  const toast = useToast();
  const [locations, setLocations] = useState(initialLocations);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  const fetchLocations = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/inventory/locations");
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal memuat gudang stock.");
        return;
      }
      setLocations(payload.data);
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengambil gudang stock.");
    } finally {
      setLoading(false);
    }
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        (loc.code && loc.code.toLowerCase().includes(q)) ||
        (loc.description && loc.description.toLowerCase().includes(q)) ||
        (loc.resellerName &&
          loc.resellerName.toLowerCase().includes(q)) ||
        (loc.typeLabel && loc.typeLabel.toLowerCase().includes(q))
    );
  }, [locations, search]);

  function refresh(msg) {
    if (msg) toast.success(msg);
    fetchLocations();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Gudang Stock"
        description="Kelola titik penyimpanan stok material seperti Kantor, MGR, Server, Gudang Mitra, dan Teknisi. Gudang reseller tidak memiliki saldo stok."
        actions={
          canManageInventory ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Gudang
            </Button>
          ) : null
        }
      />

      <InventorySubNav />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex-1 sm:max-w-md">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Cari kode atau nama gudang stock..."
              ariaLabel="Cari gudang stock"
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
            title="Gagal memuat gudang"
            message={errorMessage}
            onRetry={() => refresh()}
          />
        ) : loading && locations.length === 0 ? (
          <LoadingState message="Memuat gudang stock..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="Belum ada gudang stock"
            description="Tambahkan gudang stock agar material dapat dicatat berdasarkan gudang penyimpanannya."
            action={
              canManageInventory ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Gudang
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {filtered.map((loc) => (
                <div key={loc.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-stat text-xs font-semibold text-primary">
                        {loc.code || "Tanpa Kode"}
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        {loc.name}
                      </p>
                    </div>
                    <StatusBadge isActive={loc.isActive} />
                  </div>
                  {loc.description ? (
                    <p className="text-xs text-muted-foreground">
                      {loc.description}
                    </p>
                  ) : null}
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge
                        variant={loc.type === "RESELLER" ? "secondary" : "outline"}
                      >
                        {loc.typeLabel || (loc.type === "RESELLER" ? "Reseller" : "Kantor")}
                        {loc.type === "RESELLER" && loc.resellerName
                          ? `: ${loc.resellerName}`
                          : ""}
                      </Badge>
                      <Badge variant="outline">
                        {loc.type === "RESELLER"
                          ? "Tanpa saldo stok"
                          : `${loc.balancesCount} material tersimpan`}
                      </Badge>
                    </div>
                    {canManageInventory ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEditTarget(loc)}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode</TableHead>
                    <TableHead>Nama Gudang</TableHead>
                    <TableHead>Jenis Gudang</TableHead>
                    <TableHead>Deskripsi</TableHead>
                    <TableHead>Material Tercatat</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageInventory ? (
                      <TableHead className="text-right">Aksi</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((loc) => (
                    <TableRow key={loc.id}>
                      <TableCell className="font-stat text-xs font-semibold text-primary">
                        {loc.code || "-"}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {loc.name}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            loc.type === "RESELLER" ? "secondary" : "outline"
                          }
                        >
                          {loc.typeLabel ||
                            (loc.type === "RESELLER" ? "Reseller" : "Kantor")}
                        </Badge>
                        {loc.type === "RESELLER" && loc.resellerName ? (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {loc.resellerName}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                        {loc.description || "-"}
                      </TableCell>
                      <TableCell>
                        {loc.type === "RESELLER" ? (
                          <span className="text-xs text-muted-foreground">
                            Tanpa saldo stok
                          </span>
                        ) : (
                          <Badge variant="outline">
                            {loc.balancesCount} material
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={loc.isActive} />
                      </TableCell>
                      {canManageInventory ? (
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setEditTarget(loc)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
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

      {canManageInventory ? (
        <>
          <StockLocationDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            resellerOptions={resellerOptions}
            onSuccess={(_created, msg) => refresh(msg)}
          />
          <StockLocationDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            location={editTarget}
            resellerOptions={resellerOptions}
            onSuccess={(_updated, msg) => refresh(msg)}
          />
        </>
      ) : null}
    </div>
  );
}
