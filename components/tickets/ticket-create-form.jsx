"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  Loader2,
  LocateFixed,
  MapPin,
  Phone,
  Store,
  Ticket,
  Wifi,
  X,
} from "lucide-react";
import { FormField } from "@/components/shared/data-controls";
import { FreeTextCombobox } from "@/components/shared/free-text-combobox";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  TicketMaterialUsageSection,
  createEmptyMaterialRow,
} from "@/components/tickets/ticket-material-usage-section";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  SERVICE_CATEGORY_BADGE_VARIANTS,
  SERVICE_CATEGORY_LABELS,
} from "@/lib/service-item-constants";
import {
  PEMELIHARAAN_OBJECT_OPTIONS,
  TICKET_TYPE_LABELS,
} from "@/lib/ticket-constants";
import { TICKET_FIELD_LABELS } from "@/lib/ticket-fields";
import { ROLES } from "@/lib/rbac-constants";
import { getJakartaDateInputValue } from "@/lib/ticket-period";
import { normalizeWhatsappNumber } from "@/lib/phone";
import { cn } from "@/lib/utils";

const TYPE_DESCRIPTIONS = {
  LAPORAN_KHUSUS: "Laporan pekerjaan khusus pelanggan.",
  INSTALASI: "Pemasangan layanan baru.",
  MAINTENANCE: "Perbaikan atau pengecekan gangguan.",
  PEMELIHARAAN: "Perawatan dan pemeriksaan infrastruktur jaringan.",
  TERMINASI: "Pembukaan jalur / pekerjaan ODP.",
};

const TYPE_FIELDS = {
  LAPORAN_KHUSUS: [
    "layanan",
    "customerName",
    "customerPhone",
    "customerAddress",
    "mapUrl",
    "packageName",
    "toPackageId",
    "status",
    "assigneeId",
    "ticketDate",
    "keterangan",
  ],
  INSTALASI: [
    "layanan",
    "customerName",
    "packageName",
    "customerPhone",
    "nik",
    "customerAddress",
    "salesName",
    "resellerId",
    "areaId",
    "assigneeId",
    "ticketDate",
    "pasang",
    "keterangan",
  ],
  MAINTENANCE: [
    "kendala",
    "customerName",
    "customerPhone",
    "customerAddress",
    "assigneeId",
    "ticketDate",
    "keterangan",
  ],
  TERMINASI: [
    "aktivitas",
    "odpType",
    "lokasiOdp",
    "realtimeLocation",
    "assigneeId",
    "ticketDate",
    "keterangan",
  ],
  PEMELIHARAAN: [
    "jenisPemeliharaan",
    "namaObjek",
    "ticketDate",
    "lokasi",
    "assigneeId",
    "alamatLengkap",
    "objek",
    "keteranganObjek",
    "mapUrl",
    "uraianPekerjaan",
    "kondisiAwal",
    "keteranganTambahan",
  ],
};

const EXTRA_FIELDS = {};

const TEXTAREA_FIELDS = new Set([
  "customerAddress",
  "keterangan",
  "kendala",
  "alamatLengkap",
  "keteranganObjek",
  "uraianPekerjaan",
  "kondisiAwal",
  "keteranganTambahan",
]);

const BROADCAST_OPTION_TYPES = new Set([
  "MAINTENANCE",
  "PEMELIHARAAN",
  "INSTALASI",
  "LAPORAN_KHUSUS",
  "TERMINASI",
]);

const PEMELIHARAAN_SELECT_OPTIONS = {
  objek: PEMELIHARAAN_OBJECT_OPTIONS,
};

const EXISTING_CUSTOMER_HIDDEN_FIELDS = new Set([
  "customerPhone",
  "nik",
  "customerAddress",
  "packageName",
  "areaId",
  "resellerId",
  "salesName",
]);

const CUSTOMER_DERIVED_HIDDEN_FIELDS = new Set([
  "customerPhone",
  "customerAddress",
  "mapUrl",
  "packageName",
  "status",
]);

function getTodayInputValue() {
  return getJakartaDateInputValue(new Date());
}

function getResellerAreaIds(reseller) {
  if (!reseller) return [];
  if (Array.isArray(reseller.areaIds)) return reseller.areaIds;
  return (reseller.areas || []).map((area) => area.id).filter(Boolean);
}

function getAreaResellerLabel(customer) {
  const areaName =
    customer?.areaName || customer?.areaCode || "Area belum diisi";
  const resellerName = customer?.resellerName || "Reseller belum diisi";

  return `${areaName} • ${resellerName}`;
}

function toDateInputValue(value) {
  if (!value) return getTodayInputValue();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return getTodayInputValue();
  return getJakartaDateInputValue(date);
}

function buildInitialMaterialRows(ticket) {
  if (ticket?.materialUsages?.length) {
    return ticket.materialUsages.map((usage) => ({
      key: usage.id,
      source: usage.source || "GUDANG_KANTOR",
      itemId: usage.itemId || "",
      locationId: usage.locationId || "",
      quantity: usage.quantity != null ? String(usage.quantity) : "",
      notes: usage.notes || "",
    }));
  }

  return [createEmptyMaterialRow()];
}

function prepareMaterialRows(rows, materialItems = []) {
  const nonEmptyRows = rows.filter(
    (row) => row.itemId || row.locationId || row.quantity || row.notes
  );
  const seenKeys = new Set();
  const prepared = [];

  for (let index = 0; index < nonEmptyRows.length; index += 1) {
    const row = nonEmptyRows[index];
    const rowNumber = index + 1;
    const isReseller = row.source === "RESELLER";

    const quantity = Number(row.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return {
        error: `Jumlah material baris ${rowNumber} harus lebih dari 0.`,
      };
    }

    if (!row.itemId) {
      return { error: `Material baris ${rowNumber} wajib dipilih.` };
    }
    if (!row.locationId) {
      return {
        error: `${
          isReseller ? "Gudang reseller" : "Gudang kantor"
        } baris ${rowNumber} wajib dipilih.`,
      };
    }

    const key = `${isReseller ? "RESELLER" : "GUDANG_KANTOR"}:${row.itemId}:${row.locationId}`;
    if (seenKeys.has(key)) {
      return {
        error:
          "Material dan gudang sumber yang sama tidak boleh dicatat dua kali.",
      };
    }
    seenKeys.add(key);

    const selectedItem = materialItems.find((item) => item.id === row.itemId);
    const isModemItem =
      selectedItem?.name?.toLowerCase().includes("modem") ||
      selectedItem?.categoryName?.toLowerCase().includes("modem");
    let payloadNotes = row.notes?.trim() || null;

    if (isModemItem) {
      if (!Number.isInteger(quantity) || quantity < 1) {
        return {
          error: `Jumlah material modem baris ${rowNumber} harus bilangan bulat (unit).`,
        };
      }

      const serials = String(row.notes || "")
        .split(/[,\n]/)
        .map((serial) => serial.trim())
        .filter(Boolean);

      if (serials.length !== quantity) {
        return {
          error: `SN modem baris ${rowNumber} wajib diisi untuk setiap unit (${quantity} unit, SN terisi ${serials.length}).`,
        };
      }

      payloadNotes = serials.join(", ");
    }

    prepared.push({
      source: isReseller ? "RESELLER" : "GUDANG_KANTOR",
      itemId: row.itemId,
      locationId: row.locationId,
      quantity: String(row.quantity).trim(),
      notes: payloadNotes,
    });
  }

  return { rows: prepared };
}

export function buildInitialValues(ticket) {
  if (!ticket) {
    return {
      ticketDate: getTodayInputValue(),
      assigneeId: "",
      customerId: "",
      packageId: "",
      toPackageId: "",
      customerName: "",
      customerPhone: "",
      customerAddress: "",
      areaId: "",
      resellerId: "",
      packageName: "",
      generalNotes: "",
      salesName: "",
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
      odpType: "",
      aktivitas: "",
      lokasiOdp: "",
      namaOdp: "",
      lokasi: "",
      alamatLengkap: "",
      objek: "",
      namaObjek: "",
      keteranganObjek: "",
      jenisPemeliharaan: "",
      uraianPekerjaan: "",
      kondisiAwal: "",
      prioritas: "NORMAL",
      keteranganTambahan: "",
      longitude: "",
      latitude: "",
      broadcastEnabled: true,
      correctionReason: "",
    };
  }

  const detail =
    ticket.specialReport ||
    ticket.installation ||
    ticket.maintenance ||
    ticket.pemeliharaan ||
    ticket.termination ||
    {};

  return {
    ticketDate: toDateInputValue(ticket.ticketDate),
    assigneeId:
      ticket.assignments?.find(
        (assignment) => assignment.status !== "DIBATALKAN"
      )?.technicianId || "",
    customerId: ticket.customerId || ticket.customer?.id || "",
    packageId:
      ticket.packageId || ticket.servicePackage?.id || "",
    toPackageId: ticket.specialReport?.toPackageId || "",
    customerName: ticket.customerName || ticket.customer?.name || "",
    customerPhone: ticket.customerPhone || ticket.customer?.phone || "",
    customerAddress: ticket.customerAddress || ticket.customer?.address || "",
    areaId: ticket.customer?.areaId || detail.areaId || "",
    resellerId: ticket.customer?.resellerId || detail.resellerId || "",
    packageName:
      ticket.packageName || ticket.servicePackage?.name || "",
    generalNotes: ticket.generalNotes || "",
    salesName: ticket.salesName || ticket.salesPartner?.name || "",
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
    odpType: detail.odpType || "",
    aktivitas: detail.aktivitas || "",
    lokasiOdp: detail.lokasiOdp || "",
    namaOdp: detail.namaOdp || "",
    lokasi: detail.lokasi || "",
    alamatLengkap: detail.alamatLengkap || "",
    objek: detail.objek || "",
    namaObjek: detail.namaObjek || "",
    keteranganObjek: detail.keteranganObjek || "",
    jenisPemeliharaan: detail.jenisPemeliharaan || "",
    uraianPekerjaan: detail.uraianPekerjaan || "",
    kondisiAwal: detail.kondisiAwal || "",
    prioritas: detail.prioritas || "NORMAL",
    keteranganTambahan: detail.keteranganTambahan || "",
    longitude: detail.longitude ?? "",
    latitude: detail.latitude ?? "",
    broadcastEnabled: ticket.broadcastEnabled !== false,
    correctionReason: "",
  };
}

export function TicketCreateForm({
  allowedTypes,
  partners = [],
  initialCustomers = [],
  packages = [],
  serviceItems = [],
  odpTypes = [],
  areas = [],
  resellers = [],
  assignees = [],
  salesNames = [],
  canAssignAssignee = false,
  canEditAssignee = false,
  mode = "create",
  ticket = null,
  creatorName = "",
  canUseMaterial = false,
  materialOptions = null,
  onSuccess = null,
  onCancel = null,
}) {
  const router = useRouter();
  const toast = useToast();
  const isEdit = mode === "edit" && Boolean(ticket);

  const [type, setType] = useState(isEdit ? ticket.type : allowedTypes[0]);
  const [maintenanceObjectOptions, setMaintenanceObjectOptions] = useState(
    PEMELIHARAAN_OBJECT_OPTIONS
  );
  const [salesSuggestions, setSalesSuggestions] = useState(() =>
    Array.isArray(salesNames) ? salesNames : []
  );
  const isNewTermination = !isEdit && type === "TERMINASI";
  const [selectedTechnicianIds, setSelectedTechnicianIds] = useState(() =>
    isEdit
      ? [
          ...new Set(
            (ticket?.assignments || [])
              .filter((assignment) => assignment.status !== "DIBATALKAN")
              .map((assignment) => assignment.technicianId)
          ),
        ]
      : []
  );
  const [values, setValues] = useState(() => buildInitialValues(ticket));

  useEffect(() => {
    let active = true;
    fetch("/api/maintenance-objects/options")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (
          active &&
          payload?.success &&
          Array.isArray(payload.data) &&
          payload.data.length > 0
        ) {
          setMaintenanceObjectOptions(payload.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/tickets/sales-options")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (active && payload?.success && Array.isArray(payload.data)) {
          setSalesSuggestions(payload.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [materialRows, setMaterialRows] = useState(() =>
    buildInitialMaterialRows(ticket)
  );
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [realtimeLocationError, setRealtimeLocationError] = useState("");
  const [realtimeLocationLoading, setRealtimeLocationLoading] = useState(false);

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
    let active = true;
    const timer = setTimeout(async () => {
      setCustomersLoading(true);
      setCustomersError("");
      try {
        const params = new URLSearchParams();
        if (customerSearch.trim()) {
          params.set("search", customerSearch.trim());
        }
        const response = await fetch(
          "/api/tickets/customer-options?" + params.toString(),
          { signal: controller.signal }
        );
        const payload = await response.json();
        if (!response.ok || !payload.success) {
          if (active) {
            setCustomersError(payload.message || "Gagal memuat data pelanggan.");
          }
          return;
        }
        if (active) {
          setCustomers((prev) => {
            const merged = [...(payload.data || [])];
            const seen = new Set(merged.map((c) => c.id));
            for (const customer of prev) {
              if (!seen.has(customer.id)) {
                seen.add(customer.id);
                merged.push(customer);
              }
            }
            return merged;
          });
        }
      } catch (err) {
        if (err.name !== "AbortError" && active) {
          setCustomersError("Gagal mencari data pelanggan.");
        }
      } finally {
        if (active) {
          setCustomersLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [customerSearch]);

  const selectedCustomer = useMemo(() => {
    if (!values.customerId) return null;
    return (
      customers.find((c) => c.id === values.customerId) ||
      (ticket?.customer?.id === values.customerId ? ticket.customer : null)
    );
  }, [customers, values.customerId, ticket]);

  const serviceOptionsByType = useMemo(() => {
    const map = {};
    for (const item of serviceItems) {
      if (!map[item.type]) map[item.type] = [];
      map[item.type].push(item);
    }
    return map;
  }, [serviceItems]);

  const customerComboboxOptions = useMemo(
    () =>
      customers.map((customer) => ({
        value: customer.id,
        label: customer.name,
        sublabel:
          [
            customer.customerCode ? "Kode: " + customer.customerCode : null,
            customer.phone ? "WA: " + customer.phone : null,
          ]
            .filter(Boolean)
            .join(" · ") || "Tanpa kode & WhatsApp",
        meta: customer.packageName || "Belum ada paket",
        searchText:
          customer.name +
          " " +
          (customer.customerCode || "") +
          " " +
          (customer.phone || "") +
          " " +
          (customer.address || ""),
      })),
    [customers]
  );

  const isMigrationService =
    type === "INSTALASI" &&
    String(values.layanan || "").toLowerCase() === "migrasi";
  const useExistingCustomer =
    isMigrationService && Boolean(values.customerId);

  const selectedReseller =
    resellers.find((reseller) => reseller.id === values.resellerId) || null;
  const availableResellers = values.areaId
    ? resellers.filter((reseller) =>
        getResellerAreaIds(reseller).includes(values.areaId)
      )
    : resellers;
  const availableAreas = selectedReseller
    ? areas.filter((area) =>
        getResellerAreaIds(selectedReseller).includes(area.id)
      )
    : areas;

  function setValue(name, value) {
    setValues((prev) => {
      if (name === "layanan" && type === "INSTALASI") {
        const prevIsMigration =
          String(prev.layanan || "").toLowerCase() === "migrasi";
        const nextIsMigration =
          String(value || "").toLowerCase() === "migrasi";

        if (prevIsMigration !== nextIsMigration) {
          return {
            ...prev,
            layanan: value,
            customerId: "",
            customerName: "",
            customerPhone: "",
            customerAddress: "",
            areaId: "",
            resellerId: "",
            packageId: "",
            packageName: "",
            salesName: "",
            mapUrl: "",
            nik: "",
            longitude: "",
            latitude: "",
          };
        }
      }

      if (name === "layanan" && type === "LAPORAN_KHUSUS") {
        const normalizedLayanan = String(value || "")
          .trim()
          .toLowerCase();
        const isPackageChange =
          normalizedLayanan === "upgrade" || normalizedLayanan === "downgrade";

        if (!isPackageChange) {
          return { ...prev, layanan: value, toPackageId: "" };
        }
      }

      return { ...prev, [name]: value };
    });
  }

  function handleAreaChange(areaId) {
    setValues((prev) => {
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
    setValues((prev) => {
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

  function handleCustomerSelect(nextCustomerId) {
    if (!nextCustomerId) {
      setValues((prev) => ({
        ...prev,
        customerId: "",
        customerName: "",
        customerPhone: "",
        customerAddress: "",
        areaId: "",
        resellerId: "",
        packageId: "",
        packageName: "",
        salesName: "",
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
      areaId: found.areaId || "",
      resellerId: found.resellerId || "",
      salesName: "",
      mapUrl: found.mapUrl || "",
      nik: found.nik || prev.nik || "",
      longitude: found.longitude ?? prev.longitude ?? "",
      latitude: found.latitude ?? prev.latitude ?? "",
      packageId: found.packageId || "",
      packageName: found.packageName || "",
    }));
  }

  function handlePackageSelect(packageId) {
    const selected = packages.find((pkg) => pkg.id === packageId);
    setValues((prev) => ({
      ...prev,
      packageId,
      packageName: selected?.name || "",
    }));
  }

  function handleGetRealtimeLocation() {
    setRealtimeLocationError("");

    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation
    ) {
      setRealtimeLocationError(
        "Browser tidak mendukung pengambilan lokasi realtime."
      );
      return;
    }

    setRealtimeLocationLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        setValues((prev) => ({
          ...prev,
          latitude: latitude.toFixed(7),
          longitude: longitude.toFixed(7),
          mapUrl: `https://maps.google.com/?q=${latitude},${longitude}`,
        }));
        setRealtimeLocationLoading(false);
      },
      (error) => {
        setRealtimeLocationError(
          error?.message || "Gagal mengambil lokasi realtime."
        );
        setRealtimeLocationLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  }

  function renderPackageSelect({ required = false, hint } = {}) {
    return (
      <FormField
        label="PAKET"
        htmlFor="packageId"
        required={required}
        hint={
          hint ||
          (packages.length === 0
            ? "Belum ada paket. Tambahkan di menu Paket Internet."
            : undefined)
        }
      >
        <select
          id="packageId"
          value={values.packageId || ""}
          onChange={(event) => handlePackageSelect(event.target.value)}
          required={required}
          disabled={submitting || packages.length === 0}
          className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
        >
          <option value="">
            {packages.length === 0 ? "Belum ada paket" : "Pilih paket"}
          </option>
          {packages.map((pkg) => (
            <option key={pkg.id} value={pkg.id}>
              {pkg.name}
              {pkg.speedMbps ? " (" + pkg.speedMbps + " Mbps)" : ""}
            </option>
          ))}
        </select>
      </FormField>
    );
  }

  function renderPackageReadOnlyBox() {
    const selectedPackage = packages.find(
      (pkg) => pkg.id === values.packageId
    );
    const displayPackage = values.packageName || selectedPackage?.name || "";
    const speed = selectedPackage?.speedMbps;

    return (
      <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-input bg-muted/40 px-3.5 py-2 sm:min-h-10">
        {displayPackage ? (
          <>
            <span className="text-sm font-semibold text-foreground">
              {displayPackage}
            </span>
            {speed ? <Badge variant="secondary">{speed} Mbps</Badge> : null}
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            Otomatis mengikuti paket pelanggan
          </span>
        )}
      </div>
    );
  }

  function renderServiceSelect({
    fieldName,
    label,
    typeKey,
    hint,
    required = false,
    fullWidth = false,
    footer = null,
    searchable = false,
    placeholder = "Pilih layanan",
    searchPlaceholder = "Ketik untuk mencari...",
    emptyText = "Data tidak ditemukan.",
  }) {
    const options = serviceOptionsByType[typeKey] || [];
    const currentValue = values[fieldName] || "";
    const hasLegacyValue =
      currentValue && !options.some((item) => item.name === currentValue);

    if (searchable) {
      const comboboxOptions = options.map((item) => ({
        value: item.name,
        label: item.name,
        sublabel: item.category
          ? SERVICE_CATEGORY_LABELS[item.category] || item.category
          : null,
        searchText: [
          item.name,
          item.category,
          SERVICE_CATEGORY_LABELS[item.category],
        ]
          .filter(Boolean)
          .join(" "),
      }));

      if (hasLegacyValue) {
        comboboxOptions.unshift({
          value: currentValue,
          label: currentValue,
          sublabel: "Data lama",
          searchText: `${currentValue} data lama`,
        });
      }

      return (
        <FormField
          key={fieldName}
          label={label}
          htmlFor={fieldName}
          required={required && options.length > 0}
          hint={
            options.length === 0
              ? `Belum ada layanan ${TICKET_TYPE_LABELS[typeKey]}. Tambahkan di menu Layanan.`
              : hint
          }
          className={fullWidth ? "sm:col-span-2" : undefined}
        >
          <SearchableCombobox
            id={fieldName}
            value={currentValue}
            onChange={(nextValue) => setValue(fieldName, nextValue)}
            options={comboboxOptions}
            disabled={submitting || options.length === 0}
            placeholder={
              options.length === 0 ? "Belum ada layanan" : placeholder
            }
            searchPlaceholder={searchPlaceholder}
            emptyText={emptyText}
            ariaLabel={label}
          />
          {footer}
        </FormField>
      );
    }

    return (
      <FormField
        key={fieldName}
        label={label}
        htmlFor={fieldName}
        required={required && options.length > 0}
        hint={
          options.length === 0
            ? `Belum ada layanan ${TICKET_TYPE_LABELS[typeKey]}. Tambahkan di menu Layanan.`
            : hint
        }
        className={fullWidth ? "sm:col-span-2" : undefined}
      >
        <select
          id={fieldName}
          name={fieldName}
          value={currentValue}
          onChange={(event) => setValue(fieldName, event.target.value)}
          disabled={submitting || options.length === 0}
          required={required && options.length > 0}
          className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
        >
          <option value="">
            {options.length === 0 ? "Belum ada layanan" : "Pilih layanan"}
          </option>
          {hasLegacyValue ? (
            <option value={currentValue}>{currentValue} (data lama)</option>
          ) : null}
          {options.map((item) => (
            <option key={item.id} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
        {footer}
      </FormField>
    );
  }

  function renderField(name) {
    const value = values[name] ?? "";
    const label =
      name === "ticketDate" && type === "PEMELIHARAAN"
        ? "TANGGAL KEGIATAN"
        : TICKET_FIELD_LABELS[name] || name;

    if (type === "PEMELIHARAAN" && name === "lokasi") {
      const areaOptions = areas.map((area) => ({
        value: area.name,
        label: area.code ? `${area.code} — ${area.name}` : area.name,
        sublabel: area.code ? area.name : null,
        searchText: `${area.code || ""} ${area.name || ""}`.trim(),
      }));
      const hasLegacyValue =
        Boolean(value) && !areas.some((area) => area.name === value);
      const options = hasLegacyValue
        ? [
            {
              value,
              label: value,
              sublabel: "Data lama",
              searchText: value,
            },
            ...areaOptions,
          ]
        : areaOptions;

      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          required
          hint={
            areas.length === 0
              ? "Belum ada area. Tambahkan di menu Area."
              : "Cari dan pilih lokasi/area dari data Area."
          }
        >
          <SearchableCombobox
            id={name}
            value={value}
            onChange={(nextValue) => setValue(name, nextValue || "")}
            options={options}
            disabled={submitting || areas.length === 0}
            placeholder={
              areas.length === 0
                ? "Belum ada area"
                : "Cari atau pilih lokasi / area..."
            }
            searchPlaceholder="Ketik kode atau nama area..."
            emptyText="Area tidak ditemukan."
            ariaLabel={label}
          />
        </FormField>
      );
    }

    if (type === "PEMELIHARAAN" && name === "jenisPemeliharaan") {
      const jenisOptions = serviceOptionsByType.PEMELIHARAAN || [];
      const selectedJenis = jenisOptions.find((item) => item.name === value);
      const category = selectedJenis?.category;

      return renderServiceSelect({
        fieldName: "jenisPemeliharaan",
        label,
        typeKey: "PEMELIHARAAN",
        hint: "Cari dan pilih jenis pemeliharaan dari master Layanan.",
        required: true,
        fullWidth: true,
        searchable: true,
        placeholder: "Cari atau pilih jenis pemeliharaan...",
        searchPlaceholder: "Ketik jenis pemeliharaan...",
        emptyText: "Jenis pemeliharaan tidak ditemukan.",
        footer: category ? (
          <div className="flex items-center gap-2 pt-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Kategori Pemeliharaan:
            </span>
            <Badge
              variant={
                SERVICE_CATEGORY_BADGE_VARIANTS[category] || "outline"
              }
            >
              {SERVICE_CATEGORY_LABELS[category] || category}
            </Badge>
          </div>
        ) : null,
      });
    }

    if (PEMELIHARAAN_SELECT_OPTIONS[name]) {
      const options =
        name === "objek"
          ? maintenanceObjectOptions
          : PEMELIHARAAN_SELECT_OPTIONS[name];
      return (
        <FormField key={name} label={label} htmlFor={name} required>
          <SearchableCombobox
            id={name}
            value={value}
            onChange={(nextValue) => setValue(name, nextValue || "")}
            options={options}
            disabled={submitting}
            placeholder={"Cari atau pilih " + label.toLowerCase() + "..."}
            searchPlaceholder={"Ketik " + label.toLowerCase() + "..."}
            emptyText={label + " tidak ditemukan."}
            ariaLabel={label}
          />
        </FormField>
      );
    }

    // Lokasi GPS tidak diminta saat membuat tiket Terminasi; dapat diisi
    // setelah tiket dibuat melalui Edit Tiket / halaman detail selama belum DONE.
    if (name === "realtimeLocation" && !isEdit) {
      return null;
    }

    if (
      useExistingCustomer &&
      EXISTING_CUSTOMER_HIDDEN_FIELDS.has(name)
    ) {
      return null;
    }

    if (
      (type === "MAINTENANCE" || type === "LAPORAN_KHUSUS") &&
      values.customerId &&
      CUSTOMER_DERIVED_HIDDEN_FIELDS.has(name)
    ) {
      return null;
    }

    if (name === "customerName") {
      if (type === "INSTALASI") {
        if (isMigrationService) {
          return (
            <div key={name} className="space-y-2.5 sm:col-span-2">
              <FormField
                label="PELANGGAN EXISTING"
                htmlFor="migrationCustomerId"
                hint="Khusus layanan Migrasi: pilih pelanggan existing. Data master tidak diubah. Jika dikosongkan, isi data pelanggan baru di bawah."
              >
                <SearchableCombobox
                  id="migrationCustomerId"
                  value={values.customerId}
                  onChange={handleCustomerSelect}
                  onSearchChange={setCustomerSearch}
                  options={customerComboboxOptions}
                  loading={customersLoading}
                  error={customersError}
                  placeholder="Cari pelanggan existing..."
                  searchPlaceholder="Ketik nama pelanggan atau nomor WhatsApp..."
                  emptyText="Pelanggan tidak ditemukan di database."
                />
              </FormField>

              {selectedCustomer ? (
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-primary/20 bg-brand-soft/40 p-3 text-xs sm:grid-cols-2">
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
                      {selectedCustomer.phone || "-"}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <Wifi className="size-3 text-purple" />
                      Paket
                    </p>
                    <p className="truncate font-medium text-foreground">
                      {selectedCustomer.packageName || "-"}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <Store className="size-3 text-primary" />
                      Area / Reseller
                    </p>
                    <p className="truncate font-medium text-foreground">
                      {getAreaResellerLabel(selectedCustomer)}
                    </p>
                  </div>
                  {selectedCustomer.address ? (
                    <div className="min-w-0 sm:col-span-2">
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
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Belum memilih pelanggan existing. Isi data pelanggan baru di
                  bawah; pelanggan akan dibuat setelah tiket DONE.
                </p>
              )}
            </div>
          );
        }

        return (
          <FormField
            key={name}
            label={label}
            htmlFor="customerName"
            required
            hint="Pelanggan baru; data akan disimpan ke master pelanggan setelah tiket DONE."
          >
            <Input
              id="customerName"
              name="customerName"
              value={value}
              onChange={(event) => setValue("customerName", event.target.value)}
              required
              placeholder="Nama pelanggan baru"
            />
          </FormField>
        );
      }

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
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-primary/20 bg-brand-soft/40 p-3 text-xs sm:grid-cols-2">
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
                  Paket
                </p>
                <p className="truncate font-medium text-foreground">
                  {selectedCustomer.packageName || "Belum ada paket"}
                </p>
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Store className="size-3 text-primary" />
                  Area / Reseller
                </p>
                <p className="truncate font-medium text-foreground">
                  {getAreaResellerLabel(selectedCustomer)}
                </p>
              </div>
              {selectedCustomer.address ? (
                <div className="min-w-0 sm:col-span-2">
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

          {selectedCustomer &&
          !selectedCustomer.packageId &&
          !selectedCustomer.packageName &&
          (type === "MAINTENANCE" || type === "TERMINASI") ? (
            <div className="pt-1">
              {renderPackageSelect({
                hint: "Pelanggan belum punya paket. Pilih paket fallback untuk tiket ini.",
              })}
            </div>
          ) : null}
        </div>
      );
    }

    if (name === "customerPhone") {
      if (type === "INSTALASI") {
        return (
          <FormField
            key={name}
            label={label}
            htmlFor={name}
            hint="Nomor pelanggan baru. Otomatis dinormalisasi ke format 628..."
          >
            <Input
              id={name}
              name={name}
              type="tel"
              value={value}
              onChange={(event) => setValue(name, event.target.value)}
              onBlur={() => {
                const normalized = normalizeWhatsappNumber(value);
                if (normalized) {
                  setValue(name, normalized);
                }
              }}
              placeholder="628xxxxxxxxxx"
            />
          </FormField>
        );
      }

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

    if (name === "customerAddress") {
      if (type === "INSTALASI") {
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
              placeholder="Alamat pelanggan baru"
              className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
            />
          </FormField>
        );
      }

      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          className={type === "MAINTENANCE" ? undefined : "sm:col-span-2"}
        >
          <div className="min-h-10 rounded-xl border border-input bg-muted/40 px-3.5 py-2 text-sm text-foreground">
            {value || "Otomatis dari data pelanggan"}
          </div>
        </FormField>
      );
    }

    if (name === "odpType") {
      const options = odpTypes || [];
      const currentValue = values.odpType || "";
      const hasLegacyValue =
        currentValue && !options.some((item) => item.name === currentValue);

      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          hint={
            options.length === 0
              ? "Opsional. Belum ada tipe ODP; tambahkan di menu Tipe ODP."
              : "Opsional. Pilih tipe ODP yang digunakan."
          }
        >
          <select
            id={name}
            name={name}
            value={currentValue}
            onChange={(event) => setValue(name, event.target.value)}
            disabled={submitting || options.length === 0}
            className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
          >
            <option value="">
              {options.length === 0 ? "Belum ada tipe ODP" : "Pilih tipe ODP"}
            </option>
            {hasLegacyValue ? (
              <option value={currentValue}>{currentValue} (data lama)</option>
            ) : null}
            {options.map((item) => (
              <option key={item.id} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </FormField>
      );
    }

    if (name === "realtimeLocation") {
      const hasLocation = Boolean(values.latitude && values.longitude);
      const locationLocked =
        ticket?.status === "DONE" || ticket?.status === "MENUNGGU_VERIFIKASI";

      return (
        <FormField
          key={name}
          label={label}
          hint={
            locationLocked
              ? ticket?.status === "DONE"
                ? "Tiket sudah selesai (DONE). Lokasi GPS tidak dapat diubah lagi."
                : "Tiket sedang menunggu verifikasi Helpdesk. Lokasi tidak dapat diubah sampai verifikasi selesai."
              : "Opsional. Ambil koordinat lokasi dari perangkat. Dapat diisi setelah tiket dibuat selama tiket belum selesai."
          }
        >
          <div className="space-y-1.5">
            <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-input bg-muted/40 px-3.5 py-2 text-xs text-muted-foreground sm:min-h-10">
              <span className="truncate">
                {hasLocation
                  ? `${values.latitude}, ${values.longitude}`
                  : "Belum ada lokasi"}
              </span>
              {hasLocation && !locationLocked ? (
                <button
                  type="button"
                  onClick={() =>
                    setValues((prev) => ({
                      ...prev,
                      latitude: "",
                      longitude: "",
                      mapUrl: "",
                    }))
                  }
                  disabled={submitting}
                  className="shrink-0 text-[11px] font-medium text-danger hover:underline disabled:opacity-50"
                >
                  Hapus
                </button>
              ) : null}
            </div>
            {!locationLocked ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleGetRealtimeLocation}
                disabled={submitting || realtimeLocationLoading}
                className="w-full justify-center"
              >
                {realtimeLocationLoading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="size-3.5" />
                )}
                {realtimeLocationLoading
                  ? "Mengambil lokasi..."
                  : hasLocation
                    ? "Ambil Ulang Lokasi Realtime"
                    : "Ambil Lokasi Realtime"}
              </Button>
            ) : null}
            {realtimeLocationError ? (
              <p className="text-[11px] font-medium text-danger">
                {realtimeLocationError}
              </p>
            ) : null}
          </div>
        </FormField>
      );
    }

    if (name === "layanan") {
      return renderServiceSelect({
        fieldName: "layanan",
        label,
        typeKey: type,
        hint:
          type === "INSTALASI"
            ? "Cari dan pilih jenis layanan Instalasi. Migrasi memungkinkan memilih pelanggan existing."
            : "Cari dan pilih layanan terlebih dahulu, lalu pilih pelanggan.",
        required: true,
        fullWidth: true,
        searchable: true,
        placeholder: "Cari atau pilih layanan...",
        searchPlaceholder: "Ketik nama layanan...",
        emptyText: "Layanan tidak ditemukan.",
      });
    }

    if (name === "kendala") {
      const kendalaOptions = serviceOptionsByType.MAINTENANCE || [];
      const selectedKendala = kendalaOptions.find(
        (item) => item.name === value
      );
      const category = selectedKendala?.category;

      return renderServiceSelect({
        fieldName: "kendala",
        label,
        typeKey: "MAINTENANCE",
        hint: "Cari dan pilih kendala/layanan dari master Layanan.",
        required: true,
        fullWidth: true,
        searchable: true,
        placeholder: "Cari atau pilih kendala...",
        searchPlaceholder: "Ketik nama kendala...",
        emptyText: "Kendala tidak ditemukan.",
        footer: category ? (
          <div className="flex items-center gap-2 pt-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Kategori Gangguan:
            </span>
            <Badge
              variant={
                SERVICE_CATEGORY_BADGE_VARIANTS[category] || "outline"
              }
            >
              {SERVICE_CATEGORY_LABELS[category] || category}
            </Badge>
          </div>
        ) : null,
      });
    }

    if (name === "resellerId") {
      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          hint={
            resellers.length === 0
              ? "Belum ada reseller. Tambahkan di menu Reseller."
              : values.areaId && availableResellers.length === 0
                ? "Belum ada reseller pada area ini."
                : "Pilih reseller pelanggan."
          }
        >
          <select
            id={name}
            name={name}
            value={value}
            onChange={(event) => handleResellerChange(event.target.value)}
            disabled={submitting || availableResellers.length === 0}
            required={resellers.length > 0}
            className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
          >
            <option value="">
              {availableResellers.length === 0
                ? "Belum ada reseller"
                : "Pilih reseller"}
            </option>
            {availableResellers.map((reseller) => {
              const areaCodes = (reseller.areas || [])
                .map((area) => area.code)
                .filter(Boolean);

              return (
                <option key={reseller.id} value={reseller.id}>
                  {reseller.name}
                  {areaCodes.length > 0 ? ` (${areaCodes.join(", ")})` : ""}
                </option>
              );
            })}
          </select>
        </FormField>
      );
    }

    if (name === "areaId") {
      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          hint={
            areas.length === 0
              ? "Belum ada area. Tambahkan di menu Area."
              : selectedReseller
                ? "Pilih area yang dilayani reseller."
                : "Pilih area pelanggan."
          }
        >
          <select
            id={name}
            name={name}
            value={value}
            onChange={(event) => handleAreaChange(event.target.value)}
            disabled={submitting || availableAreas.length === 0}
            required={availableAreas.length > 0}
            className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
          >
            <option value="">
              {availableAreas.length === 0 ? "Belum ada area" : "Pilih area"}
            </option>
            {availableAreas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.code} — {area.name}
              </option>
            ))}
          </select>
        </FormField>
      );
    }

    if (name === "pasang") {
      return (
        <FormField
          key={name}
          label={label}
          hint="Otomatis terisi saat tiket DONE oleh teknisi."
        >
          <div className="flex h-11 items-center rounded-xl border border-input bg-muted/40 px-3.5 text-xs text-muted-foreground sm:h-10">
            {value || "Otomatis saat tiket selesai"}
          </div>
        </FormField>
      );
    }

    if (name === "toPackageId") {
      const normalizedLayanan = String(values.layanan || "")
        .trim()
        .toLowerCase();
      const isPackageChange =
        type === "LAPORAN_KHUSUS" &&
        (normalizedLayanan === "upgrade" || normalizedLayanan === "downgrade");

      if (!isPackageChange) {
        return null;
      }

      const actionLabel =
        normalizedLayanan === "upgrade" ? "Upgrade" : "Downgrade";

      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          required
          hint={`Pilih paket tujuan ${actionLabel} (target berapa Mbps). Paket pada data pelanggan akan berubah otomatis setelah tiket DONE.`}
        >
          <select
            id={name}
            name={name}
            value={value}
            onChange={(event) => setValue(name, event.target.value)}
            required
            disabled={submitting || packages.length === 0}
            className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
          >
            <option value="">
              {packages.length === 0 ? "Belum ada paket" : "Pilih paket tujuan"}
            </option>
            {packages.map((pkg) => {
              const labelText =
                pkg.speedMbps &&
                !String(pkg.name).includes(String(pkg.speedMbps))
                  ? `${pkg.name} (${pkg.speedMbps} Mbps)`
                  : pkg.name;
              return (
                <option key={pkg.id} value={pkg.id}>
                  {labelText}
                </option>
              );
            })}
          </select>
        </FormField>
      );
    }

    if (name === "packageName") {
      if (type === "INSTALASI") {
        return (
          <div key={name}>
            {renderPackageSelect({ required: true })}
          </div>
        );
      }

      if (!values.packageId && !values.packageName) {
        return (
          <div key={name}>
            {renderPackageSelect({
              hint: "Pelanggan belum punya paket. Pilih paket fallback untuk tiket ini.",
            })}
          </div>
        );
      }

      return (
        <FormField
          key={name}
          label={label}
          hint="Otomatis mengikuti paket pelanggan."
        >
          {renderPackageReadOnlyBox()}
        </FormField>
      );
    }

    if (name === "status") {
      const createStatus =
        canAssignAssignee && values.assigneeId ? "PROSES" : "BARU";
      return (
        <FormField
          key={name}
          label={label}
          hint={
            isEdit
              ? "Status tiket saat ini."
              : canAssignAssignee && values.assigneeId
                ? "Tiket langsung berstatus PROSES karena sudah ditugaskan."
                : "Status awal saat tiket diterbitkan."
          }
        >
          <div className="flex h-11 items-center rounded-xl border border-input bg-muted/40 px-3.5 sm:h-10">
            <StatusBadge status={isEdit ? ticket.status : createStatus} />
          </div>
        </FormField>
      );
    }

    if (name === "assigneeId") {
      if (isEdit && canEditAssignee) {
        const roleLabel = (roleName) =>
          roleName === ROLES.NOC
            ? "NOC"
            : roleName === ROLES.TEKNISI
              ? "Teknisi"
              : roleName === ROLES.HELPDESK
                ? "Helpdesk"
                : roleName || "Petugas";
        const optionMap = new Map(
          assignees.map((assignee) => [
            assignee.id,
            {
              name: assignee.name,
              roleName: assignee.roleName,
              email: assignee.email,
            },
          ])
        );
        for (const assignment of ticket?.assignments || []) {
          if (
            assignment.status !== "DIBATALKAN" &&
            !optionMap.has(assignment.technicianId)
          ) {
            optionMap.set(assignment.technicianId, {
              name: assignment.technician?.name || "Petugas",
              roleName: assignment.technician?.roleName || null,
              email: assignment.technician?.email || "",
            });
          }
        }
        const selectedSet = new Set(selectedTechnicianIds);
        const selectedTechnicians = selectedTechnicianIds.map((id) => ({
          id,
          ...(optionMap.get(id) || { name: "Petugas", roleName: null }),
        }));
        const comboboxOptions = assignees
          .filter((assignee) => !selectedSet.has(assignee.id))
          .map((assignee) => ({
            value: assignee.id,
            label: assignee.name,
            sublabel: `${roleLabel(assignee.roleName)}${
              assignee.email ? ` · ${assignee.email}` : ""
            }`,
            meta: roleLabel(assignee.roleName),
            searchText: `${assignee.name} ${assignee.email || ""} ${
              assignee.roleName || ""
            }`,
          }));

        return (
          <FormField
            key={name}
            label={label}
            required
            hint="Koreksi tiket DONE: hapus atau tambahkan petugas pelaksana. Perubahan penugasan tercatat di riwayat dan audit."
            className="sm:col-span-2"
          >
            <div className="space-y-2">
              {selectedTechnicians.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {selectedTechnicians.map((technician) => (
                    <span
                      key={technician.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground"
                    >
                      {technician.name}
                      {technician.roleName
                        ? ` (${roleLabel(technician.roleName)})`
                        : ""}
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTechnicianIds((prev) =>
                            prev.filter((id) => id !== technician.id)
                          )
                        }
                        disabled={submitting}
                        aria-label={`Hapus ${technician.name}`}
                        className="rounded-full p-0.5 text-muted-foreground transition hover:bg-background hover:text-danger disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Belum ada petugas dipilih.
                </p>
              )}
              <SearchableCombobox
                value=""
                onChange={(value) => {
                  if (value && !selectedSet.has(value)) {
                    setSelectedTechnicianIds((prev) => [...prev, value]);
                  }
                }}
                options={comboboxOptions}
                disabled={submitting}
                placeholder="Tambah petugas Teknisi, NOC, atau Helpdesk..."
                searchPlaceholder="Ketik nama, email, atau role..."
                emptyText="Semua petugas sudah dipilih atau tidak ditemukan."
                ariaLabel="Tambah petugas pelaksana"
              />
            </div>
          </FormField>
        );
      }

      if (!isEdit && canAssignAssignee) {
        const roleLabel = (roleName) =>
          roleName === ROLES.NOC
            ? "NOC"
            : roleName === ROLES.TEKNISI
              ? "Teknisi"
              : roleName === ROLES.HELPDESK
                ? "Helpdesk"
                : roleName || "Petugas";
        const comboboxOptions = assignees.map((assignee) => ({
          value: assignee.id,
          label: assignee.name,
          sublabel: `${roleLabel(assignee.roleName)}${
            assignee.email ? ` · ${assignee.email}` : ""
          }`,
          meta: roleLabel(assignee.roleName),
          searchText: `${assignee.name} ${assignee.email || ""} ${
            assignee.roleName || ""
          }`,
        }));

        return (
          <FormField
            key={name}
            label="Ditugaskan ke"
            htmlFor="assigneeId"
            required
            hint="Pilih satu petugas Teknisi, NOC, atau Helpdesk. Tiket langsung berstatus PROSES dan melekat ke petugas yang dipilih."
          >
            <SearchableCombobox
              id="assigneeId"
              value={values.assigneeId || ""}
              onChange={(value) => setValue("assigneeId", value || "")}
              options={comboboxOptions}
              disabled={submitting}
              placeholder="Cari nama Teknisi, NOC, atau Helpdesk..."
              searchPlaceholder="Ketik nama, email, atau role..."
              emptyText="Petugas Teknisi, NOC, atau Helpdesk tidak ditemukan."
              ariaLabel="Ditugaskan ke"
            />
          </FormField>
        );
      }

      const roleLabel = (roleName) =>
        roleName === ROLES.NOC
          ? "NOC"
          : roleName === ROLES.TEKNISI
            ? "Teknisi"
            : roleName === ROLES.HELPDESK
              ? "Helpdesk"
              : roleName || "Petugas";
      const activeAssignments = (ticket?.assignments || []).filter(
        (assignment) => assignment.status !== "DIBATALKAN"
      );
      const assignedNames = activeAssignments
        .map(
          (assignment) =>
            `${assignment.technician?.name || "-"}${
              assignment.technician?.roleName
                ? ` (${roleLabel(assignment.technician.roleName)})`
                : ""
            }`
        )
        .join(", ");
      const displayName = isEdit
        ? assignedNames || "Belum ditugaskan"
        : creatorName || "Otomatis dari akun pembuat tiket";

      return (
        <FormField
          key={name}
          label={label}
          hint={
            isEdit
              ? ticket?.status === "DONE"
                ? "Penugasan teknisi dikelola melalui tombol Tambah Teknisi di halaman Detail Tiket (koreksi tiket DONE)."
                : "Penugasan dikelola melalui Tambah Teknisi atau Handover Ticket."
              : "Otomatis dari akun pembuat tiket."
          }
        >
          <div className="flex h-11 items-center rounded-xl border border-input bg-muted/40 px-3.5 text-xs text-muted-foreground sm:h-10">
            {displayName}
          </div>
        </FormField>
      );
    }

    if (name === "salesName" && type === "INSTALASI") {
      const isNewInstallation =
        String(values.layanan || "").trim().toLowerCase() ===
        "instalasi baru";

      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          required={isNewInstallation}
          hint={
            isNewInstallation
              ? "Wajib diisi untuk Instalasi Baru. Pilih dari daftar sales yang pernah tersimpan atau ketik nama baru; nama akan otomatis tersimpan untuk pilihan berikutnya."
              : "Pilih dari daftar atau ketik nama sales baru."
          }
        >
          <FreeTextCombobox
            id={name}
            name={name}
            value={value}
            onChange={(nextValue) => setValue(name, nextValue)}
            options={salesSuggestions}
            required={isNewInstallation}
            placeholder="Pilih atau ketik nama sales"
            emptyText="Belum ada nama sales tersimpan. Ketik untuk menambah baru."
          />
        </FormField>
      );
    }

    if (name === "salesPartnerId" || name === "executorPartnerId") {
      const isExecutor = name === "executorPartnerId";

      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          hint={
            partners.length === 0
              ? "Belum ada data mitra."
              : isExecutor
                ? "Pilih mitra pelaksana."
                : "Pilih mitra sales."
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
                : isExecutor
                  ? "Tanpa mitra pelaksana"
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
      const isOptionalTerminationNotes =
        type === "TERMINASI" && name === "keterangan";
      const isRequiredPemeliharaan =
        type === "PEMELIHARAAN" &&
        (name === "alamatLengkap" || name === "uraianPekerjaan");
      return (
        <FormField
          key={name}
          label={label}
          htmlFor={name}
          required={isRequiredPemeliharaan}
          hint={isOptionalTerminationNotes ? "Opsional." : undefined}
          className="sm:col-span-2"
        >
          <textarea
            id={name}
            name={name}
            value={value}
            onChange={(event) => setValue(name, event.target.value)}
            required={isRequiredPemeliharaan}
            rows={3}
            placeholder="Dokumentasikan seluruh pekerjaan, material, dan hasil akhir."
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
          />
        </FormField>
      );
    }

    let inputType = "text";
    if (name === "ticketDate") inputType = "date";
    if (name === "mapUrl") inputType = "url";
    if (name === "longitude" || name === "latitude") inputType = "number";

    const isRequiredField =
      (type === "TERMINASI" &&
        (name === "aktivitas" || name === "ticketDate")) ||
      (type === "PEMELIHARAAN" &&
        (name === "lokasi" ||
          name === "namaObjek" ||
          name === "ticketDate"));
    const fieldHint =
      type === "TERMINASI" && name === "lokasiOdp"
        ? "Opsional. Isi lokasi/alamat ODP bila diperlukan."
        : undefined;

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
        required={isRequiredField}
        hint={fieldHint}
      >
        <Input
          id={name}
          name={name}
          type={inputType}
          value={value}
          onChange={(event) => setValue(name, event.target.value)}
          required={isRequiredField}
          aria-required={isRequiredField || undefined}
          {...inputProps}
        />
      </FormField>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current) return;

    if (
      type === "MAINTENANCE" &&
      (serviceOptionsByType.MAINTENANCE || []).length > 0 &&
      !String(values.kendala || "").trim()
    ) {
      setErrorMessage("Kendala wajib dipilih.");
      return;
    }

    if (
      (type === "INSTALASI" || type === "LAPORAN_KHUSUS") &&
      (serviceOptionsByType[type] || []).length > 0 &&
      !String(values.layanan || "").trim()
    ) {
      setErrorMessage("Layanan wajib dipilih.");
      return;
    }

    if (type === "TERMINASI") {
      if (!String(values.aktivitas || "").trim()) {
        setErrorMessage("Aktivitas wajib diisi.");
        return;
      }
      if (!String(values.ticketDate || "").trim()) {
        setErrorMessage("Tanggal wajib diisi.");
        return;
      }
    }

    if (type === "PEMELIHARAAN") {
      const requiredPemeliharaan = [
        ["ticketDate", "Tanggal kegiatan wajib diisi."],
        ["lokasi", "Lokasi/area wajib diisi."],
        ["alamatLengkap", "Alamat lengkap wajib diisi."],
        ["objek", "Objek pemeliharaan wajib dipilih."],
        ["namaObjek", "Nama/ID objek wajib diisi."],
        ["jenisPemeliharaan", "Jenis pemeliharaan wajib dipilih."],
        ["uraianPekerjaan", "Uraian pekerjaan wajib diisi."],
      ];
      for (const [field, message] of requiredPemeliharaan) {
        if (!String(values[field] || "").trim()) {
          setErrorMessage(message);
          return;
        }
      }
    }

    if (
      type !== "INSTALASI" &&
      type !== "TERMINASI" &&
      type !== "PEMELIHARAAN" &&
      !values.customerId
    ) {
      setErrorMessage(
        "Pelanggan wajib dipilih dari database terlebih dahulu."
      );
      return;
    }

    if (!isEdit && canAssignAssignee && !values.assigneeId) {
      setErrorMessage(
        "Pilih petugas Teknisi, NOC, atau Helpdesk pada field Ditugaskan ke terlebih dahulu."
      );
      return;
    }

    if (isEdit && canEditAssignee && selectedTechnicianIds.length === 0) {
      setErrorMessage(
        "Pilih minimal satu petugas Teknisi, NOC, atau Helpdesk pada field Ditugaskan ke."
      );
      return;
    }

    if (
      isEdit &&
      ticket?.status === "DONE" &&
      !String(values.correctionReason || "").trim()
    ) {
      setErrorMessage("Alasan koreksi wajib diisi untuk tiket DONE.");
      return;
    }

    const canSubmitMaterial =
      canUseMaterial &&
      !isNewTermination &&
      !(isEdit && ticket.status === "DONE");

    let materialUsages;
    if (canSubmitMaterial) {
      const preparedMaterial = prepareMaterialRows(
        materialRows,
        materialOptions?.items || []
      );
      if (preparedMaterial.error) {
        setErrorMessage(preparedMaterial.error);
        return;
      }
      materialUsages = preparedMaterial.rows;
    }

    setSubmitting(true);
    submittingRef.current = true;
    setErrorMessage("");

    try {
      const endpoint = isEdit
        ? `/api/tickets/${ticket.id}`
        : "/api/tickets";
      const method = isEdit ? "PUT" : "POST";
      const payloadValues = { ...values };
      if (!isEdit && !canAssignAssignee) {
        delete payloadValues.assigneeId;
      }
      if (isEdit) {
        delete payloadValues.assigneeId;
        if (canEditAssignee) {
          payloadValues.technicianIds = selectedTechnicianIds;
        } else {
          delete payloadValues.technicianIds;
        }
      } else {
        delete payloadValues.technicianIds;
      }
      if (!isEdit && type === "TERMINASI") {
        // GPS dan material dilengkapi setelah tiket dibuat.
        delete payloadValues.latitude;
        delete payloadValues.longitude;
        delete payloadValues.mapUrl;
      }
      if (isEdit || !BROADCAST_OPTION_TYPES.has(type)) {
        delete payloadValues.broadcastEnabled;
      }
      if (isEdit && ticket?.status === "DONE") {
        payloadValues.correctionReason = String(
          payloadValues.correctionReason || ""
        ).trim();
      } else {
        delete payloadValues.correctionReason;
      }
      if (type === "INSTALASI" && payloadValues.customerPhone) {
        payloadValues.customerPhone = normalizeWhatsappNumber(
          payloadValues.customerPhone
        );
      }
      if (type === "LAPORAN_KHUSUS") {
        const normalizedLayanan = String(payloadValues.layanan || "")
          .trim()
          .toLowerCase();
        if (
          normalizedLayanan !== "upgrade" &&
          normalizedLayanan !== "downgrade"
        ) {
          payloadValues.toPackageId = null;
        }
      }

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          ...payloadValues,
          ...(materialUsages !== undefined ? { materialUsages } : {}),
        }),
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

      const successMessage = isEdit
        ? "Tiket berhasil diperbarui."
        : "Tiket berhasil diterbitkan.";

      if (type === "INSTALASI") {
        const savedSalesName = String(values.salesName || "").trim();
        if (savedSalesName) {
          setSalesSuggestions((previous) => {
            const exists = previous.some(
              (item) =>
                item.toLowerCase() === savedSalesName.toLowerCase()
            );
            if (exists) return previous;
            return [...previous, savedSalesName].sort((a, b) =>
              a.localeCompare(b, "id")
            );
          });
        }
      }

      toast.success(successMessage);

      if (onSuccess) {
        onSuccess(payload.data, successMessage);
        return;
      }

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
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card>
        <CardContent className="space-y-5">
          {isEdit ? (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-background/60 p-3 text-xs sm:grid-cols-3">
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

          {isEdit && ticket?.status === "DONE" ? (
            <div className="space-y-2.5 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-3 text-[11px] leading-relaxed text-warning">
              <p>
                <strong>Mode Koreksi Tiket DONE (Tutup Buku).</strong> Perubahan
                data utama akan tercatat di riwayat dan audit log. Material,
                foto, aktivitas, penugasan, status, dan lokasi tetap terkunci.
              </p>
              <div className="space-y-1">
                <label
                  htmlFor="correctionReason"
                  className="block text-xs font-semibold text-foreground"
                >
                  Alasan Koreksi <span className="text-danger">*</span>
                </label>
                <input
                  id="correctionReason"
                  name="correctionReason"
                  type="text"
                  value={values.correctionReason || ""}
                  onChange={(event) =>
                    setValue("correctionReason", event.target.value)
                  }
                  placeholder="Contoh: koreksi kesalahan input data oleh teknisi"
                  disabled={submitting}
                  className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
                />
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
            <div className="mb-3">
              <p className="font-heading text-sm font-semibold text-foreground">
                {isNewTermination
                  ? "Data Utama Tiket Terminasi"
                  : `Formulir ${TICKET_TYPE_LABELS[type]}`}
              </p>
              {isNewTermination ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Isi data utama tiket terlebih dahulu. Lokasi GPS dan
                  penggunaan material dilengkapi setelah tiket dibuat melalui
                  halaman detail tiket selama tiket belum diselesaikan (DONE).
                </p>
              ) : null}
            </div>
            {type === "INSTALASI" ? (
              <div className="mb-3 rounded-xl border border-primary/20 bg-brand-soft/40 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                Data pelanggan baru akan dibuat otomatis setelah tiket
                diselesaikan (DONE) oleh teknisi.
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {TYPE_FIELDS[type].map(renderField)}
            </div>

            {!isEdit && BROADCAST_OPTION_TYPES.has(type) ? (
              <div className="mt-4 rounded-xl border border-border bg-background/60 p-3.5">
                <label
                  htmlFor="broadcastEnabled"
                  className="flex cursor-pointer items-start gap-3"
                >
                  <input
                    id="broadcastEnabled"
                    name="broadcastEnabled"
                    type="checkbox"
                    checked={values.broadcastEnabled !== false}
                    onChange={(event) =>
                      setValue("broadcastEnabled", event.target.checked)
                    }
                    disabled={submitting}
                    className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-foreground">
                      Gunakan Broadcast
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                      Jika dimatikan, notifikasi Telegram untuk event Tiket
                      Baru tetap dikirim, tetapi broadcast WhatsApp tidak
                      dikirim. Notifikasi in-app tetap dibuat.
                    </span>
                  </span>
                </label>
              </div>
            ) : null}

            {canUseMaterial && !isNewTermination ? (
              isEdit && ticket.status === "DONE" ? (
                <div className="mt-4 rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                  Material tiket ini sudah dikurangi saat tiket DONE. Riwayat
                  pemakaian dapat dilihat di halaman detail tiket.
                </div>
              ) : (
                <div className="mt-4">
                  <TicketMaterialUsageSection
                    rows={materialRows}
                    onRowsChange={setMaterialRows}
                    materialOptions={materialOptions}
                    disabled={submitting}
                    title={undefined}
                    description={undefined}
                  />
                </div>
              )
            ) : null}
          </div>

          {EXTRA_FIELDS[type]?.length ? (
            <div className="border-t border-border pt-4">
              <p className="mb-3 font-heading text-sm font-semibold text-foreground">
                Data Tambahan Laporan
              </p>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {EXTRA_FIELDS[type].map(renderField)}
              </div>
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            {onCancel ? (
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                className="justify-center"
              >
                Batal
              </Button>
            ) : (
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
            )}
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
