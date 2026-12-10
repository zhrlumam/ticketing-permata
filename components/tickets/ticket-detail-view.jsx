"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Wrench,
} from "lucide-react";
import { InventoryMutationDialog } from "@/components/inventory/inventory-dialogs";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

function formatDate(value) {
  if (!value) return "-";
  return DATE_FORMATTER.format(new Date(value));
}

function createEmptyMaterialRow() {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    itemId: "",
    locationId: "",
    quantity: "",
    notes: "",
  };
}

function DetailRow({ label, value, className }) {
  const displayValue =
    value === null || value === undefined || value === "" ? "-" : value;

  return (
    <div className={className}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
        {displayValue}
      </dd>
    </div>
  );
}

function MapLink({ href }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="break-all text-primary hover:underline"
    >
      {href}
    </a>
  );
}

function TypeDetail({ ticket }) {
  if (ticket.type === "LAPORAN_KHUSUS") {
    const detail = ticket.specialReport || {};
    return (
      <dl className="grid gap-4 sm:grid-cols-2">
        <DetailRow label="LAYANAN" value={detail.layanan} />
        <DetailRow
          label="PAKET"
          value={ticket.packageName || ticket.servicePackage?.name}
        />
        <DetailRow label="NOC" value={detail.noc} />
        <DetailRow label="HELPDESK" value={detail.cs} />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan}
          className="sm:col-span-2"
        />
        {detail.mapUrl ? (
          <DetailRow
            label="MAP"
            value={<MapLink href={detail.mapUrl} />}
            className="sm:col-span-2"
          />
        ) : null}
      </dl>
    );
  }

  if (ticket.type === "INSTALASI") {
    const detail = ticket.installation || {};
    return (
      <dl className="grid gap-4 sm:grid-cols-2">
        <DetailRow
          label="LAYANAN"
          value={detail.layanan}
          className="sm:col-span-2"
        />
        <DetailRow label="NIK" value={detail.nik} />
        <DetailRow label="PASANG" value={detail.pasang} />
        <DetailRow label="SN MODEM" value={detail.snModem} />
        <DetailRow
          label="SALES"
          value={ticket.salesName || ticket.salesPartner?.name}
        />
        <DetailRow
          label="RESELLER"
          value={
            ticket.customer?.reseller?.name ||
            detail.reseller?.name
          }
        />
        <DetailRow
          label="AREA"
          value={
            ticket.customer?.area
              ? `${ticket.customer.area.code} — ${ticket.customer.area.name}`
              : detail.area
                ? `${detail.area.code} — ${detail.area.name}`
                : null
          }
        />
        <DetailRow
          label="PAKET"
          value={ticket.packageName || ticket.servicePackage?.name}
        />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan}
          className="sm:col-span-2"
        />
        {detail.mapUrl ? (
          <DetailRow
            label="MAP"
            value={<MapLink href={detail.mapUrl} />}
            className="sm:col-span-2"
          />
        ) : null}
      </dl>
    );
  }

  if (ticket.type === "MAINTENANCE") {
    const detail = ticket.maintenance || {};
    return (
      <dl className="grid gap-4 sm:grid-cols-2">
        <DetailRow
          label="KENDALA"
          value={detail.kendala}
          className="sm:col-span-2"
        />
        <DetailRow label="JENIS GANGGUAN" value={detail.jenisGangguan} />
        <DetailRow label="KATEGORI GANGGUAN" value={detail.kategoriGangguan} />
        <DetailRow
          label="RESELLER"
          value={ticket.customer?.reseller?.name}
        />
        <DetailRow label="SN MODEM BARU" value={detail.snModemBaru} />
        <DetailRow label="SN MODEM LAMA" value={detail.snModemLama} />
        <DetailRow label="NOC" value={detail.noc} />
        <DetailRow label="HELPDESK" value={detail.cs} />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan}
          className="sm:col-span-2"
        />
        {detail.mapUrl ? (
          <DetailRow
            label="MAP"
            value={<MapLink href={detail.mapUrl} />}
            className="sm:col-span-2"
          />
        ) : null}
      </dl>
    );
  }

  const detail = ticket.termination || {};
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <DetailRow
        label="AKTIVITAS"
        value={detail.aktivitas}
        className="sm:col-span-2"
      />
      <DetailRow label="LOKASI ODP" value={detail.lokasiOdp} />
      <DetailRow label="TIPE ODP" value={detail.odpType} />
      <DetailRow
        label="LOKASI REALTIME"
        value={
          detail.latitude && detail.longitude
            ? `${detail.latitude}, ${detail.longitude}`
            : null
        }
      />
      <DetailRow label="TEKNISI" value={ticket.createdBy?.name} />
      <DetailRow
        label="TANGGAL"
        value={formatDateTime(ticket.ticketDate)}
      />
      {detail.mapUrl ? (
        <DetailRow
          label="MAP"
          value={<MapLink href={detail.mapUrl} />}
          className="sm:col-span-2"
        />
      ) : null}
      <DetailRow
        label="KETERANGAN"
        value={detail.keterangan}
        className="sm:col-span-2"
      />
      {detail.material ? (
        <DetailRow
          label="CATATAN MATERIAL LAMA"
          value={detail.material}
          className="sm:col-span-2"
        />
      ) : null}
    </dl>
  );
}

export function TicketDetailView({
  ticket,
  currentUserId,
  canTake,
  canComplete,
  canUpdate,
  isTechnician,
  canManageMaterial = false,
  materialOptions = null,
  canMutateInventory = false,
  correctionOptions = null,
}) {
  const router = useRouter();
  const toast = useToast();

  const [confirmAction, setConfirmAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notes, setNotes] = useState(ticket.generalNotes || "");
  const [savingNotes, setSavingNotes] = useState(false);

  // Material state
  const [liveMaterialOptions, setLiveMaterialOptions] = useState(
    () =>
      materialOptions || {
        items: [],
        locations: [],
        balances: [],
      }
  );
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [materialsLoadError, setMaterialsLoadError] = useState("");
  const [draftRows, setDraftRows] = useState(() => [createEmptyMaterialRow()]);
  const [materialSaving, setMaterialSaving] = useState(false);
  const [materialError, setMaterialError] = useState("");
  const [removingUsageId, setRemovingUsageId] = useState(null);
  const [noMaterialConfirmed, setNoMaterialConfirmed] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const materialSearchTimerRef = useRef(null);

  const activeAssignment = ticket.assignments.find(
    (assignment) => assignment.status !== "DIBATALKAN"
  );
  const isAssignedToMe = activeAssignment?.technicianId === currentUserId;

  const canTakeNow = ticket.status === "BARU" && canTake;
  const canCompleteNow =
    ticket.status === "PROSES" && isAssignedToMe && canComplete;
  const canEditNotes =
    ticket.status !== "DONE" &&
    canUpdate &&
    (!isTechnician || isAssignedToMe);
  const canEditThisTicket =
    canUpdate &&
    (!isTechnician || (isAssignedToMe && ticket.status !== "DONE"));

  const refreshMaterialOptions = useCallback(async () => {
    setLoadingMaterials(true);
    setMaterialsLoadError("");
    try {
      const response = await fetch("/api/tickets/material-options");
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setMaterialsLoadError(
          payload.message || "Gagal memuat data material inventaris."
        );
        return;
      }
      setLiveMaterialOptions(payload.data);
    } catch {
      setMaterialsLoadError("Gagal mengambil stok terbaru dari inventaris.");
    } finally {
      setLoadingMaterials(false);
    }
  }, []);

  const handleMaterialSearchChange = useCallback(() => {
    if (materialSearchTimerRef.current) {
      clearTimeout(materialSearchTimerRef.current);
    }
    materialSearchTimerRef.current = setTimeout(() => {
      refreshMaterialOptions();
    }, 300);
  }, [refreshMaterialOptions]);

  useEffect(() => {
    return () => {
      if (materialSearchTimerRef.current) {
        clearTimeout(materialSearchTimerRef.current);
      }
    };
  }, []);

  const materialItems = useMemo(
    () => liveMaterialOptions.items || [],
    [liveMaterialOptions.items]
  );
  const materialLocations = liveMaterialOptions.locations || [];
  const materialBalances = useMemo(
    () => liveMaterialOptions.balances || [],
    [liveMaterialOptions.balances]
  );

  const balanceMap = useMemo(() => {
    const map = new Map();
    for (const b of materialBalances) {
      map.set(`${b.itemId}:${b.locationId}`, Number(b.quantity || 0));
    }
    return map;
  }, [materialBalances]);

  const itemTotalStockMap = useMemo(() => {
    const map = new Map();
    for (const b of materialBalances) {
      const prev = map.get(b.itemId) || 0;
      map.set(b.itemId, prev + Number(b.quantity || 0));
    }
    return map;
  }, [materialBalances]);

  const materialComboboxOptions = useMemo(
    () =>
      materialItems.map((item) => {
        const total = itemTotalStockMap.get(item.id) || 0;
        const formattedTotal = Number.isInteger(total)
          ? String(total)
          : total.toFixed(3).replace(/\.?0+$/, "");
        return {
          value: item.id,
          label: item.code ? `${item.code} — ${item.name}` : item.name,
          sublabel: `${item.categoryName ? `${item.categoryName} · ` : ""}Satuan: ${item.unit}`,
          meta: `Stok: ${formattedTotal} ${item.unit}`,
          searchText: `${item.code || ""} ${item.name} ${item.unit} ${item.categoryName || ""}`,
        };
      }),
    [materialItems, itemTotalStockMap]
  );

  const savedUsageKeys = useMemo(
    () => new Set(ticket.materialUsages.map((u) => `${u.itemId}:${u.locationId}`)),
    [ticket.materialUsages]
  );

  const totalMaterialSummary = useMemo(() => {
    const unitTotals = new Map();
    for (const usage of ticket.materialUsages) {
      const unit = usage.item?.unit || "unit";
      unitTotals.set(unit, (unitTotals.get(unit) || 0) + Number(usage.quantity || 0));
    }
    const parts = [];
    for (const [unit, total] of unitTotals.entries()) {
      const formatted = Number.isInteger(total)
        ? String(total)
        : total.toFixed(3).replace(/\.?0+$/, "");
      parts.push(`${formatted} ${unit}`);
    }
    return {
      count: ticket.materialUsages.length,
      summaryText: parts.join(", "),
    };
  }, [ticket.materialUsages]);

  const hasUnsavedDraftMaterial = useMemo(
    () =>
      canManageMaterial &&
      draftRows.some((r) => r.itemId || r.locationId || r.quantity),
    [canManageMaterial, draftRows]
  );

  function getLocationsForRow(row, rowIndex) {
    const selectedItem = materialItems.find((i) => i.id === row.itemId);
    const unit = selectedItem?.unit || "";
    const otherSelectedKeys = new Set(
      draftRows
        .filter((_, idx) => idx !== rowIndex)
        .filter((r) => r.itemId && r.locationId)
        .map((r) => `${r.itemId}:${r.locationId}`)
    );

    return materialLocations.map((loc) => {
      const stock = row.itemId
        ? balanceMap.get(`${row.itemId}:${loc.id}`) ?? 0
        : 0;
      const comboKey = row.itemId ? `${row.itemId}:${loc.id}` : "";
      const isAlreadySaved = comboKey ? savedUsageKeys.has(comboKey) : false;
      const isDuplicateInDraft = comboKey
        ? otherSelectedKeys.has(comboKey)
        : false;
      const formattedStock = Number.isInteger(stock)
        ? String(stock)
        : stock.toFixed(3).replace(/\.?0+$/, "");

      let meta = `Stok: ${formattedStock}${unit ? ` ${unit}` : ""}`;
      if (isAlreadySaved) meta = "Sudah tercatat";
      else if (isDuplicateInDraft) meta = "Duplikat baris";

      return {
        value: loc.id,
        label: loc.name,
        sublabel: loc.code ? `Kode: ${loc.code}` : undefined,
        meta,
        disabled:
          Boolean(row.itemId) &&
          (stock <= 0 || isAlreadySaved || isDuplicateInDraft),
        searchText: `${loc.name} ${loc.code || ""}`,
      };
    });
  }

  function updateDraftRow(rowIndex, patch) {
    setMaterialError("");
    setDraftRows((prev) =>
      prev.map((row, idx) => (idx === rowIndex ? { ...row, ...patch } : row))
    );
  }

  function handleSelectMaterial(rowIndex, nextItemId) {
    setMaterialError("");
    if (!nextItemId) {
      updateDraftRow(rowIndex, { itemId: "", locationId: "", quantity: "" });
      return;
    }

    const otherSelectedKeys = new Set(
      draftRows
        .filter((_, idx) => idx !== rowIndex)
        .filter((r) => r.itemId && r.locationId)
        .map((r) => `${r.itemId}:${r.locationId}`)
    );

    const availableLocations = materialLocations.filter((loc) => {
      const stock = balanceMap.get(`${nextItemId}:${loc.id}`) ?? 0;
      const key = `${nextItemId}:${loc.id}`;
      return (
        stock > 0 &&
        !savedUsageKeys.has(key) &&
        !otherSelectedKeys.has(key)
      );
    });

    const autoLocationId =
      availableLocations.length === 1 ? availableLocations[0].id : "";

    updateDraftRow(rowIndex, {
      itemId: nextItemId,
      locationId: autoLocationId,
    });
  }

  function handleAddDraftRow() {
    setMaterialError("");
    setNoMaterialConfirmed(false);
    setDraftRows((prev) => [...prev, createEmptyMaterialRow()]);
  }

  function handleRemoveDraftRow(rowIndex) {
    setMaterialError("");
    setDraftRows((prev) => {
      if (prev.length === 1) {
        return [createEmptyMaterialRow()];
      }
      return prev.filter((_, idx) => idx !== rowIndex);
    });
  }

  async function handleSaveMaterials(event) {
    event.preventDefault();
    setMaterialError("");

    const nonEmptyRows = draftRows.filter(
      (r) => r.itemId || r.locationId || r.quantity || r.notes
    );

    if (nonEmptyRows.length === 0) {
      setMaterialError(
        "Pilih minimal satu material, gudang stock, dan jumlah pemakaian."
      );
      return;
    }

    const seenKeys = new Set();
    const payloadItems = [];

    for (let i = 0; i < nonEmptyRows.length; i += 1) {
      const row = nonEmptyRows[i];
      const rowNum = i + 1;

      if (!row.itemId) {
        setMaterialError(`Baris ${rowNum}: Material wajib dipilih.`);
        return;
      }
      if (!row.locationId) {
        setMaterialError(`Baris ${rowNum}: Gudang stock wajib dipilih.`);
        return;
      }

      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        setMaterialError(
          `Baris ${rowNum}: Jumlah pemakaian harus lebih dari 0.`
        );
        return;
      }

      const comboKey = `${row.itemId}:${row.locationId}`;
      if (savedUsageKeys.has(comboKey)) {
        setMaterialError(
          `Baris ${rowNum}: Material dan gudang stock tersebut sudah tercatat di tiket ini.`
        );
        return;
      }
      if (seenKeys.has(comboKey)) {
        setMaterialError(
          `Baris ${rowNum}: Material dan gudang stock duplikat. Gabungkan pada satu baris.`
        );
        return;
      }
      seenKeys.add(comboKey);

      const available = balanceMap.get(comboKey) ?? 0;
      if (qty > available) {
        const itemObj = materialItems.find((m) => m.id === row.itemId);
        setMaterialError(
          `Baris ${rowNum}: Jumlah (${qty}) melebihi stok tersedia (${available} ${itemObj?.unit || ""}).`
        );
        return;
      }

      payloadItems.push({
        itemId: row.itemId,
        locationId: row.locationId,
        quantity: String(row.quantity).trim(),
        notes: row.notes || null,
      });
    }

    setMaterialSaving(true);

    try {
      const response = await fetch(`/api/tickets/${ticket.id}/materials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: payloadItems }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setMaterialError(payload.message || "Gagal mencatat material.");
        return;
      }

      toast.success(
        `${payloadItems.length} pemakaian material berhasil disimpan.`
      );
      setNoMaterialConfirmed(false);
      setDraftRows([createEmptyMaterialRow()]);
      await refreshMaterialOptions();
      router.refresh();
    } catch {
      setMaterialError("Terjadi kesalahan saat menyimpan material.");
    } finally {
      setMaterialSaving(false);
    }
  }

  async function handleAction() {
    if (!confirmAction) return;

    setActionLoading(true);
    setActionError("");

    try {
      const endpoint = confirmAction === "take" ? "take" : "complete";
      const isCompleting = confirmAction === "complete";
      const response = await fetch(`/api/tickets/${ticket.id}/${endpoint}`, {
        method: "POST",
        ...(isCompleting
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                confirmNoMaterial: noMaterialConfirmed,
              }),
            }
          : {}),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setActionError(payload.message || "Aksi gagal diproses.");
        return;
      }

      toast.success(
        confirmAction === "take"
          ? "Tiket berhasil diambil."
          : "Tiket berhasil diselesaikan."
      );
      setConfirmAction(null);
      setNoMaterialConfirmed(false);
      router.refresh();
    } catch {
      setActionError("Terjadi kesalahan saat memproses tiket.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSaveNotes() {
    setSavingNotes(true);

    try {
      const response = await fetch(`/api/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generalNotes: notes }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menyimpan catatan.");
        return;
      }

      toast.success("Catatan pekerjaan disimpan.");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan catatan.");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleRemoveMaterial(usageId) {
    setRemovingUsageId(usageId);

    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/materials/${usageId}`,
        { method: "DELETE" }
      );
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus material.");
        return;
      }

      toast.success("Material berhasil dihapus.");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menghapus material.");
    } finally {
      setRemovingUsageId(null);
    }
  }

  return (
    <div className="space-y-5">
      <Link
        href="/dashboard/tickets"
        className={cn(buttonVariants({ variant: "link", size: "sm" }), "px-0")}
      >
        <ArrowLeft className="size-3.5" />
        Kembali ke Manajemen Tiket
      </Link>

      <PageHeader
        eyebrow="Detail Tiket"
        title={ticket.ticketNumber}
        description={`${ticket.typeLabel} · ${ticket.customerName}`}
        badge={<StatusBadge status={ticket.status} />}
        actions={
          <>
            {canEditThisTicket ? (
              <Link
                href={`/dashboard/tickets/${ticket.id}/edit`}
                className={buttonVariants({
                  variant: "outline",
                  size: "default",
                })}
              >
                <Pencil className="size-4" />
                Edit Tiket
              </Link>
            ) : null}
            {canTakeNow ? (
              <Button
                type="button"
                onClick={() => {
                  setActionError("");
                  setConfirmAction("take");
                }}
              >
                <Wrench className="size-4" />
                Ambil Tiket
              </Button>
            ) : null}
            {canCompleteNow ? (
              <Button
                type="button"
                onClick={() => {
                  if (hasUnsavedDraftMaterial) {
                    toast.error(
                      "Simpan atau hapus baris material yang belum disimpan terlebih dahulu."
                    );
                    return;
                  }
                  setActionError("");
                  setConfirmAction("complete");
                }}
              >
                <CheckCircle2 className="size-4" />
                Selesaikan Tiket
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {ticket.type !== "TERMINASI" ? (
            <Card>
              <CardHeader>
                <CardTitle>Informasi Pelanggan</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <DetailRow label="NAMA" value={ticket.customerName} />
                  <DetailRow
                    label="TLP / WHATSAPP"
                    value={ticket.customerPhone}
                  />
                  <DetailRow
                    label="ALAMAT"
                    value={ticket.customerAddress}
                    className="sm:col-span-2"
                  />
                  {ticket.type === "LAPORAN_KHUSUS" ? (
                    <DetailRow
                      label="LAYANAN"
                      value={ticket.specialReport?.layanan || "-"}
                    />
                  ) : null}
                  <DetailRow
                    label="PAKET INTERNET"
                    value={
                      ticket.packageName || ticket.servicePackage?.name
                        ? `${ticket.packageName || ticket.servicePackage?.name}${ticket.servicePackage?.speedMbps ? ` (${ticket.servicePackage.speedMbps} Mbps)` : ""}`
                        : "-"
                    }
                  />
                  {ticket.customer?.mapUrl ? (
                    <DetailRow
                      label="MAP"
                      value={<MapLink href={ticket.customer.mapUrl} />}
                      className="sm:col-span-2"
                    />
                  ) : null}
                </dl>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Detail {ticket.typeLabel}</CardTitle>
                <Badge variant="secondary">{ticket.typeLabel}</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <TypeDetail ticket={ticket} />
            </CardContent>
          </Card>

          {(ticket.materialUsages.length > 0 ||
            canManageMaterial ||
            canMutateInventory) && (
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <div>
                  <CardTitle>Transaksi Penggunaan Material</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {ticket.status === "DONE"
                      ? "Stok telah dikurangi dan tercatat pada riwayat transaksi inventaris."
                      : "Pengisian material belum mengurangi stok. Stok baru dikurangi saat tiket berubah menjadi DONE."}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">
                    {totalMaterialSummary.count} material
                    {totalMaterialSummary.summaryText
                      ? ` · ${totalMaterialSummary.summaryText}`
                      : ""}
                  </Badge>
                  {canManageMaterial ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={refreshMaterialOptions}
                      disabled={loadingMaterials}
                      title="Segarkan stok inventaris"
                      aria-label="Segarkan stok inventaris"
                    >
                      <RefreshCw
                        className={cn(
                          "size-3.5",
                          loadingMaterials && "animate-spin"
                        )}
                      />
                    </Button>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {ticket.materialUsages.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-muted/25 px-4 py-3 text-xs text-muted-foreground">
                    Belum ada material yang dicatat pada tiket ini. Tambahkan
                    material dari inventaris di bawah ini atau konfirmasi{" "}
                    <strong>Tidak Menggunakan Material</strong>.
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-border">
                    <ul className="divide-y divide-border">
                      {ticket.materialUsages.map((usage) => (
                        <li
                          key={usage.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {usage.item?.code ? (
                                <span className="font-stat mr-1.5 text-primary">
                                  {usage.item.code}
                                </span>
                              ) : null}
                              {usage.item?.name || "Material"}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Gudang: {usage.location?.name || "-"}
                              {usage.notes ? ` · ${usage.notes}` : ""}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5">
                            <div className="text-right">
                              <p className="font-stat text-xs font-semibold text-foreground">
                                {usage.quantity} {usage.item?.unit || ""}
                              </p>
                              <Badge
                                variant={
                                  usage.deductedAt ? "success" : "warning"
                                }
                                className="mt-0.5 text-[10px]"
                              >
                                {usage.deductedAt
                                  ? "Sudah dikurangi"
                                  : "Belum dikurangi"}
                              </Badge>
                            </div>
                            {canManageMaterial && !usage.deductedAt ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label="Hapus material"
                                className="text-danger hover:bg-danger-soft"
                                disabled={removingUsageId === usage.id}
                                onClick={() => handleRemoveMaterial(usage.id)}
                              >
                                {removingUsageId === usage.id ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="size-3.5" />
                                )}
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2.5 text-xs">
                      <span className="font-medium text-muted-foreground">
                        Total Material Digunakan
                      </span>
                      <span className="font-stat font-semibold text-foreground">
                        {totalMaterialSummary.count} item (
                        {totalMaterialSummary.summaryText})
                      </span>
                    </div>
                  </div>
                )}

                {canManageMaterial ? (
                  <form
                    onSubmit={handleSaveMaterials}
                    className="space-y-3 border-t border-border pt-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-heading text-xs font-semibold uppercase tracking-wide text-foreground">
                        Pilih Material dari Inventaris
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddDraftRow}
                        disabled={materialItems.length === 0}
                      >
                        <Plus className="size-3.5" />
                        + Tambah Material
                      </Button>
                    </div>

                    {materialsLoadError ? (
                      <div className="rounded-xl border border-red-200 bg-danger-soft px-3 py-2 text-xs text-danger">
                        {materialsLoadError}
                      </div>
                    ) : null}

                    {materialItems.length === 0 ||
                    materialLocations.length === 0 ? (
                      <div className="rounded-xl border border-amber-200 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
                        Data material atau gudang stock di Menu Material belum
                        tersedia. Anda dapat menggunakan konfirmasi{" "}
                        <strong>Tidak Menggunakan Material</strong> saat
                        menyelesaikan tiket.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {draftRows.map((row, index) => {
                          const selectedItem = materialItems.find(
                            (m) => m.id === row.itemId
                          );
                          const locationOptions = getLocationsForRow(
                            row,
                            index
                          );
                          const selectedStock =
                            row.itemId && row.locationId
                              ? balanceMap.get(
                                  `${row.itemId}:${row.locationId}`
                                ) ?? 0
                              : null;

                          return (
                            <div
                              key={row.key}
                              className="space-y-3 rounded-xl border border-border bg-background/50 p-3.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                  <Package className="size-3.5 text-primary" />
                                  Material #{index + 1}
                                </span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  className="text-danger hover:bg-danger-soft"
                                  onClick={() => handleRemoveDraftRow(index)}
                                  aria-label={`Hapus baris material ${index + 1}`}
                                >
                                  <Trash2 className="size-3.5" />
                                  Hapus
                                </Button>
                              </div>

                              <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                  <label className="block text-xs font-semibold text-foreground">
                                    Material (Nama / Kode)
                                  </label>
                                  <SearchableCombobox
                                    value={row.itemId}
                                    onChange={(val) =>
                                      handleSelectMaterial(index, val)
                                    }
                                    onSearchChange={handleMaterialSearchChange}
                                    options={materialComboboxOptions}
                                    loading={loadingMaterials}
                                    placeholder="Cari nama atau kode material..."
                                    searchPlaceholder="Ketik nama atau kode material..."
                                    emptyText="Material tidak ditemukan."
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="block text-xs font-semibold text-foreground">
                                    Gudang Sumber Stok
                                  </label>
                                  <SearchableCombobox
                                    value={row.locationId}
                                    onChange={(val) =>
                                      updateDraftRow(index, { locationId: val })
                                    }
                                    options={locationOptions}
                                    disabled={!row.itemId}
                                    placeholder={
                                      row.itemId
                                        ? "Pilih gudang stock..."
                                        : "Pilih material dulu"
                                    }
                                    searchPlaceholder="Cari nama gudang stock..."
                                    emptyText="Gudang stock tidak ditemukan."
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="block text-xs font-semibold text-foreground">
                                    Jumlah Pemakaian
                                    {selectedItem
                                      ? ` (${selectedItem.unit})`
                                      : ""}
                                  </label>
                                  <input
                                    type="number"
                                    min="0.001"
                                    step="0.001"
                                    value={row.quantity}
                                    onChange={(e) =>
                                      updateDraftRow(index, {
                                        quantity: e.target.value,
                                      })
                                    }
                                    placeholder="0"
                                    className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="block text-xs font-semibold text-foreground">
                                    Catatan (Opsional)
                                  </label>
                                  <input
                                    type="text"
                                    value={row.notes}
                                    onChange={(e) =>
                                      updateDraftRow(index, {
                                        notes: e.target.value,
                                      })
                                    }
                                    placeholder="Contoh: Tarikan tiang ke rumah"
                                    className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                                  />
                                </div>
                              </div>

                              {selectedItem ? (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-1.5 text-[11px]">
                                  <span className="text-muted-foreground">
                                    Satuan:{" "}
                                    <strong className="text-foreground">
                                      {selectedItem.unit}
                                    </strong>
                                  </span>
                                  <span
                                    className={cn(
                                      "font-semibold",
                                      selectedStock !== null &&
                                        Number(row.quantity || 0) >
                                          selectedStock
                                        ? "text-danger"
                                        : "text-foreground"
                                    )}
                                  >
                                    {row.locationId
                                      ? `Stok tersedia di lokasi: ${selectedStock} ${selectedItem.unit}`
                                      : `Total stok semua lokasi: ${itemTotalStockMap.get(selectedItem.id) || 0} ${selectedItem.unit}`}
                                  </span>
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {materialError ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-red-200 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{materialError}</span>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {ticket.materialUsages.length === 0 ? (
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs">
                          <input
                            type="checkbox"
                            checked={noMaterialConfirmed}
                            onChange={(event) =>
                              setNoMaterialConfirmed(event.target.checked)
                            }
                            className="size-4 accent-[var(--brand)]"
                          />
                          <span className="font-medium text-foreground">
                            Tidak Menggunakan Material
                          </span>
                        </label>
                      ) : (
                        <span />
                      )}

                      {materialItems.length > 0 &&
                      materialLocations.length > 0 ? (
                        <Button
                          type="submit"
                          size="sm"
                          disabled={materialSaving}
                        >
                          {materialSaving ? (
                            <>
                              <Loader2 className="size-3.5 animate-spin" />
                              Menyimpan...
                            </>
                          ) : (
                            <>
                              <Plus className="size-3.5" />
                              Simpan Material
                            </>
                          )}
                        </Button>
                      ) : null}
                    </div>
                  </form>
                ) : null}

                {ticket.status === "DONE" && canMutateInventory ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <p className="text-xs text-muted-foreground">
                      Tiket sudah DONE. Koreksi stok wajib melalui transaksi
                      penyesuaian atau pembalikan tercatat.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCorrectionOpen(true)}
                    >
                      <ArrowLeftRight className="size-3.5" />
                      Koreksi / Pembalikan Stok
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Catatan Pekerjaan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {canEditNotes ? (
                <>
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={4}
                    placeholder="Tulis progres atau keterangan pekerjaan..."
                    className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveNotes}
                      disabled={savingNotes}
                    >
                      {savingNotes ? "Menyimpan..." : "Simpan Catatan"}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="whitespace-pre-line text-sm text-muted-foreground">
                  {ticket.generalNotes || "Belum ada catatan pekerjaan."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Aktivitas Tiket</CardTitle>
            </CardHeader>
            <CardContent className="p-0 sm:p-0">
              {ticket.activities.length === 0 ? (
                <EmptyState icon={Clock} title="Belum ada aktivitas" />
              ) : (
                <ul className="divide-y divide-border">
                  {ticket.activities.map((activity) => (
                    <li key={activity.id} className="px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {activity.action}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTime(activity.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {activity.actor?.name || "Sistem"}
                        {activity.description
                          ? ` · ${activity.description}`
                          : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Status &amp; Pelaksana</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3.5">
                <DetailRow
                  label="STATUS"
                  value={<StatusBadge status={ticket.status} />}
                />
                <DetailRow
                  label="PERIODE"
                  value={ticket.periodLabel || ticket.periodKey}
                />
                <DetailRow label="TGL" value={formatDate(ticket.ticketDate)} />
                <DetailRow
                  label="TEKNISI"
                  value={activeAssignment?.technician?.name || "Belum diambil"}
                />
                <DetailRow
                  label="DIAMBIL"
                  value={formatDateTime(activeAssignment?.acceptedAt)}
                />
                <DetailRow
                  label="SELESAI"
                  value={formatDateTime(activeAssignment?.completedAt)}
                />
                <DetailRow
                  label="DIBUAT OLEH"
                  value={ticket.createdBy?.name || "-"}
                />
                <DetailRow
                  label="DIBUAT"
                  value={formatDateTime(ticket.createdAt)}
                />
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmAction === "take"}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title="Ambil Tiket Ini?"
        description={`${ticket.ticketNumber} · ${ticket.customerName}. Tiket akan berstatus PROSES dan tercatat atas nama Anda.`}
        confirmLabel="Ambil Tiket"
        variant="default"
        loading={actionLoading}
        errorMessage={actionError}
        onConfirm={handleAction}
      />

      <ConfirmDialog
        open={confirmAction === "complete"}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title="Selesaikan Tiket Ini?"
        description={
          ticket.materialUsages.length === 0
            ? "Tiket belum memiliki pemakaian material. Centang konfirmasi Tidak Menggunakan Material untuk melanjutkan."
            : "Pastikan pekerjaan dan pemakaian material sudah benar. Status tiket akan menjadi DONE dan stok material terkait akan dikurangi."
        }
        confirmLabel="Selesaikan Tiket"
        variant="default"
        loading={actionLoading}
        errorMessage={actionError}
        confirmDisabled={
          ticket.materialUsages.length === 0 && !noMaterialConfirmed
        }
        onConfirm={handleAction}
      >
        {ticket.materialUsages.length === 0 ? (
          <label className="mt-3 flex items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3 text-xs">
            <input
              type="checkbox"
              checked={noMaterialConfirmed}
              onChange={(event) =>
                setNoMaterialConfirmed(event.target.checked)
              }
              className="mt-0.5 size-4 accent-[var(--brand)]"
            />
            <span>
              <strong className="block text-foreground">
                Tidak Menggunakan Material
              </strong>
              <span className="text-muted-foreground">
                Saya mengonfirmasi pekerjaan tiket ini diselesaikan tanpa
                pemakaian material.
              </span>
            </span>
          </label>
        ) : null}
      </ConfirmDialog>

      {canMutateInventory && correctionOptions ? (
        <InventoryMutationDialog
          open={correctionOpen}
          onOpenChange={setCorrectionOpen}
          items={correctionOptions.items}
          locations={correctionOptions.locations}
          balances={correctionOptions.balances}
          doneTickets={correctionOptions.doneTickets}
          initialType="PENYESUAIAN_MASUK"
          initialTicketId={ticket.id}
          onSuccess={(_trx, msg) => {
            toast.success(msg);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
