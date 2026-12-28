"use client";

import { useState } from "react";
import { AlertCircle, Loader2, Network, Pencil } from "lucide-react";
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

function MaintenanceObjectFormDialogInner({
  mode,
  maintenanceObject,
  onOpenChange,
  onSuccess,
}) {
  const isEdit = mode === "edit" && Boolean(maintenanceObject);
  const [form, setForm] = useState({
    name: maintenanceObject?.name || "",
    code: maintenanceObject?.code || "",
    isActive: maintenanceObject?.isActive ?? true,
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
        ? `/api/maintenance-objects/${maintenanceObject.id}`
        : "/api/maintenance-objects";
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
              ? "Gagal memperbarui objek pemeliharaan."
              : "Gagal menambahkan objek pemeliharaan.")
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
              <Network className="size-5" />
            )}
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Objek Pemeliharaan" : "Tambah Objek Pemeliharaan"}
            </DialogTitle>
            <DialogDescription>
              Objek pemeliharaan digunakan sebagai pilihan dropdown OBJEK pada
              form tiket Pemeliharaan.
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
          htmlFor="maintenance-object-name"
          label="Nama Objek"
          required
          error={fieldErrors.name}
          hint="Contoh: ODP, ODC, POP, Jalur Fiber Optic."
        >
          <Input
            id="maintenance-object-name"
            value={form.name}
            onChange={(e) => setValue("name", e.target.value)}
            disabled={submitting}
            placeholder="Nama objek pemeliharaan"
            required
          />
        </FormField>

        <FormField
          htmlFor="maintenance-object-code"
          label="Kode Objek"
          error={fieldErrors.code}
          hint="Opsional. Jika dikosongkan akan dibuat otomatis dari nama."
        >
          <Input
            id="maintenance-object-code"
            value={form.code}
            onChange={(e) => setValue("code", e.target.value.toUpperCase())}
            disabled={submitting}
            placeholder="Contoh: JALUR_FIBER_OPTIC"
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
            <span>Objek Aktif (muncul di dropdown Pemeliharaan)</span>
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
              "Simpan Objek"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function MaintenanceObjectFormDialog({
  open,
  onOpenChange,
  mode = "create",
  maintenanceObject = null,
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <MaintenanceObjectFormDialogInner
          key={maintenanceObject?.id || mode}
          mode={mode}
          maintenanceObject={maintenanceObject}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
