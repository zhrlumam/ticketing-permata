"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Loader2, Ticket } from "lucide-react";
import { FormField } from "@/components/shared/data-controls";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { TICKET_TYPE_LABELS } from "@/lib/ticket-constants";
import { getJakartaDateInputValue } from "@/lib/ticket-period";
import { TICKET_FIELD_LABELS } from "@/lib/ticket-fields";
import { cn } from "@/lib/utils";

const TYPE_DESCRIPTIONS = {
  LAPORAN_KHUSUS: "Laporan pekerjaan khusus pelanggan.",
  INSTALASI: "Pemasangan layanan baru.",
  MAINTENANCE: "Perbaikan atau pengecekan gangguan.",
  TERMINASI: "Penghentian layanan pelanggan.",
};

const TYPE_FIELDS = {
  LAPORAN_KHUSUS: [
    "customerName",
    "customerPhone",
    "customerAddress",
    "mapUrl",
    "layanan",
    "packageName",
    "status",
    "ticketDate",
    "technician",
    "noc",
    "cs",
    "keterangan",
  ],
  INSTALASI: [
    "customerName",
    "customerAddress",
    "mapUrl",
    "nik",
    "customerPhone",
    "packageName",
    "salesPartnerId",
    "technician",
    "pasang",
    "status",
    "ticketDate",
    "keterangan",
  ],
  MAINTENANCE: [
    "customerName",
    "customerPhone",
    "customerAddress",
    "kendala",
    "status",
    "ticketDate",
    "technician",
    "noc",
    "cs",
    "keterangan",
  ],
  TERMINASI: [
    "customerName",
    "customerAddress",
    "mapUrl",
    "longitude",
    "latitude",
    "technician",
    "status",
    "ticketDate",
    "keterangan",
    "material",
  ],
};

const EXTRA_FIELDS = {
  MAINTENANCE: [
    "mapUrl",
    "jenisGangguan",
    "kategoriGangguan",
    "snModemBaru",
    "snModemLama",
  ],
  TERMINASI: ["lokasiOdp", "namaOdp"],
};

const TEXTAREA_FIELDS = new Set([
  "customerAddress",
  "keterangan",
  "kendala",
  "material",
]);

function getTodayInputValue() {
  return getJakartaDateInputValue(new Date());
}

function toDateInputValue(value) {
  if (!value) return getTodayInputValue();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return getTodayInputValue();
  return getJakartaDateInputValue(date);
}

function buildInitialValues(ticket) {
  if (!ticket) {
    return { ticketDate: getTodayInputValue() };
  }

  const detail =
    ticket.specialReport ||
    ticket.installation ||
    ticket.maintenance ||
    ticket.termination ||
    {};

  return {
    ticketDate: toDateInputValue(ticket.ticketDate),
    customerName: ticket.customerName || "",
    customerPhone: ticket.customerPhone || "",
    customerAddress: ticket.customerAddress || "",
    packageName: ticket.packageName || ticket.servicePackage?.name || "",
    generalNotes: ticket.generalNotes || "",
    salesPartnerId: ticket.salesPartner?.id || "",
    layanan: detail.layanan || "",
    mapUrl: detail.mapUrl || "",
    noc: detail.noc || "",
    cs: detail.cs || "",
    keterangan: detail.keterangan || "",
    nik: detail.nik || "",
    pasang: detail.pasang || "",
    snModem: detail.snModem || "",
    kendala: detail.kendala || "",
    jenisGangguan: detail.jenisGangguan || "",
    kategoriGangguan: detail.kategoriGangguan || "",
    snModemBaru: detail.snModemBaru || "",
    snModemLama: detail.snModemLama || "",
    lokasiOdp: detail.lokasiOdp || "",
    namaOdp: detail.namaOdp || "",
    longitude: detail.longitude ?? "",
    latitude: detail.latitude ?? "",
    material: detail.material || "",
  };
}

export function TicketCreateForm({
  allowedTypes,
  partners = [],
  mode = "create",
  ticket = null,
}) {
  const router = useRouter();
  const toast = useToast();
  const isEdit = mode === "edit" && Boolean(ticket);

  const [type, setType] = useState(isEdit ? ticket.type : allowedTypes[0]);
  const [values, setValues] = useState(() => buildInitialValues(ticket));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  function setValue(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  function renderField(name) {
    const value = values[name] ?? "";
    const label = TICKET_FIELD_LABELS[name] || name;
    const required = name === "customerName";

    if (name === "status") {
      return (
        <FormField
          key={name}
          label={label}
          hint={
            isEdit
              ? "Status tiket saat ini."
              : "Status awal saat tiket diterbitkan."
          }
        >
          <div className="flex h-11 items-center rounded-xl border border-input bg-muted/40 px-3.5 sm:h-10">
            <StatusBadge status={isEdit ? ticket.status : "BARU"} />
          </div>
        </FormField>
      );
    }

    if (name === "technician") {
      const activeAssignment = ticket?.assignments?.find(
        (assignment) => assignment.status !== "DIBATALKAN"
      );
      const technicianName = isEdit
        ? activeAssignment?.technician?.name || "Belum diambil"
        : "Otomatis saat tiket diambil";

      return (
        <FormField
          key={name}
          label={label}
          hint={
            isEdit
              ? "Teknisi pelaksana saat ini."
              : "Terisi otomatis saat teknisi mengambil tiket."
          }
        >
          <div className="flex h-11 items-center rounded-xl border border-input bg-muted/40 px-3.5 text-xs text-muted-foreground sm:h-10">
            {technicianName}
          </div>
        </FormField>
      );
    }

    if (name === "salesPartnerId") {
      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          hint={
            partners.length === 0 ? "Belum ada data mitra sales." : undefined
          }
        >
          <select
            id={name}
            name={name}
            value={value}
            onChange={(event) => setValue(name, event.target.value)}
            disabled={partners.length === 0}
            className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
          >
            <option value="">
              {partners.length === 0
                ? "Belum ada data mitra"
                : "Tanpa mitra sales"}
            </option>
            {partners.map((partner) => (
              <option key={partner.id} value={partner.id}>
                {partner.name}
              </option>
            ))}
          </select>
        </FormField>
      );
    }

    if (TEXTAREA_FIELDS.has(name)) {
      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          required={required}
          className="sm:col-span-2"
        >
          <textarea
            id={name}
            name={name}
            value={value}
            onChange={(event) => setValue(name, event.target.value)}
            required={required}
            rows={3}
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
          />
        </FormField>
      );
    }

    let inputType = "text";
    if (name === "ticketDate") inputType = "date";
    if (name === "customerPhone") inputType = "tel";
    if (name === "mapUrl") inputType = "url";
    if (name === "longitude" || name === "latitude") inputType = "number";

    const inputProps = {};
    if (name === "longitude" || name === "latitude") {
      inputProps.step = "0.0000001";
      inputProps.min = name === "longitude" ? "-180" : "-90";
      inputProps.max = name === "longitude" ? "180" : "90";
    }

    return (
      <FormField
        key={name}
        label={label}
        htmlFor={name}
        required={required}
      >
        <Input
          id={name}
          name={name}
          type={inputType}
          value={value}
          onChange={(event) => setValue(name, event.target.value)}
          required={required}
          {...inputProps}
        />
      </FormField>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");

    try {
      const endpoint = isEdit
        ? `/api/tickets/${ticket.id}`
        : "/api/tickets";
      const method = isEdit ? "PUT" : "POST";
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, ...values }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setErrorMessage(
          payload.message ||
            (isEdit
              ? "Gagal memperbarui tiket."
              : "Gagal menerbitkan tiket.")
        );
        return;
      }

      toast.success(
        isEdit ? "Tiket berhasil diperbarui." : "Tiket berhasil diterbitkan."
      );
      router.push(
        isEdit
          ? `/dashboard/tickets/${ticket.id}`
          : `/dashboard/tickets/${payload.data.id}`
      );
    } catch {
      setErrorMessage(
        isEdit
          ? "Terjadi kesalahan saat memperbarui tiket."
          : "Terjadi kesalahan saat menerbitkan tiket."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card>
        <CardContent className="space-y-5">
          {isEdit ? (
            <div className="grid gap-3 rounded-xl border border-border bg-background/60 p-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Nomor Tiket
                </p>
                <p className="font-stat mt-0.5 font-semibold text-foreground">
                  {ticket.ticketNumber}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Status
                </p>
                <div className="mt-0.5">
                  <StatusBadge status={ticket.status} />
                </div>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Periode
                </p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {ticket.periodLabel || ticket.periodKey}
                </p>
              </div>
            </div>
          ) : null}

          <div>
            <p className="font-heading text-sm font-semibold text-foreground">
              Jenis Tiket
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isEdit
                ? "Jenis tiket tidak dapat diubah."
                : "Formulir menyesuaikan jenis tiket yang dipilih."}
            </p>

            {isEdit || allowedTypes.length === 1 ? (
              <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-primary/20 bg-brand-soft px-3 py-2 text-xs font-semibold text-primary">
                <Ticket className="size-4" />
                {
                  TICKET_TYPE_LABELS[
                    isEdit ? ticket.type : allowedTypes[0]
                  ]
                }
              </div>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {allowedTypes.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setType(option)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-left transition",
                      type === option
                        ? "border-primary bg-brand-soft text-primary"
                        : "border-border bg-card text-foreground hover:border-primary/40"
                    )}
                  >
                    <span className="block text-xs font-semibold">
                      {TICKET_TYPE_LABELS[option]}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                      {TYPE_DESCRIPTIONS[option]}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <p className="mb-3 font-heading text-sm font-semibold text-foreground">
              Formulir {TICKET_TYPE_LABELS[type]}
            </p>
            <div className="grid gap-3.5 sm:grid-cols-2">
              {TYPE_FIELDS[type].map(renderField)}
            </div>
          </div>

          {EXTRA_FIELDS[type]?.length ? (
            <div className="border-t border-border pt-4">
              <p className="mb-3 font-heading text-sm font-semibold text-foreground">
                Data Tambahan Laporan
              </p>
              <div className="grid gap-3.5 sm:grid-cols-2">
                {EXTRA_FIELDS[type].map(renderField)}
              </div>
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Link
              href={
                isEdit
                  ? `/dashboard/tickets/${ticket.id}`
                  : "/dashboard/tickets"
              }
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "justify-center"
              )}
            >
              Batal
            </Link>
            <Button type="submit" disabled={submitting} className="justify-center">
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Menyimpan...
                </>
              ) : isEdit ? (
                "Simpan Perubahan"
              ) : (
                "Terbitkan Tiket"
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
