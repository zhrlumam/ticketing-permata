"use client";

import { useState } from "react";
import { AlertCircle, ListChecks, Loader2, Pencil } from "lucide-react";
import { FormField } from "@/components/shared/data-controls";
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
  SERVICE_CATEGORY_OPTIONS,
  supportsServiceCategory,
} from "@/lib/service-item-constants";
import { TICKET_TYPE_OPTIONS } from "@/lib/ticket-constants";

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

function ServiceItemFormDialogInner({
  mode,
  serviceItem,
  defaultType,
  onOpenChange,
  onSuccess,
}) {
  const isEdit = mode === "edit" && Boolean(serviceItem);
  const [form, setForm] = useState({
    type: serviceItem?.type || defaultType || "MAINTENANCE",
    name: serviceItem?.name || "",
    category: serviceItem?.category || "",
    isActive: serviceItem?.isActive ?? true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  function setValue(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleTypeChange(nextType) {
    setForm((prev) => ({
      ...prev,
      type: nextType,
      category: supportsServiceCategory(nextType) ? prev.category : "",
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setFieldErrors({});

    try {
      const endpoint = isEdit
        ? `/api/service-items/${serviceItem.id}`
        : "/api/service-items";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          category: supportsServiceCategory(form.type)
            ? form.category || null
            : null,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setErrorMessage(
          payload.message ||
            (isEdit
              ? "Gagal memperbarui layanan."
              : "Gagal menambahkan layanan.")
        );
        setFieldErrors(extractFieldErrors(payload));
        return;
      }

      onOpenChange(false);
      onSuccess(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat menghubungi server.");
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
              <Pencil className="size-5" />
            ) : (
              <ListChecks className="size-5" />
            )}
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Layanan" : "Tambah Layanan"}
            </DialogTitle>
            <DialogDescription>
              Layanan dikelompokkan berdasarkan jenis tiket agar pilihan
              kendala pada formulir tiket lebih spesifik.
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
          htmlFor="service-item-type"
          label="Jenis Layanan"
          required
          error={fieldErrors.type}
          hint="Menentukan formulir tiket mana yang memakai layanan ini."
        >
          <select
            id="service-item-type"
            value={form.type}
            onChange={(e) => handleTypeChange(e.target.value)}
            disabled={submitting}
            className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
          >
            {TICKET_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          htmlFor="service-item-name"
          label="Nama Layanan / Kendala"
          required
          error={fieldErrors.name}
          hint="Contoh: LOS, No Internet, Upgrade, Instalasi Baru."
        >
          <Input
            id="service-item-name"
            value={form.name}
            onChange={(e) => setValue("name", e.target.value)}
            disabled={submitting}
            placeholder="Nama layanan"
            required
          />
        </FormField>

        {supportsServiceCategory(form.type) ? (
          <FormField
            htmlFor="service-item-category"
            label="Kategori Gangguan"
            error={fieldErrors.category}
            hint="Khusus layanan Maintenance dan Pemeliharaan. Menentukan tingkat gangguan."
          >
            <select
              id="service-item-category"
              value={form.category}
              onChange={(e) => setValue("category", e.target.value)}
              disabled={submitting}
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
            >
              <option value="">Pilih kategori gangguan</option>
              {SERVICE_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FormField>
        ) : null}

        {isEdit ? (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setValue("isActive", e.target.checked)}
              disabled={submitting}
              className="size-4 accent-primary"
            />
            <span>Layanan Aktif (muncul di dropdown formulir tiket)</span>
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
              "Simpan Layanan"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function ServiceItemFormDialog({
  open,
  onOpenChange,
  mode = "create",
  serviceItem = null,
  defaultType,
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ServiceItemFormDialogInner
          key={serviceItem?.id || `${mode}-${defaultType || "default"}`}
          mode={mode}
          serviceItem={serviceItem}
          defaultType={defaultType}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
