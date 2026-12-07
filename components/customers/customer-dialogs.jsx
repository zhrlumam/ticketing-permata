"use client";

import { useState } from "react";
import { AlertCircle, Loader2, UserPlus, UserRoundPen } from "lucide-react";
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

function buildInitialCustomerForm(customer) {
  return {
    customerCode: customer?.customerCode || "",
    name: customer?.name || "",
    packageName: customer?.packageName || customer?.servicePackage?.name || "",
    phone: customer?.phone || "",
    nik: customer?.nik || "",
    address: customer?.address || "",
    mapUrl: customer?.mapUrl || "",
    longitude: customer?.longitude || "",
    latitude: customer?.latitude || "",
  };
}

function CustomerFormDialogInner({
  mode,
  customer,
  onOpenChange,
  onSuccess,
}) {
  const isEdit = mode === "edit" && Boolean(customer);
  const [form, setForm] = useState(() => buildInitialCustomerForm(customer));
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
        ? `/api/customers/${customer.id}`
        : "/api/customers";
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
              ? "Gagal memperbarui pelanggan."
              : "Gagal menambahkan pelanggan.")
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
    <DialogContent maxWidth="max-w-lg">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
            {isEdit ? (
              <UserRoundPen className="size-5" />
            ) : (
              <UserPlus className="size-5" />
            )}
          </div>
          <div>
            <DialogTitle>
              {isEdit ? "Edit Data Pelanggan" : "Tambah Pelanggan Baru"}
            </DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Perbarui identitas, nomor WhatsApp, dan alamat lokasi pelanggan."
                : "Simpan identitas pelanggan dan nomor WhatsApp untuk dihubungkan ke layanan serta tiket."}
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

        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormField
            htmlFor="customer-name"
            label="Nama Pelanggan"
            required
            error={fieldErrors.name}
          >
            <Input
              id="customer-name"
              value={form.name}
              onChange={(e) => setValue("name", e.target.value)}
              disabled={submitting}
              placeholder="Nama lengkap pelanggan"
              required
            />
          </FormField>

          <FormField
            htmlFor="customer-code"
            label="Kode Pelanggan"
            error={fieldErrors.customerCode}
          >
            <Input
              id="customer-code"
              value={form.customerCode}
              onChange={(e) => setValue("customerCode", e.target.value)}
              disabled={submitting}
              placeholder="Contoh: CUST-001"
            />
          </FormField>

          <FormField
            htmlFor="customer-package"
            label="Paket"
            error={fieldErrors.packageName}
          >
            <Input
              id="customer-package"
              value={form.packageName}
              onChange={(e) => setValue("packageName", e.target.value)}
              disabled={submitting}
              placeholder="Contoh: 20 Mbps / Home 50M"
            />
          </FormField>

          <FormField
            htmlFor="customer-phone"
            label="Nomor WhatsApp"
            error={fieldErrors.phone}
          >
            <Input
              id="customer-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => setValue("phone", e.target.value)}
              disabled={submitting}
              placeholder="08xxxxxxxxxx"
            />
          </FormField>

          <FormField
            htmlFor="customer-nik"
            label="NIK"
            error={fieldErrors.nik}
          >
            <Input
              id="customer-nik"
              value={form.nik}
              onChange={(e) => setValue("nik", e.target.value)}
              disabled={submitting}
              placeholder="Nomor Induk Kependudukan"
            />
          </FormField>

          <FormField
            htmlFor="customer-address"
            label="Alamat"
            error={fieldErrors.address}
            className="sm:col-span-2"
          >
            <textarea
              id="customer-address"
              rows={2}
              value={form.address}
              onChange={(e) => setValue("address", e.target.value)}
              disabled={submitting}
              placeholder="Alamat lengkap pemasangan / pelanggan"
              className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </FormField>

          <FormField
            htmlFor="customer-map"
            label="Tautan Google Maps (MAP)"
            error={fieldErrors.mapUrl}
            className="sm:col-span-2"
          >
            <Input
              id="customer-map"
              type="url"
              value={form.mapUrl}
              onChange={(e) => setValue("mapUrl", e.target.value)}
              disabled={submitting}
              placeholder="https://maps.google.com/..."
            />
          </FormField>

          <FormField
            htmlFor="customer-longitude"
            label="Longitude (LONG)"
            error={fieldErrors.longitude}
          >
            <Input
              id="customer-longitude"
              type="number"
              step="0.0000001"
              min="-180"
              max="180"
              value={form.longitude}
              onChange={(e) => setValue("longitude", e.target.value)}
              disabled={submitting}
              placeholder="112.7520883"
            />
          </FormField>

          <FormField
            htmlFor="customer-latitude"
            label="Latitude (LAT)"
            error={fieldErrors.latitude}
          >
            <Input
              id="customer-latitude"
              type="number"
              step="0.0000001"
              min="-90"
              max="90"
              value={form.latitude}
              onChange={(e) => setValue("latitude", e.target.value)}
              disabled={submitting}
              placeholder="-7.2574719"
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
                Menyimpan...
              </>
            ) : isEdit ? (
              "Simpan Perubahan"
            ) : (
              "Simpan Pelanggan"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  mode = "create",
  customer = null,
  packages = [],
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <CustomerFormDialogInner
          key={customer?.id || mode}
          mode={mode}
          customer={customer}
          packages={packages}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
