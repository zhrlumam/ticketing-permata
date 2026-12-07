"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  Info,
  Loader2,
  MapPin,
  Phone,
  Ticket,
  Wifi,
} from "lucide-react";
import { FormField } from "@/components/shared/data-controls";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { TICKET_TYPE_LABELS } from "@/lib/ticket-constants";
import { TICKET_FIELD_LABELS } from "@/lib/ticket-fields";
import { getJakartaDateInputValue } from "@/lib/ticket-period";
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
  INSTALASI: ["snModem"],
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

export function buildInitialValues(ticket) {
  if (!ticket) {
    return {
      ticketDate: getTodayInputValue(),
      customerId: "",
      customerServiceId: "",
      packageId: "",
      customerName: "",
      customerPhone: "",
      customerAddress: "",
      packageName: "",
      generalNotes: "",
      salesPartnerId: "",
      executorPartnerId: "",
      layanan: "",
      mapUrl: "",
      noc: "",
      cs: "",
      keterangan: "",
      nik: "",
      pasang: "",
      snModem: "",
      kendala: "",
      jenisGangguan: "",
      kategoriGangguan: "",
      snModemBaru: "",
      snModemLama: "",
      lokasiOdp: "",
      namaOdp: "",
      longitude: "",
      latitude: "",
      material: "",
    };
  }

  const detail =
    ticket.specialReport ||
    ticket.installation ||
    ticket.maintenance ||
    ticket.termination ||
    {};

  return {
    ticketDate: toDateInputValue(ticket.ticketDate),
    customerId: ticket.customerId || ticket.customer?.id || "",
    customerServiceId:
      ticket.customerServiceId || ticket.customerService?.id || "",
    packageId:
      ticket.packageId ||
      ticket.servicePackage?.id ||
      ticket.customerService?.packageId ||
      "",
    customerName: ticket.customerName || ticket.customer?.name || "",
    customerPhone: ticket.customerPhone || ticket.customer?.phone || "",
    customerAddress: ticket.customerAddress || ticket.customer?.address || "",
    packageName:
      ticket.packageName ||
      ticket.servicePackage?.name ||
      ticket.customerService?.servicePackage?.name ||
      "",
    generalNotes: ticket.generalNotes || "",
    salesPartnerId: ticket.salesPartnerId || ticket.salesPartner?.id || "",
    executorPartnerId:
      ticket.executorPartnerId || ticket.executorPartner?.id || "",
    layanan: detail.layanan || "",
    mapUrl: detail.mapUrl || ticket.customer?.mapUrl || "",
    noc: detail.noc || "",
    cs: detail.cs || "",
    keterangan: detail.keterangan || "",
    nik: detail.nik || ticket.customer?.nik || "",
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

function formatServiceLabel(service) {
  const code = service.serviceCode || "Layanan";
  const pkg = service.packageName || "Tanpa Paket";
  const speed = service.speedMbps ? ` (${service.speedMbps} Mbps)` : "";
  return `${code} — ${pkg}${speed}`;
}

export function TicketCreateForm({
  allowedTypes,
  partners = [],
  initialCustomers = [],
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

  // Customer search state
  const [customers, setCustomers] = useState(() => {
    const base = [...initialCustomers];
    if (ticket?.customer && !base.some((c) => c.id === ticket.customer.id)) {
      base.unshift(ticket.customer);
    }
    return base;
  });
  const [customerSearch, setCustomerSearch] = useState("");
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customersError, setCustomersError] = useState("");
  const isFirstCustomerSearch = useRef(true);

  useEffect(() => {
    if (isFirstCustomerSearch.current) {
      isFirstCustomerSearch.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCustomersLoading(true);
      setCustomersError("");
      try {
        const params = new URLSearchParams();
        if (customerSearch.trim()) {
          params.set("search", customerSearch.trim());
        }
        const response = await fetch(
          `/api/tickets/customer-options?${params.toString()}`,
          { signal: controller.signal }
        );
        const payload = await response.json();
        if (!response.ok || !payload.success) {
          setCustomersError(payload.message || "Gagal memuat data pelanggan.");
          return;
        }
        setCustomers((prev) => {
          const merged = [...(payload.data || [])];
          const selected = prev.find((c) => c.id === values.customerId);
          if (selected && !merged.some((c) => c.id === selected.id)) {
            merged.unshift(selected);
          }
          return merged;
        });
      } catch (err) {
        if (err.name !== "AbortError") {
          setCustomersError("Gagal mencari data pelanggan.");
        }
      } finally {
        setCustomersLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [customerSearch, values.customerId]);

  const selectedCustomer = useMemo(() => {
    if (!values.customerId) return null;
    return (
      customers.find((c) => c.id === values.customerId) ||
      (ticket?.customer?.id === values.customerId ? ticket.customer : null)
    );
  }, [customers, values.customerId, ticket]);

  const customerComboboxOptions = useMemo(
    () =>
      customers.map((customer) => ({
        value: customer.id,
        label: customer.name,
        sublabel: [
          customer.customerCode ? `Kode: ${customer.customerCode}` : null,
          customer.phone ? `WA: ${customer.phone}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || "Tanpa kode & WhatsApp",
        meta: customer.packageName || "Belum ada paket",
        searchText: `${customer.name} ${customer.customerCode || ""} ${customer.phone || ""} ${customer.address || ""}`,
      })),
    [customers]
  );

  const customerServices = useMemo(() => {
    const list = selectedCustomer?.services || [];
    if (
      ticket?.customerService &&
      selectedCustomer?.id === ticket.customerId &&
      !list.some((s) => s.id === ticket.customerService.id)
    ) {
      return [
        {
          id: ticket.customerService.id,
          serviceCode: ticket.customerService.serviceCode,
          status: ticket.customerService.status,
          packageId: ticket.customerService.packageId,
          packageName:
            ticket.customerService.servicePackage?.name ||
            ticket.packageName ||
            null,
          speedMbps: ticket.customerService.servicePackage?.speedMbps ?? null,
        },
        ...list,
      ];
    }
    return list;
  }, [selectedCustomer, ticket]);

  const serviceComboboxOptions = useMemo(
    () =>
      customerServices.map((service) => ({
        value: service.id,
        label: service.serviceCode || "Layanan Pelanggan",
        sublabel: service.packageName
          ? `${service.packageName}${service.speedMbps ? ` · ${service.speedMbps} Mbps` : ""}`
          : "Tanpa paket internet",
        meta: service.status,
        searchText: `${service.serviceCode || ""} ${service.packageName || ""} ${service.status || ""}`,
      })),
    [customerServices]
  );

  const selectedService = useMemo(
    () =>
      customerServices.find((s) => s.id === values.customerServiceId) || null,
    [customerServices, values.customerServiceId]
  );

  function setValue(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  function handleCustomerSelect(nextCustomerId) {
    if (!nextCustomerId) {
      setValues((prev) => ({
        ...prev,
        customerId: "",
        customerName: "",
        customerPhone: "",
        customerAddress: "",
        customerServiceId: "",
        packageId: "",
        packageName: "",
        layanan: "",
        mapUrl: "",
        nik: "",
      }));
      return;
    }

    const found = customers.find((c) => c.id === nextCustomerId);
    if (!found) return;

    setValues((prev) => ({
      ...prev,
      customerId: found.id,
      customerName: found.name || "",
      customerPhone: found.phone || "",
      customerAddress: found.address || "",
      mapUrl: found.mapUrl || "",
      nik: found.nik || prev.nik || "",
      longitude: found.longitude ?? prev.longitude ?? "",
      latitude: found.latitude ?? prev.latitude ?? "",
      customerServiceId: "",
      packageId: found.packageId || "",
      packageName: found.packageName || "",
      layanan: found.packageName || prev.layanan || "",
    }));
  }

  function handleServiceSelect(nextServiceId) {
    if (!nextServiceId) {
      setValues((prev) => ({
        ...prev,
        customerServiceId: "",
        packageId: "",
        packageName: "",
        layanan: "",
      }));
      return;
    }

    const found = customerServices.find((s) => s.id === nextServiceId);
    if (!found) return;

    setValues((prev) => ({
      ...prev,
      customerServiceId: found.id,
      packageId: found.packageId || "",
      packageName: found.packageName || "",
      layanan: formatServiceLabel(found),
    }));
  }

  function renderServiceSelector(label = "LAYANAN PELANGGAN", htmlFor = "customerServiceId") {
    if (!values.customerId) {
      return (
        <FormField label={label} htmlFor={htmlFor}>
          <div className="flex min-h-10 items-center rounded-xl border border-dashed border-border bg-muted/30 px-3.5 text-xs text-muted-foreground">
            Pilih pelanggan terlebih dahulu untuk melihat daftar layanan.
          </div>
        </FormField>
      );
    }

    if (customerServices.length === 0) {
      return (
        <FormField label={label} htmlFor={htmlFor}>
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
            <Info className="mt-0.5 size-4 shrink-0" />
            <span>
              Paket belum diatur untuk pelanggan ini. Atur melalui{" "}
              <Link
                href="/dashboard/customers"
                className="font-semibold underline"
              >
                Data Pelanggan
              </Link>
              .
            </span>
          </div>
        </FormField>
      );
    }

    return (
      <FormField
        label={label}
        htmlFor={htmlFor}
        hint="Pilih layanan aktif milik pelanggan; paket internet akan terisi otomatis."
      >
        <SearchableCombobox
          id={htmlFor}
          value={values.customerServiceId}
          onChange={handleServiceSelect}
          options={serviceComboboxOptions}
          placeholder="Cari kode layanan atau paket..."
          searchPlaceholder="Ketik kode layanan atau nama paket..."
          emptyText="Layanan tidak ditemukan."
        />
      </FormField>
    );
  }

  function renderPackageReadOnlyBox() {
    const displayPackage = selectedService?.packageName || values.packageName;
    const speed = selectedService?.speedMbps;

    return (
      <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-input bg-muted/40 px-3.5 py-2 sm:min-h-10">
        {displayPackage ? (
          <>
            <span className="text-sm font-semibold text-foreground">
              {displayPackage}
            </span>
            {speed ? (
              <Badge variant="secondary">{speed} Mbps</Badge>
            ) : null}
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            Otomatis mengikuti layanan pelanggan
          </span>
        )}
      </div>
    );
  }

  function renderField(name) {
    const value = values[name] ?? "";
    const label = TICKET_FIELD_LABELS[name] || name;

    if (name === "customerName") {
      return (
        <div key={name} className="space-y-2.5 sm:col-span-2">
          <FormField
            label={label}
            htmlFor="customerId"
            required
            hint="Cari dan pilih pelanggan dari database berdasarkan nama atau nomor WhatsApp."
          >
            <SearchableCombobox
              id="customerId"
              value={values.customerId}
              onChange={handleCustomerSelect}
              onSearchChange={setCustomerSearch}
              options={customerComboboxOptions}
              loading={customersLoading}
              error={customersError}
              placeholder="Cari nama pelanggan atau nomor WhatsApp..."
              searchPlaceholder="Ketik nama pelanggan atau nomor WhatsApp..."
              emptyText="Pelanggan tidak ditemukan di database."
            />
          </FormField>

          {selectedCustomer ? (
            <div className="grid gap-2 rounded-xl border border-primary/20 bg-brand-soft/40 p-3 text-xs sm:grid-cols-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Pelanggan Terpilih
                </p>
                <p className="truncate font-semibold text-foreground">
                  {selectedCustomer.name}
                </p>
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Phone className="size-3 text-primary" />
                  WhatsApp
                </p>
                <p className="truncate font-medium text-foreground">
                  {selectedCustomer.phone || "Belum ada nomor WhatsApp"}
                </p>
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Wifi className="size-3 text-purple" />
                  Layanan Terdaftar
                </p>
                <p className="truncate font-medium text-foreground">
                  {customerServices.length > 0
                    ? `${customerServices.length} layanan tersedia`
                    : "Layanan belum tersedia"}
                </p>
              </div>
              {selectedCustomer.address ? (
                <div className="min-w-0 sm:col-span-3">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <MapPin className="size-3 text-primary" />
                    Alamat Database
                  </p>
                  <p className="truncate text-foreground">
                    {selectedCustomer.address}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          {type === "MAINTENANCE" || type === "TERMINASI" ? (
            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              {renderServiceSelector("LAYANAN PELANGGAN", "service-selector")}
              <FormField
                label="PAKET TERHUBUNG"
                hint="Otomatis mengikuti layanan yang dipilih."
              >
                {renderPackageReadOnlyBox()}
              </FormField>
            </div>
          ) : null}
        </div>
      );
    }

    if (name === "customerPhone") {
      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          hint="Otomatis diambil dari data pelanggan."
        >
          <Input
            id={name}
            name={name}
            type="tel"
            value={value}
            readOnly
            placeholder="Otomatis setelah memilih pelanggan"
            className="bg-muted/40 text-foreground"
          />
        </FormField>
      );
    }

    if (name === "layanan") {
      return (
        <div key={name}>
          {renderServiceSelector(label, "customerServiceId")}
        </div>
      );
    }

    if (name === "packageName") {
      if (type === "INSTALASI") {
        return (
          <div key={name} className="space-y-3 sm:col-span-2">
            <div className="grid gap-3.5 sm:grid-cols-2">
              {renderServiceSelector("LAYANAN PELANGGAN", "customerServiceId")}
              <FormField
                label={label}
                hint="Otomatis mengikuti relasi layanan & paket internet."
              >
                {renderPackageReadOnlyBox()}
              </FormField>
            </div>
          </div>
        );
      }

      return (
        <FormField
          key={name}
          label={label}
          hint="Otomatis mengikuti layanan yang dipilih."
        >
          {renderPackageReadOnlyBox()}
        </FormField>
      );
    }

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
          className="sm:col-span-2"
        >
          <textarea
            id={name}
            name={name}
            value={value}
            onChange={(event) => setValue(name, event.target.value)}
            rows={3}
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
          />
        </FormField>
      );
    }

    let inputType = "text";
    if (name === "ticketDate") inputType = "date";
    if (name === "mapUrl") inputType = "url";
    if (name === "longitude" || name === "latitude") inputType = "number";

    const inputProps = {};
    if (name === "longitude" || name === "latitude") {
      inputProps.step = "0.0000001";
      inputProps.min = name === "longitude" ? "-180" : "-90";
      inputProps.max = name === "longitude" ? "180" : "90";
    }

    return (
      <FormField key={name} label={label} htmlFor={name}>
        <Input
          id={name}
          name={name}
          type={inputType}
          value={value}
          onChange={(event) => setValue(name, event.target.value)}
          {...inputProps}
        />
      </FormField>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!values.customerId) {
      setErrorMessage(
        "Pelanggan wajib dipilih dari database terlebih dahulu."
      );
      return;
    }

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
      router.refresh();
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
                      "cursor-pointer rounded-xl border px-3 py-2 text-left transition",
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
