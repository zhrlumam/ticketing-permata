"use client";

import { useState } from "react";
import { AlertCircle, Loader2, Pencil, Store } from "lucide-react";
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

function getInitialAreaIds(reseller) {
  if (!reseller) return [];
  if (Array.isArray(reseller.areaIds)) return reseller.areaIds;
  return (reseller.areas || []).map((area) => area.id).filter(Boolean);
}

function ResellerFormDialogInner({
  mode,
  reseller,
  areas = [],
  onOpenChange,
  onSuccess,
}) {
  const isEdit = mode === "edit" && Boolean(reseller);
  const [form, setForm] = useState({
    name: reseller?.name || "",
    areaIds: getInitialAreaIds(reseller),
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  function setValue(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function toggleArea(areaId) {
    setForm((prev) => ({
      ...prev,
      areaIds: prev.areaIds.includes(areaId)
        ? prev.areaIds.filter((id) => id !== areaId)
        : [...prev.areaIds, areaId],
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setFieldErrors({});

    try {
      const endpoint = isEdit
        ? `/api/resellers/${reseller.id}`
        : "/api/resellers";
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
              ? "Gagal memperbarui reseller."
              : "Gagal menambahkan reseller.")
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
              <Store className="size-5" />
            )}
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Reseller" : "Tambah Reseller"}
            </DialogTitle>
            <DialogDescription>
              Satu reseller dapat melayani beberapa area sekaligus. Data
              reseller hanya berisi nama dan area.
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
          htmlFor="reseller-name"
          label="Nama Reseller"
          required
          error={fieldErrors.name}
        >
          <Input
            id="reseller-name"
            value={form.name}
            onChange={(e) => setValue("name", e.target.value)}
            disabled={submitting}
            placeholder="Contoh: Mitra Fiber Banjarmasin"
            required
          />
        </FormField>

        <FormField
          label="Area yang Dilayani"
          required
          error={fieldErrors.areaIds}
          hint={
            areas.length === 0
              ? "Belum ada area. Tambahkan area terlebih dahulu di menu Area."
              : "Centang satu atau beberapa area yang dilayani reseller."
          }
        >
          {areas.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/30 px-3.5 py-3 text-xs text-muted-foreground">
              Belum ada area tersedia.
            </div>
          ) : (
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-input bg-card p-2">
              {areas.map((area) => {
                const checked = form.areaIds.includes(area.id);

                return (
                  <label
                    key={area.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-xs transition hover:bg-muted/60"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleArea(area.id)}
                      disabled={submitting}
                      className="mt-0.5 size-4 shrink-0 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="font-stat block text-[11px] font-semibold text-primary">
                        {area.code}
                      </span>
                      <span className="block text-foreground">
                        {area.name}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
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
          <Button
            type="submit"
            disabled={submitting || areas.length === 0}
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : isEdit ? (
              "Simpan Perubahan"
            ) : (
              "Simpan Reseller"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function ResellerFormDialog({
  open,
  onOpenChange,
  mode = "create",
  reseller = null,
  areas = [],
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ResellerFormDialogInner
          key={reseller?.id || mode}
          mode={mode}
          reseller={reseller}
          areas={areas}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
