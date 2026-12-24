"use client";

import { useState } from "react";
import { AlertCircle, Loader2, Pencil, Wifi } from "lucide-react";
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

function PackageFormDialogInner({ mode, pkg, onOpenChange, onSuccess }) {
  const isEdit = mode === "edit" && Boolean(pkg);
  const [form, setForm] = useState({
    name: pkg?.name || "",
    speedMbps: pkg?.speedMbps ?? "",
    salesFee: pkg?.salesFee ?? "",
    description: pkg?.description || "",
    isActive: pkg?.isActive ?? true,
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
            (isEdit ? "Gagal memperbarui paket." : "Gagal menambahkan paket.")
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
            {isEdit ? <Pencil className="size-5" /> : <Wifi className="size-5" />}
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Paket Internet" : "Tambah Paket Internet"}
            </DialogTitle>
            <DialogDescription>
              Paket yang aktif dapat langsung dipilih saat menambah atau mengedit Data Pelanggan.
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
          htmlFor="pkg-sales-fee"
          label="Fee Sales (Rp)"
          hint="Nilai fee per tiket instalasi DONE untuk paket ini. Isi 0 bila tidak ada fee."
          error={fieldErrors.salesFee}
        >
          <Input
            id="pkg-sales-fee"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            value={form.salesFee}
            onChange={(e) => setValue("salesFee", e.target.value)}
            disabled={submitting}
            placeholder="Contoh: 75000"
          />
        </FormField>

        <FormField
          htmlFor="pkg-desc"
          label="Keterangan"
          error={fieldErrors.description}
        >
          <textarea
            id="pkg-desc"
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
              className="size-4 accent-primary"
            />
            <span>Paket Aktif (tersedia di dropdown pelanggan)</span>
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
              "Simpan Paket"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function PackageFormDialog({
  open,
  onOpenChange,
  mode = "create",
  pkg = null,
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <PackageFormDialogInner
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
