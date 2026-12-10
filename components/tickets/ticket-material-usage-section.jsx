"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Package, Plus, Trash2 } from "lucide-react";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

let materialRowCounter = 0;

export function createEmptyMaterialRow() {
  materialRowCounter += 1;
  return {
    key: `material-${Date.now()}-${materialRowCounter}`,
    itemId: "",
    locationId: "",
    quantity: "",
    notes: "",
  };
}

function formatStock(value) {
  const number = Number(value || 0);
  return Number.isInteger(number)
    ? String(number)
    : number.toFixed(3).replace(/\.?0+$/, "");
}

export function TicketMaterialUsageSection({
  rows,
  onRowsChange,
  materialOptions = null,
  disabled = false,
}) {
  const materialItems = useMemo(
    () => materialOptions?.items || [],
    [materialOptions]
  );
  const materialLocations = useMemo(
    () => materialOptions?.locations || [],
    [materialOptions]
  );

  const balanceMap = useMemo(() => {
    const map = new Map();
    for (const balance of materialOptions?.balances || []) {
      map.set(
        `${balance.itemId}:${balance.locationId}`,
        Number(balance.quantity || 0)
      );
    }
    return map;
  }, [materialOptions]);

  const totalStockMap = useMemo(() => {
    const map = new Map();
    for (const balance of materialOptions?.balances || []) {
      map.set(
        balance.itemId,
        (map.get(balance.itemId) || 0) + Number(balance.quantity || 0)
      );
    }
    return map;
  }, [materialOptions]);

  const materialComboboxOptions = useMemo(
    () =>
      materialItems.map((item) => {
        const total = totalStockMap.get(item.id) || 0;
        return {
          value: item.id,
          label: item.code ? `${item.code} — ${item.name}` : item.name,
          sublabel: `${item.categoryName ? `${item.categoryName} · ` : ""}Satuan: ${item.unit}`,
          meta: `Stok: ${formatStock(total)} ${item.unit}`,
          searchText: `${item.code || ""} ${item.name} ${item.unit} ${item.categoryName || ""}`,
        };
      }),
    [materialItems, totalStockMap]
  );

  const filledRowCount = rows.filter(
    (row) => row.itemId || row.locationId || row.quantity || row.notes
  ).length;

  function getLocationsForRow(row, rowIndex) {
    const selectedItem = materialItems.find((item) => item.id === row.itemId);
    const unit = selectedItem?.unit || "";
    const otherSelectedKeys = new Set(
      rows
        .filter((_, index) => index !== rowIndex)
        .filter((item) => item.itemId && item.locationId)
        .map((item) => `${item.itemId}:${item.locationId}`)
    );

    return materialLocations.map((location) => {
      const stock = row.itemId
        ? balanceMap.get(`${row.itemId}:${location.id}`) ?? 0
        : 0;
      const key = row.itemId ? `${row.itemId}:${location.id}` : "";
      const isDuplicate = key ? otherSelectedKeys.has(key) : false;

      return {
        value: location.id,
        label: location.name,
        sublabel: location.code ? `Kode: ${location.code}` : undefined,
        meta: row.itemId
          ? isDuplicate
            ? "Duplikat baris"
            : `Stok: ${formatStock(stock)}${unit ? ` ${unit}` : ""}`
          : undefined,
        disabled: Boolean(row.itemId) && (stock <= 0 || isDuplicate),
        searchText: `${location.name} ${location.code || ""}`,
      };
    });
  }

  function updateRow(rowIndex, patch) {
    onRowsChange(
      rows.map((row, index) =>
        index === rowIndex ? { ...row, ...patch } : row
      )
    );
  }

  function handleSelectMaterial(rowIndex, itemId) {
    if (!itemId) {
      updateRow(rowIndex, { itemId: "", locationId: "", quantity: "" });
      return;
    }

    const otherSelectedKeys = new Set(
      rows
        .filter((_, index) => index !== rowIndex)
        .filter((row) => row.itemId && row.locationId)
        .map((row) => `${row.itemId}:${row.locationId}`)
    );

    const availableLocations = materialLocations.filter((location) => {
      const key = `${itemId}:${location.id}`;
      return (balanceMap.get(key) ?? 0) > 0 && !otherSelectedKeys.has(key);
    });

    updateRow(rowIndex, {
      itemId,
      locationId:
        availableLocations.length === 1 ? availableLocations[0].id : "",
    });
  }

  function handleAddRow() {
    onRowsChange([...rows, createEmptyMaterialRow()]);
  }

  function handleRemoveRow(rowIndex) {
    if (rows.length === 1) {
      onRowsChange([createEmptyMaterialRow()]);
      return;
    }
    onRowsChange(rows.filter((_, index) => index !== rowIndex));
  }

  return (
    <section className="space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-heading text-sm font-semibold text-foreground">
            Transaksi Penggunaan Material
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Material diambil dari master Material &amp; Stok. Stok baru
            dikurangi saat tiket berubah menjadi DONE.
          </p>
        </div>
        <span className="rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
          {filledRowCount} baris
        </span>
      </div>

      {materialItems.length === 0 || materialLocations.length === 0 ? (
        <div className="rounded-xl border border-amber-200 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
          Data material atau gudang stock belum tersedia. Tambahkan material di{" "}
          <Link
            href="/dashboard/inventory"
            className="font-semibold underline underline-offset-2"
          >
            Material &amp; Stok
          </Link>{" "}
          dan gudang di{" "}
          <Link
            href="/dashboard/inventory/locations"
            className="font-semibold underline underline-offset-2"
          >
            Gudang Stock
          </Link>
          .
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row, index) => {
            const selectedItem = materialItems.find(
              (item) => item.id === row.itemId
            );
            const selectedStock =
              row.itemId && row.locationId
                ? balanceMap.get(`${row.itemId}:${row.locationId}`) ?? 0
                : null;
            const overStock =
              selectedStock !== null &&
              Number(row.quantity) > Number(selectedStock);

            return (
              <div
                key={row.key}
                className="space-y-3 rounded-xl border border-border bg-background/50 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Package className="size-3.5 text-primary" />
                    Material #{index + 1}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="text-danger hover:bg-danger-soft"
                    onClick={() => handleRemoveRow(index)}
                    disabled={disabled}
                    aria-label={`Hapus baris material ${index + 1}`}
                  >
                    <Trash2 className="size-3.5" />
                    Hapus
                  </Button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-foreground">
                      Material (Nama / Kode)
                    </label>
                    <SearchableCombobox
                      value={row.itemId}
                      onChange={(value) => handleSelectMaterial(index, value)}
                      options={materialComboboxOptions}
                      placeholder="Cari nama atau kode material..."
                      searchPlaceholder="Ketik nama atau kode material..."
                      emptyText="Material tidak ditemukan."
                      disabled={disabled}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-foreground">
                      Gudang Sumber Stok
                    </label>
                    <SearchableCombobox
                      value={row.locationId}
                      onChange={(value) =>
                        updateRow(index, { locationId: value })
                      }
                      options={getLocationsForRow(row, index)}
                      placeholder={
                        row.itemId
                          ? "Pilih gudang stock..."
                          : "Pilih material dulu"
                      }
                      searchPlaceholder="Cari nama gudang stock..."
                      emptyText="Gudang stock tidak ditemukan."
                      disabled={disabled || !row.itemId}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-foreground">
                      Jumlah Pemakaian
                      {selectedItem ? ` (${selectedItem.unit})` : ""}
                    </label>
                    <input
                      type="number"
                      min="0.001"
                      step="0.001"
                      value={row.quantity}
                      onChange={(event) =>
                        updateRow(index, { quantity: event.target.value })
                      }
                      placeholder="0"
                      disabled={disabled}
                      className={cn(
                        "h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60",
                        overStock && "border-danger focus-visible:border-danger"
                      )}
                    />
                    {selectedStock !== null ? (
                      <p
                        className={cn(
                          "text-[11px]",
                          overStock
                            ? "font-medium text-danger"
                            : "text-muted-foreground"
                        )}
                      >
                        Stok tersedia: {formatStock(selectedStock)}{" "}
                        {selectedItem?.unit || ""}
                        {overStock ? " — jumlah melebihi stok." : ""}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-foreground">
                      Catatan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={row.notes}
                      onChange={(event) =>
                        updateRow(index, { notes: event.target.value })
                      }
                      placeholder="Contoh: material terpasang di ODP"
                      disabled={disabled}
                      className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddRow}
            disabled={disabled}
          >
            <Plus className="size-3.5" />
            Tambah Material
          </Button>
        </div>
      )}
    </section>
  );
}
