"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  FolderTree,
  Loader2,
  MapPin,
  Package,
  Ruler,
  ShieldAlert,
} from "lucide-react";
import { FormField } from "@/components/shared/data-controls";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  MANUAL_TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/validations/inventory";

function extractFieldErrors(payload) {
  const map = {};
  if (Array.isArray(payload?.errors)) {
    for (const issue of payload.errors) {
      if (issue.field && !map[issue.field]) {
        map[issue.field] = issue.message;
      }
    }
  }
  return map;
}

function CategoryDialogInner({ mode, category, onOpenChange, onSuccess }) {
  const isEdit = mode === "edit" && Boolean(category);
  const [form, setForm] = useState(() => ({
    code: category?.code || "",
    name: category?.name || "",
    description: category?.description || "",
  }));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setFieldErrors({});

    try {
      const endpoint = isEdit
        ? `/api/inventory/categories/${category.id}`
        : "/api/inventory/categories";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setErrorMessage(
          payload.message || "Gagal menyimpan kategori material."
        );
        setFieldErrors(extractFieldErrors(payload));
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menyimpan kategori.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-md">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
            <FolderTree className="size-5" />
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Kategori Material" : "Tambah Kategori Material"}
            </DialogTitle>
            <DialogDescription>
              Kelompokkan material operasional seperti Kabel, Modem, ODP, atau Aksesoris.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <FormField
          htmlFor="cat-code"
          label="Kode Kategori Material"
          required
          error={fieldErrors.code}
          hint="Dipakai sebagai awalan kode material otomatis. Contoh: FO, FOC, ONU."
        >
          <Input
            id="cat-code"
            value={form.code}
            onChange={(e) =>
              setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
            }
            disabled={submitting}
            placeholder="Contoh: FO"
            maxLength={5}
            required
          />
        </FormField>

        <FormField
          htmlFor="cat-name"
          label="Nama Kategori"
          required
          error={fieldErrors.name}
        >
          <Input
            id="cat-name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            disabled={submitting}
            placeholder="Contoh: Kabel Fiber Optic"
            required
          />
        </FormField>

        <FormField
          htmlFor="cat-desc"
          label="Deskripsi"
          error={fieldErrors.description}
        >
          <textarea
            id="cat-desc"
            rows={2}
            value={form.description}
            onChange={(e) =>
              setForm((p) => ({ ...p, description: e.target.value }))
            }
            disabled={submitting}
            placeholder="Keterangan singkat kategori"
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </FormField>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : isEdit ? (
              "Simpan Perubahan"
            ) : (
              "Simpan Kategori"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function InventoryCategoryDialog({
  open,
  onOpenChange,
  mode = "create",
  category = null,
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <CategoryDialogInner
          key={category?.id || mode}
          mode={mode}
          category={category}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}

function LocationDialogInner({ mode, location, resellerOptions = [], onOpenChange, onSuccess }) {
  const isEdit = mode === "edit" && Boolean(location);
  const [form, setForm] = useState(() => ({
    code: location?.code || "",
    name: location?.name || "",
    description: location?.description || "",
    type: location?.type || "KANTOR",
    resellerId: location?.resellerId || "",
    isActive: location?.isActive ?? true,
  }));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setFieldErrors({});

    try {
      const endpoint = isEdit
        ? `/api/inventory/locations/${location.id}`
        : "/api/inventory/locations";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          resellerId:
            form.type === "RESELLER" ? form.resellerId || null : null,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal menyimpan gudang stock.");
        setFieldErrors(extractFieldErrors(payload));
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menyimpan gudang.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-md">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-purple-soft text-purple">
            <MapPin className="size-5" />
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Gudang Stock" : "Tambah Gudang Stock"}
            </DialogTitle>
            <DialogDescription>
              Tentukan gudang penyimpanan stok seperti Kantor, MGR, Server, Gudang Mitra, atau Teknisi. Gudang reseller tidak memiliki saldo stok dan hanya dipakai sebagai sumber pencatatan material reseller.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormField
            htmlFor="loc-code"
            label="Kode Gudang"
            error={fieldErrors.code}
          >
            <Input
              id="loc-code"
              value={form.code}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
              disabled={submitting}
              placeholder="Contoh: KTR"
            />
          </FormField>

          <FormField
            htmlFor="loc-name"
            label="Nama Gudang"
            required
            error={fieldErrors.name}
          >
            <Input
              id="loc-name"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              disabled={submitting}
              placeholder="Contoh: Kantor"
              required
            />
          </FormField>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormField
            htmlFor="loc-type"
            label="Jenis Gudang"
            required
            error={fieldErrors.type}
          >
            <select
              id="loc-type"
              value={form.type}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  type: e.target.value,
                  resellerId:
                    e.target.value === "RESELLER" ? p.resellerId : "",
                }))
              }
              disabled={submitting}
              className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="KANTOR">Kantor</option>
              <option value="RESELLER">Reseller</option>
            </select>
          </FormField>

          {form.type === "RESELLER" ? (
            <FormField
              htmlFor="loc-reseller"
              label="Reseller"
              required
              error={fieldErrors.resellerId}
            >
              <select
                id="loc-reseller"
                value={form.resellerId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, resellerId: e.target.value }))
                }
                disabled={submitting}
                className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Pilih reseller...</option>
                {resellerOptions.map((reseller) => (
                  <option key={reseller.id} value={reseller.id}>
                    {reseller.name}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}
        </div>

        {form.type === "RESELLER" ? (
          <p className="rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
            Gudang reseller tidak memiliki saldo stok dan tidak dapat dipakai
            untuk stok awal maupun mutasi. Material dari gudang ini hanya
            dicatat sebagai pemakaian reseller pada tiket.
          </p>
        ) : null}

        <FormField
          htmlFor="loc-desc"
          label="Deskripsi"
          error={fieldErrors.description}
        >
          <textarea
            id="loc-desc"
            rows={2}
            value={form.description}
            onChange={(e) =>
              setForm((p) => ({ ...p, description: e.target.value }))
            }
            disabled={submitting}
            placeholder="Keterangan gudang penyimpanan"
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </FormField>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-xs font-medium text-foreground">
          <input
            type="checkbox"
            checked={Boolean(form.isActive)}
            onChange={(e) =>
              setForm((p) => ({ ...p, isActive: e.target.checked }))
            }
            disabled={submitting}
            className="size-4 accent-[var(--brand)]"
          />
          <span>Gudang aktif untuk mutasi dan pemakaian tiket</span>
        </label>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : isEdit ? (
              "Simpan Perubahan"
            ) : (
              "Simpan Gudang"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function StockLocationDialog({
  open,
  onOpenChange,
  mode = "create",
  location = null,
  resellerOptions = [],
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <LocationDialogInner
          key={location?.id || mode}
          mode={mode}
          location={location}
          resellerOptions={resellerOptions}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}

function ItemDialogInner({
  mode,
  item,
  categories,
  units = [],
  onOpenChange,
  onSuccess,
}) {
  const isEdit = mode === "edit" && Boolean(item);
  const [form, setForm] = useState(() => ({
    code: item?.code || "",
    name: item?.name || "",
    brand: item?.brand || "",
    serialNumber: item?.serialNumber || "",
    minimumStock: item?.minimumStock ?? "0",
    unit: item?.unit || "",
    categoryId: item?.categoryId || categories[0]?.id || "",
    description: item?.description || "",
    isActive: item?.isActive ?? true,
  }));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === form.categoryId) || null,
    [categories, form.categoryId]
  );
  const categoryChangedOnEdit =
    isEdit && item?.categoryId && form.categoryId !== item.categoryId;
  const codePreview =
    isEdit && !categoryChangedOnEdit
      ? form.code || "-"
      : selectedCategory?.code
        ? `${selectedCategory.code}-XXXX`
        : "Otomatis dari kategori";

  const categoryOptions = useMemo(
    () =>
      categories.map((c) => ({
        value: c.id,
        label: c.code ? `${c.code} - ${c.name}` : c.name,
        sublabel: c.code ? undefined : "Kode kategori belum diatur",
        searchText: `${c.code || ""} ${c.name}`,
      })),
    [categories]
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setFieldErrors({});

    try {
      const endpoint = isEdit
        ? `/api/inventory/items/${item.id}`
        : "/api/inventory/items";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal menyimpan data material.");
        setFieldErrors(extractFieldErrors(payload));
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menyimpan material.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-lg">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
            <Package className="size-5" />
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Data Material" : "Tambah Material Baru"}
            </DialogTitle>
            <DialogDescription>
              Stok awal bernilai 0 dan dicatat melalui menu Mutasi Stok agar setiap perubahan memiliki riwayat transaksi.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormField
            htmlFor="item-category"
            label="Kategori Material"
            required
            error={fieldErrors.categoryId}
            className="sm:col-span-2"
          >
            <SearchableCombobox
              id="item-category"
              value={form.categoryId}
              onChange={(val) => setForm((p) => ({ ...p, categoryId: val }))}
              options={categoryOptions}
              placeholder="Cari atau pilih kategori material..."
              searchPlaceholder="Ketik kode atau nama kategori..."
              emptyText="Kategori material belum tersedia."
              disabled={submitting}
            />
          </FormField>

          <FormField
            htmlFor="item-code"
            label="Kode Material"
            error={fieldErrors.code}
            hint="Dibuat otomatis berdasarkan kode kategori material."
          >
            <Input
              id="item-code"
              value={codePreview}
              readOnly
              disabled
              placeholder="Pilih kategori terlebih dahulu"
            />
          </FormField>

          <FormField
            htmlFor="item-unit"
            label="Satuan"
            required
            error={fieldErrors.unit}
            hint={
              units.length === 0
                ? "Belum ada satuan. Tambahkan di menu Satuan Material."
                : "Pilih dari master Satuan Material."
            }
          >
            <select
              id="item-unit"
              value={form.unit}
              onChange={(e) =>
                setForm((p) => ({ ...p, unit: e.target.value }))
              }
              disabled={submitting || units.length === 0}
              required
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
            >
              <option value="">
                {units.length === 0
                  ? "Belum ada satuan"
                  : "Pilih satuan"}
              </option>
              {form.unit &&
              !units.some((unit) => unit.name === form.unit) ? (
                <option value={form.unit}>{form.unit} (data lama)</option>
              ) : null}
              {units.map((unit) => (
                <option key={unit.id} value={unit.name}>
                  {unit.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            htmlFor="item-name"
            label="Nama Material"
            required
            error={fieldErrors.name}
            className="sm:col-span-2"
          >
            <Input
              id="item-name"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              disabled={submitting}
              placeholder="Contoh: Kabel Dropcore 1 Core"
              required
            />
          </FormField>

          <FormField
            htmlFor="item-brand"
            label="Merek / Tipe"
            error={fieldErrors.brand}
          >
            <Input
              id="item-brand"
              value={form.brand}
              onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
              disabled={submitting}
              placeholder="Contoh: FiberHome / Dropcore"
            />
          </FormField>

          <FormField
            htmlFor="item-serial"
            label="Serial Number"
            error={fieldErrors.serialNumber}
            hint="Opsional. Isi bila material memiliki nomor seri."
          >
            <Input
              id="item-serial"
              value={form.serialNumber}
              onChange={(e) =>
                setForm((p) => ({ ...p, serialNumber: e.target.value }))
              }
              disabled={submitting}
              placeholder="Contoh: SN123456789"
            />
          </FormField>

          <FormField
            htmlFor="item-min-stock"
            label="Minimum (Safety) Stok"
            required
            error={fieldErrors.minimumStock}
            hint="Batas minimum stok material."
          >
            <Input
              id="item-min-stock"
              type="number"
              min="0"
              step="0.001"
              value={form.minimumStock}
              onChange={(e) =>
                setForm((p) => ({ ...p, minimumStock: e.target.value }))
              }
              disabled={submitting}
              required
            />
          </FormField>
        </div>

        <FormField
          htmlFor="item-desc"
          label="Deskripsi"
          error={fieldErrors.description}
        >
          <textarea
            id="item-desc"
            rows={2}
            value={form.description}
            onChange={(e) =>
              setForm((p) => ({ ...p, description: e.target.value }))
            }
            disabled={submitting}
            placeholder="Spesifikasi atau keterangan material"
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </FormField>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-xs font-medium text-foreground">
          <input
            type="checkbox"
            checked={Boolean(form.isActive)}
            onChange={(e) =>
              setForm((p) => ({ ...p, isActive: e.target.checked }))
            }
            disabled={submitting}
            className="size-4 accent-[var(--brand)]"
          />
          <span>Material aktif dan tampil pada pencarian material tiket</span>
        </label>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : isEdit ? (
              "Simpan Perubahan"
            ) : (
              "Simpan Material"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function InventoryItemDialog({
  open,
  onOpenChange,
  mode = "create",
  item = null,
  categories = [],
  units = [],
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ItemDialogInner
          key={item?.id || mode}
          mode={mode}
          item={item}
          categories={categories}
          units={units}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}

function SafetyStockDialogInner({
  item,
  locations,
  onOpenChange,
  onSuccess,
}) {
  const [locationId, setLocationId] = useState(() => locations[0]?.id || "");
  const initialBalance = item?.balances?.find(
    (b) => b.locationId === (locations[0]?.id || "")
  );
  const [safetyStock, setSafetyStock] = useState(
    () => initialBalance?.safetyStock || "0"
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  function handleLocationChange(nextLocId) {
    setLocationId(nextLocId);
    const matched = item?.balances?.find((b) => b.locationId === nextLocId);
    setSafetyStock(matched?.safetyStock || "0");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/inventory/safety-stock", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: item.id,
          locationId,
          safetyStock,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal menyimpan safety stock.");
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menyimpan batas stok.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-md">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
            <ShieldAlert className="size-5" />
          </div>
          <div>
            <DialogTitle>Atur Safety Stock</DialogTitle>
            <DialogDescription>
              {item.code ? `${item.code} · ` : ""}
              {item.name} ({item.unit})
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <FormField htmlFor="safety-location" label="Gudang Stock" required>
          <SearchableCombobox
            id="safety-location"
            value={locationId}
            onChange={handleLocationChange}
            options={locations.map((loc) => ({
              value: loc.id,
              label: loc.name,
              sublabel: loc.code || undefined,
              searchText: `${loc.name} ${loc.code || ""}`,
            }))}
            placeholder="Pilih gudang stock..."
            clearable={false}
            disabled={submitting}
          />
        </FormField>

        <FormField
          htmlFor="safety-qty"
          label={`Batas Minimum (${item.unit})`}
          required
        >
          <Input
            id="safety-qty"
            type="number"
            min="0"
            step="0.001"
            value={safetyStock}
            onChange={(e) => setSafetyStock(e.target.value)}
            disabled={submitting}
            required
          />
        </FormField>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting || !locationId}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              "Simpan Batas Stok"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function SafetyStockDialog({
  open,
  onOpenChange,
  item = null,
  locations = [],
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && item ? (
        <SafetyStockDialogInner
          key={item.id}
          item={item}
          locations={locations}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}

function MutationDialogInner({
  items,
  locations,
  balances,
  doneTickets,
  initialItemId,
  initialType,
  initialTicketId,
  onOpenChange,
  onSuccess,
}) {
  const [form, setForm] = useState(() => ({
    type: initialType || "STOK_MASUK",
    itemId: initialItemId || "",
    fromLocationId: "",
    toLocationId: "",
    quantity: "",
    ticketId: initialTicketId || "",
    referenceNumber: "",
    notes: "",
  }));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const needsFromLocation =
    form.type === "STOK_KELUAR" ||
    form.type === "TRANSFER" ||
    form.type === "PENYESUAIAN_KELUAR";
  const needsToLocation =
    form.type === "OPENING_STOCK" ||
    form.type === "STOK_MASUK" ||
    form.type === "TRANSFER" ||
    form.type === "PENYESUAIAN_MASUK";
  const allowsTicketRef =
    form.type === "PENYESUAIAN_MASUK" || form.type === "PENYESUAIAN_KELUAR";

  const selectedItem = items.find((i) => i.id === form.itemId) || null;

  const balanceMap = useMemo(() => {
    const map = new Map();
    for (const b of balances) {
      map.set(`${b.itemId}:${b.locationId}`, b.quantity);
    }
    return map;
  }, [balances]);

  const itemOptions = useMemo(
    () =>
      items.map((item) => ({
        value: item.id,
        label: item.code ? `${item.code} — ${item.name}` : item.name,
        sublabel: `${item.categoryName || "Material"} · Satuan: ${item.unit}`,
        searchText: `${item.code || ""} ${item.name} ${item.categoryName || ""}`,
      })),
    [items]
  );

  const locationOptions = useMemo(
    () =>
      locations.map((loc) => {
        const stock =
          form.itemId && balanceMap.has(`${form.itemId}:${loc.id}`)
            ? balanceMap.get(`${form.itemId}:${loc.id}`)
            : "0";
        return {
          value: loc.id,
          label: loc.name,
          sublabel: form.itemId
            ? `Stok tersedia: ${stock} ${selectedItem?.unit || ""}`
            : loc.code || undefined,
          searchText: `${loc.name} ${loc.code || ""}`,
        };
      }),
    [locations, form.itemId, balanceMap, selectedItem]
  );

  const ticketOptions = useMemo(
    () =>
      doneTickets.map((t) => ({
        value: t.id,
        label: t.ticketNumber,
        sublabel: t.customerName,
        searchText: `${t.ticketNumber} ${t.customerName}`,
      })),
    [doneTickets]
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setFieldErrors({});

    try {
      const response = await fetch("/api/inventory/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: form.itemId,
          type: form.type,
          quantity: form.quantity,
          fromLocationId: needsFromLocation ? form.fromLocationId || null : null,
          toLocationId: needsToLocation ? form.toLocationId || null : null,
          ticketId: allowsTicketRef ? form.ticketId || null : null,
          referenceNumber: form.referenceNumber,
          notes: form.notes,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal mencatat mutasi stok.");
        setFieldErrors(extractFieldErrors(payload));
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menyimpan mutasi stok.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-lg">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
            <ArrowLeftRight className="size-5" />
          </div>
          <div>
            <DialogTitle>Catat Mutasi Stok</DialogTitle>
            <DialogDescription>
              Semua penambahan, pengurangan, transfer antar gudang, dan penyesuaian/pembalikan tiket DONE tercatat sebagai transaksi.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormField
            htmlFor="mut-type"
            label="Jenis Mutasi"
            required
            error={fieldErrors.type}
            className="sm:col-span-2"
          >
            <select
              id="mut-type"
              value={form.type}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  type: e.target.value,
                }))
              }
              disabled={submitting}
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10"
            >
              {MANUAL_TRANSACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TRANSACTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            htmlFor="mut-item"
            label="Material"
            required
            error={fieldErrors.itemId}
            className="sm:col-span-2"
          >
            <SearchableCombobox
              id="mut-item"
              value={form.itemId}
              onChange={(val) => setForm((p) => ({ ...p, itemId: val }))}
              options={itemOptions}
              placeholder="Cari nama atau kode material..."
              searchPlaceholder="Ketik nama atau kode material..."
              emptyText="Material tidak ditemukan."
              disabled={submitting}
            />
          </FormField>

          {needsFromLocation ? (
            <FormField
              htmlFor="mut-from"
              label="Gudang Sumber"
              required
              error={fieldErrors.fromLocationId}
              className={!needsToLocation ? "sm:col-span-2" : undefined}
            >
              <SearchableCombobox
                id="mut-from"
                value={form.fromLocationId}
                onChange={(val) =>
                  setForm((p) => ({ ...p, fromLocationId: val }))
                }
                options={locationOptions}
                placeholder="Pilih gudang sumber..."
                searchPlaceholder="Cari gudang..."
                disabled={submitting}
              />
            </FormField>
          ) : null}

          {needsToLocation ? (
            <FormField
              htmlFor="mut-to"
              label="Gudang Tujuan"
              required
              error={fieldErrors.toLocationId}
              className={!needsFromLocation ? "sm:col-span-2" : undefined}
            >
              <SearchableCombobox
                id="mut-to"
                value={form.toLocationId}
                onChange={(val) =>
                  setForm((p) => ({ ...p, toLocationId: val }))
                }
                options={locationOptions}
                placeholder="Pilih gudang tujuan..."
                searchPlaceholder="Cari gudang..."
                disabled={submitting}
              />
            </FormField>
          ) : null}

          <FormField
            htmlFor="mut-qty"
            label={
              selectedItem ? `Jumlah (${selectedItem.unit})` : "Jumlah"
            }
            required
            error={fieldErrors.quantity}
          >
            <Input
              id="mut-qty"
              type="number"
              min="0.001"
              step="0.001"
              value={form.quantity}
              onChange={(e) =>
                setForm((p) => ({ ...p, quantity: e.target.value }))
              }
              disabled={submitting}
              placeholder="0"
              required
            />
          </FormField>

          <FormField
            htmlFor="mut-ref"
            label="Nomor Referensi"
            error={fieldErrors.referenceNumber}
          >
            <Input
              id="mut-ref"
              value={form.referenceNumber}
              onChange={(e) =>
                setForm((p) => ({ ...p, referenceNumber: e.target.value }))
              }
              disabled={submitting}
              placeholder="Contoh: PO-2026-001"
            />
          </FormField>

          {allowsTicketRef ? (
            <FormField
              htmlFor="mut-ticket"
              label="Referensi Tiket DONE (Opsional / Koreksi)"
              hint="Isi jika penyesuaian ini merupakan pembalikan atau koreksi material tiket DONE."
              error={fieldErrors.ticketId}
              className="sm:col-span-2"
            >
              <SearchableCombobox
                id="mut-ticket"
                value={form.ticketId}
                onChange={(val) => setForm((p) => ({ ...p, ticketId: val }))}
                options={ticketOptions}
                placeholder="Pilih tiket DONE (opsional)..."
                searchPlaceholder="Cari nomor tiket atau pelanggan..."
                emptyText="Belum ada tiket DONE."
                disabled={submitting}
              />
            </FormField>
          ) : null}

          <FormField
            htmlFor="mut-notes"
            label="Catatan"
            error={fieldErrors.notes}
            className="sm:col-span-2"
          >
            <textarea
              id="mut-notes"
              rows={2}
              value={form.notes}
              onChange={(e) =>
                setForm((p) => ({ ...p, notes: e.target.value }))
              }
              disabled={submitting}
              placeholder="Alasan mutasi atau keterangan penyesuaian stok"
              className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </FormField>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Memproses...
              </>
            ) : (
              "Simpan Mutasi"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function MaterialUnitDialogInner({
  mode,
  unit,
  onOpenChange,
  onSuccess,
}) {
  const isEdit = mode === "edit" && Boolean(unit);
  const [form, setForm] = useState({
    name: unit?.name || "",
    description: unit?.description || "",
    isActive: unit?.isActive ?? true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  function setValue(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setFieldErrors({});

    try {
      const endpoint = isEdit
        ? `/api/inventory/units/${unit.id}`
        : "/api/inventory/units";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setErrorMessage(
          payload.message ||
            (isEdit
              ? "Gagal memperbarui satuan material."
              : "Gagal menambahkan satuan material.")
        );
        setFieldErrors(extractFieldErrors(payload));
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menyimpan satuan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-md">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
            {isEdit ? (
              <Ruler className="size-5" />
            ) : (
              <Ruler className="size-5" />
            )}
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Satuan Material" : "Tambah Satuan Material"}
            </DialogTitle>
            <DialogDescription>
              Satuan material digunakan pada dropdown Satuan di form material.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <FormField
          htmlFor="material-unit-name"
          label="Nama Satuan"
          required
          error={fieldErrors.name}
          hint="Contoh: PCS, METER, ROLL, UNIT."
        >
          <Input
            id="material-unit-name"
            value={form.name}
            onChange={(e) => setValue("name", e.target.value)}
            disabled={submitting}
            placeholder="Contoh: PCS"
            required
          />
        </FormField>

        <FormField
          htmlFor="material-unit-desc"
          label="Keterangan"
          error={fieldErrors.description}
        >
          <textarea
            id="material-unit-desc"
            rows={2}
            value={form.description}
            onChange={(e) => setValue("description", e.target.value)}
            disabled={submitting}
            placeholder="Opsional"
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
          />
        </FormField>

        {isEdit ? (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setValue("isActive", e.target.checked)}
              disabled={submitting}
              className="size-4 accent-[var(--brand)]"
            />
            <span>Satuan aktif (muncul di dropdown material)</span>
          </label>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : isEdit ? (
              "Simpan Perubahan"
            ) : (
              "Simpan Satuan"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function MaterialUnitDialog({
  open,
  onOpenChange,
  mode = "create",
  unit = null,
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <MaterialUnitDialogInner
          key={unit?.id || mode}
          mode={mode}
          unit={unit}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}

export function InventoryMutationDialog({
  open,
  onOpenChange,
  items = [],
  locations = [],
  balances = [],
  doneTickets = [],
  initialItemId = "",
  initialType = "STOK_MASUK",
  initialTicketId = "",
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <MutationDialogInner
          key={`${initialItemId || "new"}-${initialType || "STOK_MASUK"}-${initialTicketId || ""}`}
          items={items}
          locations={locations}
          balances={balances}
          doneTickets={doneTickets}
          initialItemId={initialItemId}
          initialType={initialType}
          initialTicketId={initialTicketId}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
