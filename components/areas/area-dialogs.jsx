"use client";

import { useState } from "react";
import { AlertCircle, Loader2, MapPin, Pencil } from "lucide-react";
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

function AreaFormDialogInner({ mode, area, onOpenChange, onSuccess }) {
  const isEdit = mode === "edit" && Boolean(area);
  const [form, setForm] = useState({
    code: area?.code || "",
    name: area?.name || "",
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
      const endpoint = isEdit ? `/api/areas/${area.id}` : "/api/areas";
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
            (isEdit ? "Gagal memperbarui area." : "Gagal menambahkan area.")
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
            {isEdit ? <Pencil className="size-5" /> : <MapPin className="size-5" />}
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Area" : "Tambah Area"}
            </DialogTitle>
            <DialogDescription>
              Kode area digunakan sebagai pilihan dropdown area pada Data Pelanggan.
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
          htmlFor="area-code"
          label="Kode Area"
          required
          error={fieldErrors.code}
          hint="Contoh: BJM, MGR, atau kode wilayah internal lainnya."
        >
          <Input
            id="area-code"
            value={form.code}
            onChange={(e) => setValue("code", e.target.value)}
            disabled={submitting}
            placeholder="Contoh: BJM"
            required
          />
        </FormField>

        <FormField
          htmlFor="area-name"
          label="Nama Area"
          required
          error={fieldErrors.name}
        >
          <Input
            id="area-name"
            value={form.name}
            onChange={(e) => setValue("name", e.target.value)}
            disabled={submitting}
            placeholder="Contoh: Banjarmasin"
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
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : isEdit ? (
              "Simpan Perubahan"
            ) : (
              "Simpan Area"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function AreaFormDialog({
  open,
  onOpenChange,
  mode = "create",
  area = null,
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <AreaFormDialogInner
          key={area?.id || mode}
          mode={mode}
          area={area}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
