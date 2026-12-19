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
    packageId: customer?.packageId || customer?.servicePackage?.id || "",
    packageName: customer?.packageName || customer?.servicePackage?.name || "",
    areaId: customer?.areaId || customer?.area?.id || "",
    resellerId: customer?.resellerId || customer?.reseller?.id || "",
    phone: customer?.phone || "",
    nik: customer?.nik || "",
    address: customer?.address || "",
    mapUrl: customer?.mapUrl || "",
    longitude: customer?.longitude || "",
    latitude: customer?.latitude || "",
  };
}

function getResellerAreaIds(reseller) {
  if (!reseller) return [];
  if (Array.isArray(reseller.areaIds)) return reseller.areaIds;
  return (reseller.areas || []).map((area) => area.id).filter(Boolean);
}

function CustomerFormDialogInner({
  mode,
  customer,
  packages = [],
  areas = [],
  resellers = [],
  onOpenChange,
  onSuccess,
}) {
  const isEdit = mode === "edit" && Boolean(customer);
  const [form, setForm] = useState(() => buildInitialCustomerForm(customer));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const selectedReseller =
    resellers.find((reseller) => reseller.id === form.resellerId) || null;

  const availableResellers = form.areaId
    ? resellers.filter((reseller) =>
        getResellerAreaIds(reseller).includes(form.areaId)
      )
    : resellers;

  const availableAreas = selectedReseller
    ? areas.filter((area) =>
        getResellerAreaIds(selectedReseller).includes(area.id)
      )
    : areas;

  function setValue(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleAreaChange(areaId) {
    setForm((prev) => {
      const resellerStillValid =
        prev.resellerId &&
        resellers.some(
          (reseller) =>
            reseller.id === prev.resellerId &&
            (!areaId || getResellerAreaIds(reseller).includes(areaId))
        );

      return {
        ...prev,
        areaId,
        resellerId: resellerStillValid ? prev.resellerId : "",
      };
    });
  }

  function handleResellerChange(resellerId) {
    setForm((prev) => {
      const selected = resellers.find(
        (reseller) => reseller.id === resellerId
      );

      if (!selected) {
        return { ...prev, resellerId: "" };
      }

      const areaIds = getResellerAreaIds(selected);
      const areaStillValid = prev.areaId && areaIds.includes(prev.areaId);

      return {
        ...prev,
        resellerId,
        areaId: areaStillValid
          ? prev.areaId
          : areaIds.length === 1
            ? areaIds[0]
            : "",
      };
    });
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
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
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
            htmlFor="customer-package"
            label="Paket"
            error={fieldErrors.packageName}
            hint={
              packages.length === 0
                ? "Belum ada paket. Tambahkan paket di menu Paket Internet."
                : "Pilih paket internet pelanggan."
            }
          >
            <select
              id="customer-package"
              value={form.packageId}
              onChange={(event) => {
                const packageId = event.target.value;
                const selected = packages.find(
                  (pkg) => pkg.id === packageId
                );
                setForm((prev) => ({
                  ...prev,
                  packageId,
                  packageName: selected?.name || "",
                }));
              }}
              disabled={submitting || packages.length === 0}
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
            >
              <option value="">Tanpa paket</option>
              {packages.map((pkg) => (
                <option key={pkg.id} value={pkg.id}>
                  {pkg.name}
                  {pkg.speedMbps ? ` (${pkg.speedMbps} Mbps)` : ""}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            htmlFor="customer-reseller"
            label="Reseller"
            error={fieldErrors.resellerId}
            hint={
              resellers.length === 0
                ? "Belum ada reseller. Tambahkan reseller di menu Reseller."
                : form.areaId && availableResellers.length === 0
                  ? "Belum ada reseller pada area ini."
                  : "Pilih reseller ISP penanggung jawab pelanggan."
            }
          >
            <select
              id="customer-reseller"
              value={form.resellerId}
              onChange={(event) => handleResellerChange(event.target.value)}
              disabled={submitting || availableResellers.length === 0}
              required={resellers.length > 0}
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
            >
              <option value="">Pilih reseller</option>
              {availableResellers.map((reseller) => {
                const areaCodes = (reseller.areas || [])
                  .map((area) => area.code)
                  .filter(Boolean);

                return (
                  <option key={reseller.id} value={reseller.id}>
                    {reseller.name}
                    {areaCodes.length > 0
                      ? ` (${areaCodes.join(", ")})`
                      : ""}
                  </option>
                );
              })}
            </select>
          </FormField>

          <FormField
            htmlFor="customer-area"
            label="Area / Kode Area"
            error={fieldErrors.areaId}
            hint={
              areas.length === 0
                ? "Belum ada area. Tambahkan area di menu Area."
                : selectedReseller
                  ? "Pilih salah satu area yang dilayani reseller."
                  : "Pilih kode area pelanggan."
            }
          >
            <select
              id="customer-area"
              value={form.areaId}
              onChange={(event) => handleAreaChange(event.target.value)}
              disabled={submitting || availableAreas.length === 0}
              required={availableAreas.length > 0}
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
            >
              <option value="">Pilih area</option>
              {availableAreas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.code} — {area.name}
                </option>
              ))}
            </select>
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
  areas = [],
  resellers = [],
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
          areas={areas}
          resellers={resellers}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
