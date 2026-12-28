"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Package, Plus, Trash2 } from "lucide-react";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { SerialScanInput } from "@/components/shared/serial-scan-input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

let materialRowCounter = 0;

export function createEmptyMaterialRow(source = "GUDANG_KANTOR") {
  materialRowCounter += 1;
  return {
    key: `material-${Date.now()}-${materialRowCounter}`,
    source,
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

function isRowFilled(row) {
  return Boolean(row.itemId || row.locationId || row.quantity || row.notes);
}

function locationTypeOf(location) {
  return location?.type === "RESELLER" ? "RESELLER" : "KANTOR";
}

export function TicketMaterialUsageSection({
  rows,
  onRowsChange,
  materialOptions = null,
  disabled = false,
  title = "Transaksi Penggunaan Material",
  description = "Pilih sumber material terlebih dahulu. Material kantor mengurangi stok saat tiket selesai (DONE), material reseller hanya dicatat sebagai pemakaian dari reseller.",
}) {
  const materialItems = useMemo(
    () => materialOptions?.items || [],
    [materialOptions]
  );
  const materialLocations = useMemo(
    () => materialOptions?.locations || [],
    [materialOptions]
  );
  const officeLocations = useMemo(
    () => materialLocations.filter((l) => locationTypeOf(l) === "KANTOR"),
    [materialLocations]
  );
  const resellerLocations = useMemo(
    () => materialLocations.filter((l) => locationTypeOf(l) === "RESELLER"),
    [materialLocations]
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

  const resellerMaterialComboboxOptions = useMemo(
    () =>
      materialItems.map((item) => ({
        value: item.id,
        label: item.code ? `${item.code} — ${item.name}` : item.name,
        sublabel: `${item.categoryName ? `${item.categoryName} · ` : ""}Satuan: ${item.unit}`,
        meta: "Tanpa potong stok kantor",
        searchText: `${item.code || ""} ${item.name} ${item.unit} ${item.categoryName || ""}`,
      })),
    [materialItems]
  );

  const filledRowCount = rows.filter(isRowFilled).length;

  function locationsForSource(source) {
    return source === "RESELLER" ? resellerLocations : officeLocations;
  }

  function getLocationsForRow(row, rowIndex) {
    const isReseller = row.source === "RESELLER";
    const selectedItem = materialItems.find((item) => item.id === row.itemId);
    const unit = selectedItem?.unit || "";
    const otherSelectedKeys = new Set(
      rows
        .filter((_, index) => index !== rowIndex)
        .filter((item) => item.itemId && item.locationId)
        .map((item) => `${item.itemId}:${item.locationId}`)
    );

    return locationsForSource(row.source).map((location) => {
      const stock = row.itemId
        ? balanceMap.get(`${row.itemId}:${location.id}`) ?? 0
        : 0;
      const key = row.itemId ? `${row.itemId}:${location.id}` : "";
      const isDuplicate = key ? otherSelectedKeys.has(key) : false;
      const resellerLabel = location.resellerName
        ? `Reseller: ${location.resellerName}`
        : "Gudang Reseller";

      return {
        value: location.id,
        label: location.name,
        sublabel: isReseller
          ? resellerLabel
          : location.code
            ? `Kode: ${location.code}`
            : undefined,
        meta: isReseller
          ? isDuplicate
            ? "Duplikat baris"
            : "Tanpa saldo stok"
          : row.itemId
            ? isDuplicate
              ? "Duplikat baris"
              : `Stok: ${formatStock(stock)}${unit ? ` ${unit}` : ""}`
            : undefined,
        disabled: isReseller
          ? isDuplicate
          : Boolean(row.itemId) && (stock <= 0 || isDuplicate),
        searchText: `${location.name} ${location.code || ""} ${location.resellerName || ""}`,
      };
    });
  }

  function updateRow(rowIndex, patch) {
    onRowsChange((prev) =>
      prev.map((row, index) => (index === rowIndex ? { ...row, ...patch } : row))
    );
  }

  function handleChangeSource(rowIndex, source) {
    const next = createEmptyMaterialRow(source);
    onRowsChange((prev) =>
      prev.map((row, index) => (index === rowIndex ? { ...next, key: row.key } : row))
    );
  }

  function handleSelectMaterial(rowIndex, itemId) {
    if (!itemId) {
      updateRow(rowIndex, { itemId: "", locationId: "", quantity: "" });
      return;
    }

    const row = rows[rowIndex];
    const isReseller = row?.source === "RESELLER";
    const otherSelectedKeys = new Set(
      rows
        .filter((_, index) => index !== rowIndex)
        .filter((r) => r.itemId && r.locationId)
        .map((r) => `${r.itemId}:${r.locationId}`)
    );

    const availableLocations = locationsForSource(row?.source).filter(
      (location) => {
        const key = `${itemId}:${location.id}`;
        if (otherSelectedKeys.has(key)) return false;
        if (isReseller) return true;
        return (balanceMap.get(key) ?? 0) > 0;
      }
    );

    updateRow(rowIndex, {
      itemId,
      locationId:
        availableLocations.length === 1 ? availableLocations[0].id : "",
    });
  }

  function handleAddRow() {
    onRowsChange((prev) => [...prev, createEmptyMaterialRow()]);
  }

  function handleRemoveRow(rowIndex) {
    if (rows.length <= 1) {
      onRowsChange(() => [createEmptyMaterialRow()]);
      return;
    }
    onRowsChange((prev) => prev.filter((_, index) => index !== rowIndex));
  }

  const inputClass =
    "h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <section className="space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-heading text-sm font-semibold text-foreground">
            {title}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {description}
          </p>
        </div>
        <span className="rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
          {filledRowCount} baris
        </span>
      </div>

      <div className="space-y-3">
        {rows.map((row, index) => {
          const isReseller = row.source === "RESELLER";
          const selectedItem = materialItems.find(
            (item) => item.id === row.itemId
          );
          const selectedStock =
            !isReseller && row.itemId && row.locationId
              ? balanceMap.get(`${row.itemId}:${row.locationId}`) ?? 0
              : null;
          const overStock =
            selectedStock !== null &&
            Number(row.quantity) > Number(selectedStock);
          const isModemItem =
            selectedItem?.name?.toLowerCase().includes("modem") ||
            selectedItem?.categoryName?.toLowerCase().includes("modem");
          const modemQuantity = Number(row.quantity);
          const snCount =
            Number.isInteger(modemQuantity) && modemQuantity > 0
              ? Math.min(modemQuantity, 100)
              : 1;
          const snValues = String(row.notes || "")
            .split(/[,\n]/)
            .map((serial) => serial.trim());

          function updateSerialNumber(snIndex, value) {
            const next = Array.from(
              { length: snCount },
              (_, i) => snValues[i] || ""
            );
            next[snIndex] = value;
            updateRow(index, { notes: next.join(", ") });
          }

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

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-foreground">
                  Sumber Material
                </label>
                <select
                  value={row.source || "GUDANG_KANTOR"}
                  onChange={(event) =>
                    handleChangeSource(index, event.target.value)
                  }
                  disabled={disabled}
                  className={inputClass}
                >
                  <option value="GUDANG_KANTOR">Gudang Kantor</option>
                  <option value="RESELLER">Gudang Reseller</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-foreground">
                    Material (Nama / Kode)
                  </label>
                  <SearchableCombobox
                    value={row.itemId}
                    onChange={(value) => handleSelectMaterial(index, value)}
                    options={
                      isReseller
                        ? resellerMaterialComboboxOptions
                        : materialComboboxOptions
                    }
                    placeholder="Cari nama atau kode material..."
                    searchPlaceholder="Ketik nama atau kode material..."
                    emptyText="Material tidak ditemukan."
                    disabled={disabled}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-foreground">
                    {isReseller ? "Gudang Reseller" : "Gudang Kantor (Sumber Stok)"}
                  </label>
                  <SearchableCombobox
                    value={row.locationId}
                    onChange={(value) => updateRow(index, { locationId: value })}
                    options={getLocationsForRow(row, index)}
                    placeholder={
                      row.itemId
                        ? isReseller
                          ? "Pilih gudang reseller..."
                          : "Pilih gudang kantor..."
                        : "Pilih material dulu"
                    }
                    searchPlaceholder="Cari nama gudang..."
                    emptyText={
                      isReseller
                        ? "Gudang reseller tidak ditemukan."
                        : "Gudang kantor tidak ditemukan."
                    }
                    disabled={disabled || !row.itemId}
                  />
                  {isReseller && resellerLocations.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      Belum ada gudang reseller. Buat di menu Gudang Stock
                      dengan Jenis Gudang Reseller.
                    </p>
                  ) : null}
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
                      inputClass,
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
                  ) : isReseller ? (
                    <p className="text-[11px] text-muted-foreground">
                      Pemakaian reseller tidak mengurangi stok kantor.
                    </p>
                  ) : null}
                </div>

                {isModemItem ? (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-xs font-semibold text-foreground">
                      SN Modem (Wajib — {snCount} unit)
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {Array.from({ length: snCount }).map((_, snIndex) => (
                        <SerialScanInput
                          key={snIndex}
                          value={snValues[snIndex] || ""}
                          onChange={(value) =>
                            updateSerialNumber(snIndex, value)
                          }
                          placeholder={`SN Modem ${snIndex + 1} (contoh: ZTEG12345678)`}
                          ariaLabel={`SN Modem unit ${snIndex + 1}`}
                          disabled={disabled}
                          className={inputClass}
                          scannerTitle={`Scan Barcode Modem — Unit ${snIndex + 1}`}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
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
                      className={inputClass}
                    />
                  </div>
                )}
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

      {materialItems.length === 0 || materialLocations.length === 0 ? (
        <div className="rounded-xl border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
          Data material atau gudang belum tersedia. Tambahkan material di{" "}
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
          . Gudang reseller dibuat dengan Jenis Gudang Reseller dan tidak
          memiliki saldo stok.
        </div>
      ) : null}
    </section>
  );
}
