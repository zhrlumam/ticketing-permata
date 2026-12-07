"use client";

import { useMemo, useState } from "react";
import { AlertCircle, Layers, Loader2, Wifi } from "lucide-react";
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
import { SERVICE_STATUS_OPTIONS } from "@/lib/validations/service";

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

function toDateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function ServicePackageDialogInner({ mode, pkg, onOpenChange, onSuccess }) {
  const isEdit = mode === "edit" && Boolean(pkg);
  const [form, setForm] = useState(() => ({
    name: pkg?.name || "",
    speedMbps: pkg?.speedMbps ?? "",
    description: pkg?.description || "",
    isActive: pkg?.isActive ?? true,
  }));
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
        ? `/api/service-packages/${pkg.id}`
        : "/api/service-packages";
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
              ? "Gagal memperbarui paket internet."
              : "Gagal menambahkan paket internet.")
        );
        setFieldErrors(extractFieldErrors(payload));
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menyimpan paket.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-md">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-purple-soft text-purple">
            <Layers className="size-5" />
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Paket Internet" : "Tambah Paket Internet"}
            </DialogTitle>
            <DialogDescription>
              Master paket internet yang digunakan pada layanan pelanggan dan tiket.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <FormField
          htmlFor="pkg-name"
          label="Nama Paket"
          required
          error={fieldErrors.name}
        >
          <Input
            id="pkg-name"
            value={form.name}
            onChange={(e) => setValue("name", e.target.value)}
            disabled={submitting}
            placeholder="Contoh: Home 20 Mbps"
            required
          />
        </FormField>

        <FormField
          htmlFor="pkg-speed"
          label="Kecepatan (Mbps)"
          error={fieldErrors.speedMbps}
        >
          <Input
            id="pkg-speed"
            type="number"
            min="1"
            step="1"
            value={form.speedMbps}
            onChange={(e) => setValue("speedMbps", e.target.value)}
            disabled={submitting}
            placeholder="Contoh: 20"
          />
        </FormField>

        <FormField
          htmlFor="pkg-desc"
          label="Deskripsi"
          error={fieldErrors.description}
        >
          <textarea
            id="pkg-desc"
            rows={2}
            value={form.description}
            onChange={(e) => setValue("description", e.target.value)}
            disabled={submitting}
            placeholder="Keterangan singkat paket internet"
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </FormField>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-xs font-medium text-foreground">
          <input
            type="checkbox"
            checked={Boolean(form.isActive)}
            onChange={(e) => setValue("isActive", e.target.checked)}
            disabled={submitting}
            className="size-4 accent-[var(--brand)]"
          />
          <span>Paket aktif dan tersedia untuk layanan baru</span>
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
              "Simpan Paket"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function ServicePackageDialog({
  open,
  onOpenChange,
  mode = "create",
  pkg = null,
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ServicePackageDialogInner
          key={pkg?.id || mode}
          mode={mode}
          pkg={pkg}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}

function CustomerServiceDialogInner({
  mode,
  service,
  customerOptions,
  packageOptions,
  onOpenChange,
  onSuccess,
}) {
  const isEdit = mode === "edit" && Boolean(service);
  const [form, setForm] = useState(() => ({
    customerId: service?.customerId || "",
    packageId: service?.packageId || "",
    serviceCode: service?.serviceCode || "",
    status: service?.status || "AKTIF",
    startedAt: toDateInputValue(service?.startedAt),
    endedAt: toDateInputValue(service?.endedAt),
    notes: service?.notes || "",
  }));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const customerComboboxOptions = useMemo(
    () =>
      customerOptions.map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: c.phone || "Tanpa nomor WhatsApp",
        searchText: `${c.name} ${c.phone || ""}`,
      })),
    [customerOptions]
  );

  const packageComboboxOptions = useMemo(() => {
    const list = [...packageOptions];
    if (
      service?.servicePackage &&
      !list.some((p) => p.id === service.servicePackage.id)
    ) {
      list.push(service.servicePackage);
    }
    return list.map((p) => ({
      value: p.id,
      label: p.name,
      sublabel: p.speedMbps ? `${p.speedMbps} Mbps` : "Kecepatan tidak ditentukan",
      meta: p.isActive === false ? "Nonaktif" : undefined,
      searchText: `${p.name} ${p.speedMbps || ""}`,
    }));
  }, [packageOptions, service]);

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
        ? `/api/customer-services/${service.id}`
        : "/api/customer-services";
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
              ? "Gagal memperbarui layanan pelanggan."
              : "Gagal menambahkan layanan pelanggan.")
        );
        setFieldErrors(extractFieldErrors(payload));
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menyimpan layanan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-lg">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
            <Wifi className="size-5" />
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Layanan Pelanggan" : "Tambah Layanan Pelanggan"}
            </DialogTitle>
            <DialogDescription>
              Hubungkan pelanggan dengan paket internet agar dapat dipilih otomatis pada tiket.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <FormField
          htmlFor="svc-customer"
          label="Pelanggan"
          required
          error={fieldErrors.customerId}
        >
          <SearchableCombobox
            id="svc-customer"
            value={form.customerId}
            onChange={(val) => setValue("customerId", val)}
            options={customerComboboxOptions}
            placeholder="Cari nama atau nomor WhatsApp pelanggan..."
            searchPlaceholder="Ketik nama atau WhatsApp..."
            emptyText="Pelanggan tidak ditemukan."
            disabled={submitting}
          />
        </FormField>

        <FormField
          htmlFor="svc-package"
          label="Paket Internet"
          required
          error={fieldErrors.packageId}
        >
          <SearchableCombobox
            id="svc-package"
            value={form.packageId}
            onChange={(val) => setValue("packageId", val)}
            options={packageComboboxOptions}
            placeholder="Pilih paket internet..."
            searchPlaceholder="Cari nama paket..."
            emptyText="Paket internet aktif belum tersedia."
            disabled={submitting}
          />
        </FormField>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormField
            htmlFor="svc-code"
            label="Kode Layanan"
            error={fieldErrors.serviceCode}
          >
            <Input
              id="svc-code"
              value={form.serviceCode}
              onChange={(e) => setValue("serviceCode", e.target.value)}
              disabled={submitting}
              placeholder="Contoh: SRV-001"
            />
          </FormField>

          <FormField
            htmlFor="svc-status"
            label="Status Layanan"
            required
            error={fieldErrors.status}
          >
            <select
              id="svc-status"
              value={form.status}
              onChange={(e) => setValue("status", e.target.value)}
              disabled={submitting}
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10"
            >
              {SERVICE_STATUS_OPTIONS.map((statusOption) => (
                <option key={statusOption} value={statusOption}>
                  {statusOption}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            htmlFor="svc-started"
            label="Tanggal Mulai"
            error={fieldErrors.startedAt}
          >
            <Input
              id="svc-started"
              type="date"
              value={form.startedAt}
              onChange={(e) => setValue("startedAt", e.target.value)}
              disabled={submitting}
            />
          </FormField>

          <FormField
            htmlFor="svc-ended"
            label="Tanggal Berakhir"
            error={fieldErrors.endedAt}
          >
            <Input
              id="svc-ended"
              type="date"
              value={form.endedAt}
              onChange={(e) => setValue("endedAt", e.target.value)}
              disabled={submitting}
            />
          </FormField>
        </div>

        <FormField
          htmlFor="svc-notes"
          label="Catatan Layanan"
          error={fieldErrors.notes}
        >
          <textarea
            id="svc-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setValue("notes", e.target.value)}
            disabled={submitting}
            placeholder="Catatan teknis atau perangkat layanan"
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
              "Simpan Layanan"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function CustomerServiceDialog({
  open,
  onOpenChange,
  mode = "create",
  service = null,
  customerOptions = [],
  packageOptions = [],
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <CustomerServiceDialogInner
          key={service?.id || mode}
          mode={mode}
          service={service}
          customerOptions={customerOptions}
          packageOptions={packageOptions}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
