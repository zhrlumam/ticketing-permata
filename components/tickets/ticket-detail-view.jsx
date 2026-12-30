"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Pencil,
  MapPin,
  MessageCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Undo2,
  UserPlus,
  X,
} from "lucide-react";
import { InventoryMutationDialog } from "@/components/inventory/inventory-dialogs";
import { AddTechnicianDialog } from "@/components/tickets/add-technician-dialog";
import { HandoverTicketDialog } from "@/components/tickets/handover-ticket-dialog";
import { TicketEvidenceCamera } from "@/components/tickets/ticket-evidence-camera";
import { TicketWorkActivities } from "@/components/tickets/ticket-work-activities";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { CancelTicketDialog } from "@/components/tickets/cancel-ticket-dialog";
import { PendingTicketDialog } from "@/components/tickets/pending-ticket-dialog";
import { CopyTextButton } from "@/components/customers/copy-text-button";
import { CustomerHousePhoto } from "@/components/customers/customer-house-photo";
import { PageHeader } from "@/components/shared/page-header";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { SerialScanInput } from "@/components/shared/serial-scan-input";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import {
  SERVICE_CATEGORY_BADGE_VARIANTS,
  SERVICE_CATEGORY_LABELS,
} from "@/lib/service-item-constants";
import {
  PEMELIHARAAN_JOB_TYPE_LABELS,
  PEMELIHARAAN_OBJECT_LABELS,
  PEMELIHARAAN_PRIORITY_LABELS,
  TICKET_ACTIVITY_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_EVIDENCE_CATEGORIES,
  TICKET_EVIDENCE_CATEGORY_LABELS,
  getAllowedTicketEvidenceCategories,
  getRequiredTicketEvidenceCategories,
} from "@/lib/ticket-constants";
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

function createEmptyMaterialRow(source = "GUDANG_KANTOR") {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    source,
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

function CopyableValue({ value, label, successMessage, className }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <span className={cn("inline-flex items-start gap-1.5", className)}>
      <span className="break-words leading-5">{value}</span>
      <CopyTextButton
        value={String(value)}
        label={label}
        successMessage={successMessage}
      />
    </span>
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

function getAssignedNamesByRole(ticket, roleName) {
  const names = (ticket.assignments || [])
    .filter(
      (assignment) =>
        assignment.status !== "DIBATALKAN" &&
        assignment.technician?.roleName === roleName &&
        assignment.technician?.name
    )
    .map((assignment) => assignment.technician.name);
  return names.length > 0 ? [...new Set(names)].join(", ") : null;
}

function getPackageLabel(ticket) {
  const name = ticket.packageName || ticket.servicePackage?.name;
  if (!name) return null;
  const speed = ticket.servicePackage?.speedMbps;
  return speed && !String(name).includes(String(speed))
    ? `${name} (${speed} Mbps)`
    : name;
}

function getHelpdeskDetailValue(ticket, storedValue) {
  return (
    storedValue ||
    getAssignedNamesByRole(ticket, "HELPDESK") ||
    ticket.createdBy?.name ||
    null
  );
}

function TypeDetail({ ticket }) {
  if (ticket.type === "LAPORAN_KHUSUS") {
    const detail = ticket.specialReport || {};
    const technicianValue = getAssignedNamesByRole(ticket, "TEKNISI");
    const nocValue =
      detail.noc ||
      getAssignedNamesByRole(ticket, "NOC");
    const csValue = getHelpdeskDetailValue(ticket, detail.cs);
    const normalizedLayanan = String(detail.layanan || "")
      .trim()
      .toLowerCase();
    const isPackageChange =
      normalizedLayanan === "upgrade" || normalizedLayanan === "downgrade";
    const toPackageLabel = detail.toPackageName
      ? `${detail.toPackageName}${detail.toPackage?.speedMbps ? ` (${detail.toPackage.speedMbps} Mbps)` : ""}`
      : detail.toPackage?.name;
    return (
      <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <DetailRow label="LAYANAN" value={detail.layanan} />
        {!isPackageChange ? (
          <DetailRow label="PAKET" value={getPackageLabel(ticket)} />
        ) : null}
        {isPackageChange ? (
          <>
            <DetailRow
              label="PAKET AWAL"
              value={
                detail.fromPackageName ||
                detail.fromPackage?.name ||
                ticket.packageName ||
                ticket.servicePackage?.name
              }
            />
            <DetailRow label="PAKET TUJUAN" value={toPackageLabel} />
            <DetailRow
              label="PERUBAHAN PAKET"
              value={
                detail.packageChangedAt
                  ? `Sudah diterapkan pada ${formatDateTime(detail.packageChangedAt)}${detail.packageChangedBy?.name ? ` oleh ${detail.packageChangedBy.name}` : ""}`
                  : "Belum diterapkan (berlaku setelah tiket DONE)"
              }
              className="sm:col-span-2"
            />
          </>
        ) : null}
        <DetailRow label="TEKNISI" value={technicianValue} />
        <DetailRow label="NOC" value={nocValue} />
        <DetailRow label="HELPDESK" value={csValue} />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan || ticket.generalNotes || ticket.noMaterialNote}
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
    const customerName = ticket.customerName || ticket.customer?.name || "";
    const customerPhone = ticket.customerPhone || ticket.customer?.phone || "";
    const customerAddress =
      ticket.customerAddress || ticket.customer?.address || "";
    const customerNik = detail.nik || ticket.customer?.nik || "";
    return (
      <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <DetailRow label="LAYANAN" value={detail.layanan} />
        <DetailRow
          label="NIK"
          value={
            <CopyableValue
              value={customerNik}
              label="Salin NIK pelanggan"
              successMessage="NIK pelanggan disalin."
              className="tabular-nums"
            />
          }
        />
        <DetailRow
          label="NAMA PELANGGAN"
          value={
            <CopyableValue
              value={customerName}
              label="Salin nama pelanggan"
              successMessage="Nama pelanggan disalin."
            />
          }
        />
        <DetailRow
          label="TLP / WHATSAPP"
          value={
            <CopyableValue
              value={customerPhone}
              label="Salin nomor pelanggan"
              successMessage="Nomor pelanggan disalin."
              className="tabular-nums"
            />
          }
        />
        <DetailRow
          label="ALAMAT"
          value={
            <CopyableValue
              value={customerAddress}
              label="Salin alamat pelanggan"
              successMessage="Alamat pelanggan disalin."
            />
          }
        />
        <DetailRow label="PAKET" value={getPackageLabel(ticket)} />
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
          label="TEKNISI"
          value={getAssignedNamesByRole(ticket, "TEKNISI")}
        />
        <DetailRow
          label="NOC"
          value={getAssignedNamesByRole(ticket, "NOC")}
        />
        <DetailRow
          label="HELPDESK"
          value={getHelpdeskDetailValue(ticket)}
        />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan || ticket.generalNotes || ticket.noMaterialNote}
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
    const technicianValue = getAssignedNamesByRole(ticket, "TEKNISI");
    const nocValue =
      detail.noc ||
      getAssignedNamesByRole(ticket, "NOC");
    const csValue = getHelpdeskDetailValue(ticket, detail.cs);
    return (
      <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <DetailRow
          label="KENDALA"
          value={detail.kendala}
          className="sm:col-span-2"
        />
        <DetailRow label="JENIS GANGGUAN" value={detail.jenisGangguan} />
        <DetailRow
          label="KATEGORI GANGGUAN"
          value={
            detail.kategoriGangguan ? (
              <Badge
                variant={
                  SERVICE_CATEGORY_BADGE_VARIANTS[detail.kategoriGangguan] ||
                  "outline"
                }
              >
                {SERVICE_CATEGORY_LABELS[detail.kategoriGangguan] ||
                  detail.kategoriGangguan}
              </Badge>
            ) : null
          }
        />
        <DetailRow
          label="RESELLER"
          value={ticket.customer?.reseller?.name}
        />
        <DetailRow
          label="PAKET"
          value={getPackageLabel(ticket)}
        />
        <DetailRow label="TEKNISI" value={technicianValue} />
        <DetailRow label="NOC" value={nocValue} />
        <DetailRow label="HELPDESK" value={csValue} />
        <DetailRow label="SN MODEM LAMA" value={detail.snModemLama} />
        <DetailRow label="SN MODEM BARU" value={detail.snModemBaru} />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan || ticket.generalNotes || ticket.noMaterialNote}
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

  if (ticket.type === "PEMELIHARAAN") {
    const detail = ticket.pemeliharaan || {};
    const hasLocation =
      (detail.latitude ?? ticket.completionLatitude) != null &&
      (detail.longitude ?? ticket.completionLongitude) != null;
    const mapUrl =
      (detail.latitude != null && detail.longitude != null
        ? `https://maps.google.com/?q=${detail.latitude},${detail.longitude}`
        : ticket.completionLatitude != null && ticket.completionLongitude != null
          ? `https://maps.google.com/?q=${ticket.completionLatitude},${ticket.completionLongitude}`
          : null);
    const priority = detail.prioritas || "NORMAL";
    return (
      <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <DetailRow
          label="TANGGAL KEGIATAN"
          value={formatDateTime(ticket.createdAt || ticket.ticketDate)}
        />
        <DetailRow
          label="PRIORITAS"
          value={
            <Badge
              variant={
                priority === "MENDESAK"
                  ? "destructive"
                  : priority === "TINGGI"
                    ? "warning"
                    : "secondary"
              }
            >
              {PEMELIHARAAN_PRIORITY_LABELS[priority] || priority}
            </Badge>
          }
        />
        <DetailRow label="LOKASI / AREA" value={detail.lokasi} />
        <DetailRow label="ALAMAT LENGKAP" value={detail.alamatLengkap} />
        <DetailRow
          label="OBJEK"
          value={
            detail.objekLabel ||
            PEMELIHARAAN_OBJECT_LABELS[detail.objek] ||
            detail.objek ||
            null
          }
        />
        <DetailRow label="NAMA / ID OBJEK" value={detail.namaObjek} />
        <DetailRow
          label="KETERANGAN OBJEK"
          value={detail.keteranganObjek}
          className="sm:col-span-2"
        />
        <DetailRow
          label="JENIS PEMELIHARAAN"
          value={
            PEMELIHARAAN_JOB_TYPE_LABELS[detail.jenisPemeliharaan] ||
            detail.jenisPemeliharaan ||
            null
          }
        />
        <DetailRow
          label="TEKNISI PELAKSANA"
          value={getAssignedNamesByRole(ticket, "TEKNISI")}
        />
        <DetailRow label="DIBUAT OLEH" value={ticket.createdBy?.name} />
        <DetailRow
          label="URAIAN PEKERJAAN"
          value={detail.uraianPekerjaan}
          className="sm:col-span-2"
        />
        <DetailRow
          label="KONDISI AWAL OBJEK"
          value={detail.kondisiAwal}
          className="sm:col-span-2"
        />
        <DetailRow
          label="KETERANGAN TAMBAHAN"
          value={detail.keteranganTambahan || ticket.generalNotes}
          className="sm:col-span-2"
        />
        <DetailRow
          label="CATATAN HASIL PEKERJAAN"
          value={detail.catatanHasil}
          className="sm:col-span-2"
        />
        {detail.mapUrl ? (
          <DetailRow
            label="MAP"
            value={<MapLink href={detail.mapUrl} />}
            className="sm:col-span-2"
          />
        ) : null}
        {hasLocation ? (
          <DetailRow
            label="KOORDINAT GPS"
            value={
              detail.latitude != null && detail.longitude != null
                ? `${detail.latitude}, ${detail.longitude}`
                : mapUrl ? (
                  <MapLink href={mapUrl} />
                ) : (
                  `${detail.latitude ?? ticket.completionLatitude}, ${detail.longitude ?? ticket.completionLongitude}`
                )
            }
            className="sm:col-span-2"
          />
        ) : null}
      </dl>
    );
  }

  const detail = ticket.termination || {};
  const hasRealtimeLocation =
    (detail.latitude ?? ticket.completionLatitude) != null &&
    (detail.longitude ?? ticket.completionLongitude) != null;
  return (
    <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
      <DetailRow
        label="AKTIVITAS / JALUR"
        value={detail.aktivitas}
        className="sm:col-span-2"
      />
      <DetailRow label="TIPE ODP" value={detail.odpType} />
      <DetailRow label="LOKASI ODP" value={detail.lokasiOdp} />
      <DetailRow
        label="TEKNISI"
        value={getAssignedNamesByRole(ticket, "TEKNISI") || ticket.createdBy?.name}
      />
      <DetailRow
        label="TANGGAL"
        value={formatDateTime(ticket.ticketDate)}
      />
      {detail.mapUrl && !hasRealtimeLocation ? (
        <DetailRow
          label="MAP"
          value={<MapLink href={detail.mapUrl} />}
        />
      ) : null}
      <DetailRow
        label="KETERANGAN"
        value={detail.keterangan || ticket.generalNotes || ticket.noMaterialNote}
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

function getTicketIssueSummary(ticket) {
  if (ticket.type === "MAINTENANCE") {
    return (
      ticket.maintenance?.kendala ||
      ticket.maintenance?.jenisGangguan ||
      "gangguan jaringan"
    );
  }
  if (ticket.type === "INSTALASI") {
    return "pemasangan baru";
  }
  if (ticket.type === "LAPORAN_KHUSUS") {
    return (
      ticket.specialReport?.layanan ||
      ticket.specialReport?.kendala ||
      ticket.specialReport?.kategori ||
      "laporan khusus"
    );
  }
  if (ticket.type === "PEMELIHARAAN") {
    return (
      ticket.pemeliharaan?.namaObjek ||
      ticket.pemeliharaan?.uraianPekerjaan ||
      "pemeliharaan infrastruktur"
    );
  }
  return TICKET_TYPE_LABELS[ticket.type] || "penanganan tiket";
}

function toTitleCase(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getTicketActionText(type) {
  if (type === "LAPORAN_KHUSUS") return "tindak lanjut laporan khusus";
  if (type === "MAINTENANCE") return "penanganan gangguan";
  if (type === "INSTALASI") return "proses instalasi baru";
  return "tindak lanjut tiket";
}

function getJakartaHour(date = new Date()) {
  const hourPart = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Jakarta",
  })
    .formatToParts(date)
    .find((part) => part.type === "hour");

  return Number(hourPart?.value ?? 0);
}

function getTimeGreeting(date = new Date()) {
  const hour = getJakartaHour(date);

  if (hour >= 4 && hour < 11) return "pagi";
  if (hour >= 11 && hour < 15) return "siang";
  if (hour >= 15 && hour < 18) return "sore";
  return "malam";
}

function buildTechnicianOnTheWayWaHref(ticket) {
  const digits = String(ticket.customerPhone || "").replace(/\D/g, "");
  if (!digits) return null;
  const normalized = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62")
      ? digits
      : `62${digits}`;
  const actionText = getTicketActionText(ticket.type);
  const issueText = toTitleCase(getTicketIssueSummary(ticket));
  const customerName = toTitleCase(ticket.customerName || "Pelanggan");
  const address = ticket.customerAddress ? toTitleCase(ticket.customerAddress) : "-";
  const rawDate = ticket.ticketDate || ticket.createdAt;
  const reportDate = rawDate
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date(rawDate))
    : "-";

  const message = [
    `Selamat ${getTimeGreeting()}, Kak ${customerName},`,
    "",
    `Kami dari tim teknisi Permata Fiber menginformasikan bahwa saat ini kami sedang menuju lokasi untuk ${actionText}.`,
    "",
    `Kode tiket: ${ticket.ticketNumber || "-"}`,
    `Alamat: ${address}`,
    `Layanan/Kendala: ${issueText}`,
    `Tanggal laporan: ${reportDate}`,
    "",
    "Mohon konfirmasinya, apakah saat ini ada orang di rumah yang dapat menerima kedatangan kami?",
    "",
    "Terima kasih atas kerja samanya, Kak.",
    "",
    "Tim Teknisi Permata Fiber",
  ].join("\n");

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function TicketDetailView({
  ticket,
  currentUserId,
  currentUserRoleName = "",
  canComplete,
  canVerify = false,
  canUpdate,
  canEditTicket = false,
  canCorrectClosed = false,
  isTechnician,
  canManageMaterial = false,
  canCorrectMaterial = false,
  canCaptureEvidence = false,
  canSaveLocation = false,
  canAssignTechnicians = false,
  canHandover = false,
  canPending = false,
  canResume = false,
  isSuperAdmin = false,
  materialOptions = null,
  canMutateInventory = false,
  correctionOptions = null,
}) {
  const router = useRouter();
  const toast = useToast();

  const [confirmAction, setConfirmAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [verificationRejectReason, setVerificationRejectReason] = useState("");
  const [notes, setNotes] = useState(
    ticket.generalNotes || ticket.noMaterialNote || ""
  );
  const [workNotesHighlighted, setWorkNotesHighlighted] = useState(false);
  const [locating, setLocating] = useState(false);
  const [coords, setCoords] = useState(() => {
    const lat =
      ticket.type === "TERMINASI"
        ? ticket.termination?.latitude ?? ticket.completionLatitude
        : ticket.type === "PEMELIHARAAN"
          ? ticket.pemeliharaan?.latitude ?? ticket.completionLatitude
          : ticket.completionLatitude ?? ticket.termination?.latitude;
    const lng =
      ticket.type === "TERMINASI"
        ? ticket.termination?.longitude ?? ticket.completionLongitude
        : ticket.type === "PEMELIHARAAN"
          ? ticket.pemeliharaan?.longitude ?? ticket.completionLongitude
          : ticket.completionLongitude ?? ticket.termination?.longitude;
    return lat != null && lng != null
      ? { lat: String(lat), lng: String(lng) }
      : null;
  });

  async function handleGetLocation() {
    if (
      ticket.status === "DONE" ||
      ticket.status === "MENUNGGU_VERIFIKASI"
    ) {
      toast.error(
        ticket.status === "DONE"
          ? "Tiket sudah selesai (DONE). Lokasi tidak dapat diubah lagi."
          : "Tiket sedang menunggu verifikasi Helpdesk. Lokasi tidak dapat diubah."
      );
      return;
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Browser tidak mendukung fitur lokasi (GPS).");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude.toFixed(6);
        const lng = position.coords.longitude.toFixed(6);
        setCoords({ lat, lng });

        if (canSaveLocation) {
          try {
            const response = await fetch(`/api/tickets/${ticket.id}/location`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                latitude: Number(lat),
                longitude: Number(lng),
              }),
            });
            const payload = await response.json().catch(() => ({}));

            if (!response.ok || !payload.success) {
              toast.error(
                payload.message ||
                  "Lokasi berhasil diambil tetapi gagal disimpan."
              );
            } else {
              toast.success("Lokasi berhasil diambil dan disimpan.");
              router.refresh();
            }
          } catch {
            toast.error("Lokasi berhasil diambil tetapi gagal disimpan.");
          }
        } else {
          toast.success("Lokasi berhasil diambil.");
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        toast.error(
          err?.message || "Gagal mengambil lokasi. Pastikan izin lokasi aktif."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesCorrectionReason, setNotesCorrectionReason] = useState("");

  // Material state
  const canEditMaterialNow = canManageMaterial || canCorrectMaterial;
  const requiresCorrectionReason = ticket.status === "DONE";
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
  const [correctionReason, setCorrectionReason] = useState("");
  const [editingUsageId, setEditingUsageId] = useState(null);
  const [editRow, setEditRow] = useState(null);
  const [noMaterialNoteDraft, setNoMaterialNoteDraft] = useState(
    ticket.noMaterialNote || ""
  );
  const [noMaterialNoteReason, setNoMaterialNoteReason] = useState("");
  const [savingNoMaterialNote, setSavingNoMaterialNote] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [evidenceDialogOpen, setEvidenceDialogOpen] = useState(false);
  const [evidenceCategory, setEvidenceCategory] = useState(
    TICKET_EVIDENCE_CATEGORIES.BUKTI
  );
  const [addTechnicianOpen, setAddTechnicianOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [deletingEvidenceId, setDeletingEvidenceId] = useState(null);
  const [evidenceDeleteTarget, setEvidenceDeleteTarget] = useState(null);
  const [evidenceDeleteError, setEvidenceDeleteError] = useState("");
  const [evidencePreviewTarget, setEvidencePreviewTarget] = useState(null);
  // Material return state (pengembalian material ke gudang kantor)
  const [returnFormOpen, setReturnFormOpen] = useState(false);
  const [returnDraft, setReturnDraft] = useState({
    itemId: "",
    locationId: "",
    sourceUsageId: "",
    quantity: "",
    notes: "",
  });
  const [returnSaving, setReturnSaving] = useState(false);
  const [returnError, setReturnError] = useState("");
  const [removingReturnId, setRemovingReturnId] = useState(null);
  const materialSearchTimerRef = useRef(null);
  const workNotesRef = useRef(null);

  const activeAssignments = ticket.assignments.filter(
    (assignment) => assignment.status !== "DIBATALKAN"
  );
  const assignmentHistory = ticket.assignments;
  const isAssignedToMe = activeAssignments.some(
    (assignment) => assignment.technicianId === currentUserId
  );

  const evidenceList = ticket.evidences || [];
  const evidenceCount = evidenceList.length;
  const housePhotoEvidence = [...evidenceList]
    .reverse()
    .find(
      (evidence) =>
        evidence.category === TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER &&
        evidence.fileUrl
    );
  const customerHousePhotoUrl =
    ticket.customer?.housePhotoUrl || housePhotoEvidence?.fileUrl || null;
  const customerDisplayName =
    ticket.customerName || ticket.customer?.name || "Pelanggan";
  const customerPackageName =
    ticket.customer?.packageName ||
    ticket.customer?.servicePackage?.name ||
    ticket.packageName ||
    ticket.servicePackage?.name ||
    null;
  const customerPackageSpeed =
    ticket.customer?.servicePackage?.speedMbps ??
    ticket.servicePackage?.speedMbps ??
    null;
  const customerCoordinateMapUrl =
    ticket.customer?.latitude != null &&
    ticket.customer?.longitude != null &&
    ticket.customer.latitude !== "" &&
    ticket.customer.longitude !== ""
      ? `https://maps.google.com/?q=${ticket.customer.latitude},${ticket.customer.longitude}`
      : ticket.completionLatitude != null && ticket.completionLongitude != null
        ? `https://maps.google.com/?q=${ticket.completionLatitude},${ticket.completionLongitude}`
        : null;
  const customerMapUrl =
    ticket.customer?.mapUrl ||
    customerCoordinateMapUrl ||
    ticket.installation?.mapUrl ||
    ticket.specialReport?.mapUrl ||
    ticket.maintenance?.mapUrl ||
    null;
  const requiredEvidenceCategories =
    getRequiredTicketEvidenceCategories(ticket);
  const optionalEvidenceCategories = getAllowedTicketEvidenceCategories(
    ticket
  ).filter((category) => !requiredEvidenceCategories.includes(category));
  const evidenceCountByCategory = evidenceList.reduce((map, evidence) => {
    const category = evidence.category || TICKET_EVIDENCE_CATEGORIES.BUKTI;
    map.set(category, (map.get(category) || 0) + 1);
    return map;
  }, new Map());
  const missingEvidenceCategories = requiredEvidenceCategories.filter(
    (category) => (evidenceCountByCategory.get(category) || 0) === 0
  );
  const missingWorkActivity = (ticket.workActivities || []).length === 0;
  const canManageWorkActivities =
    (ticket.status === "PROSES" || ticket.status === "DITOLAK") &&
    (isSuperAdmin ||
      (["TEKNISI", "HELPDESK"].includes(currentUserRoleName) &&
        activeAssignments.some(
          (assignment) =>
            assignment.technicianId === currentUserId &&
            assignment.status === "DIAMBIL"
        )));
  const canCompleteNow =
    (ticket.status === "PROSES" || ticket.status === "DITOLAK") &&
    isAssignedToMe &&
    canComplete &&
    missingEvidenceCategories.length === 0 &&
    !missingWorkActivity;
  const canEditNotes =
    ticket.status === "DIBATALKAN" || ticket.status === "PENDING"
      ? false
      : ticket.status === "DONE"
        ? canCorrectClosed && canUpdate
        : ticket.status === "MENUNGGU_VERIFIKASI"
          ? false
          : canUpdate && (!isTechnician || isAssignedToMe);
  const canEditThisTicket = Boolean(canEditTicket);
  const awaitingVerification = ticket.status === "MENUNGGU_VERIFIKASI";
  const locationEditable = ![
    "DONE",
    "MENUNGGU_VERIFIKASI",
    "DIBATALKAN",
    "PENDING",
  ].includes(ticket.status);
  const canVerifyNow = awaitingVerification && canVerify;
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [resumeLoading, setResumeLoading] = useState(false);
  const isCancelled = ticket.status === "DIBATALKAN";
  const isPending = ticket.status === "PENDING";
  const canCancelThisTicket =
    (currentUserRoleName === "SUPER ADMIN" ||
      (currentUserRoleName === "HELPDESK" &&
        (canVerify || canEditTicket || canUpdate))) &&
    !isCancelled &&
    ticket.status !== "DONE";
  const lastVerificationRejection = useMemo(
    () =>
      (ticket.activities || []).find(
        (activity) => activity.action === "VERIFIKASI_DITOLAK"
      ) || null,
    [ticket.activities]
  );
  const hasWorkNote = Boolean(notes.trim() || ticket.generalNotes?.trim());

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

  const resellerMaterialComboboxOptions = useMemo(
    () =>
      materialItems.map((item) => ({
        value: item.id,
        label: item.code ? `${item.code} — ${item.name}` : item.name,
        sublabel: `${item.categoryName ? `${item.categoryName} · ` : ""}Satuan: ${item.unit}`,
        meta: "Tanpa potong stok kantor",
        searchText: `${item.code || ""} ${item.name} ${item.unit} ${item.categoryName || ""}`,
      })),
    [materialItems]
  );

  const returnItemComboboxOptions = useMemo(
    () =>
      materialItems.map((item) => ({
        value: item.id,
        label: item.code ? `${item.code} — ${item.name}` : item.name,
        sublabel: `${item.categoryName ? `${item.categoryName} · ` : ""}Satuan: ${item.unit}`,
        meta: "Dikembalikan ke gudang kantor",
        searchText: `${item.code || ""} ${item.name} ${item.unit} ${item.categoryName || ""}`,
      })),
    [materialItems]
  );

  const returnLocationComboboxOptions = useMemo(
    () =>
      (liveMaterialOptions.locations || [])
        .filter((loc) => loc.type !== "RESELLER")
        .map((loc) => ({
          value: loc.id,
          label: loc.name,
          sublabel: loc.code ? `Kode: ${loc.code}` : "Gudang Kantor",
          meta: "Gudang tujuan",
          searchText: `${loc.name} ${loc.code || ""}`,
        })),
    [liveMaterialOptions.locations]
  );

  const materialReturns = ticket.materialReturns || [];

  const officeUsages = useMemo(
    () =>
      ticket.materialUsages.filter((u) => u.source === "GUDANG_KANTOR"),
    [ticket.materialUsages]
  );
  const resellerUsages = useMemo(
    () => ticket.materialUsages.filter((u) => u.source === "RESELLER"),
    [ticket.materialUsages]
  );

  const savedUsageKeys = useMemo(
    () =>
      new Set(
        ticket.materialUsages
          .filter((u) => u.itemId && u.locationId)
          .map((u) => `${u.itemId}:${u.locationId}`)
      ),
    [ticket.materialUsages]
  );

  const totalMaterialSummary = useMemo(() => {
    function summarize(usages, getUnit) {
      const unitTotals = new Map();
      let count = 0;
      for (const usage of usages) {
        count += 1;
        const unit = getUnit(usage) || "unit";
        unitTotals.set(
          unit,
          (unitTotals.get(unit) || 0) + Number(usage.quantity || 0)
        );
      }
      const parts = [];
      for (const [unit, total] of unitTotals.entries()) {
        const formatted = Number.isInteger(total)
          ? String(total)
          : total.toFixed(3).replace(/\.?0+$/, "");
        parts.push(`${formatted} ${unit}`);
      }
      return { count, summaryText: parts.join(", ") };
    }

    return {
      office: summarize(officeUsages, (u) => u.item?.unit || u.unit),
      reseller: summarize(resellerUsages, (u) => u.item?.unit || u.unit),
      count: ticket.materialUsages.length,
    };
  }, [officeUsages, resellerUsages, ticket.materialUsages.length]);

  function rowHasContent(row) {
    return Boolean(row.itemId || row.locationId || row.quantity || row.notes);
  }

  const hasUnsavedDraftMaterial = useMemo(
    () =>
      canEditMaterialNow &&
      draftRows.some((r) => rowHasContent(r)),
    [canEditMaterialNow, draftRows]
  );

  function getLocationsForRow(row, rowIndex, ignoreSavedKey = null) {
    const isReseller = row.source === "RESELLER";
    const selectedItem = materialItems.find((i) => i.id === row.itemId);
    const unit = selectedItem?.unit || "";
    const otherSelectedKeys = new Set(
      draftRows
        .filter((_, idx) => idx !== rowIndex)
        .filter((r) => r.itemId && r.locationId)
        .map((r) => `${r.itemId}:${r.locationId}`)
    );
    return materialLocations
      .filter(
        (loc) =>
          (loc.type === "RESELLER" ? "RESELLER" : "KANTOR") ===
          (isReseller ? "RESELLER" : "KANTOR")
      )
      .map((loc) => {
        const stock = row.itemId
          ? balanceMap.get(`${row.itemId}:${loc.id}`) ?? 0
          : 0;
        const comboKey = row.itemId ? `${row.itemId}:${loc.id}` : "";
        const isAlreadySaved =
          comboKey && comboKey !== ignoreSavedKey
            ? savedUsageKeys.has(comboKey)
            : false;
        const isDuplicateInDraft = comboKey
          ? otherSelectedKeys.has(comboKey)
          : false;
        const formattedStock = Number.isInteger(stock)
          ? String(stock)
          : stock.toFixed(3).replace(/\.?0+$/, "");

        let meta;
        if (isReseller) {
          meta = isAlreadySaved
            ? "Sudah tercatat"
            : isDuplicateInDraft
              ? "Duplikat baris"
              : "Tanpa saldo stok";
        } else {
          meta = `Stok: ${formattedStock}${unit ? ` ${unit}` : ""}`;
          if (isAlreadySaved) meta = "Sudah tercatat";
          else if (isDuplicateInDraft) meta = "Duplikat baris";
        }

        return {
          value: loc.id,
          label: loc.name,
          sublabel: isReseller
            ? loc.resellerName
              ? `Reseller: ${loc.resellerName}`
              : "Gudang Reseller"
            : loc.code
              ? `Kode: ${loc.code}`
              : undefined,
          meta,
          disabled: isReseller
            ? isAlreadySaved || isDuplicateInDraft
            : Boolean(row.itemId) &&
              (stock <= 0 || isAlreadySaved || isDuplicateInDraft),
          searchText: `${loc.name} ${loc.code || ""} ${loc.resellerName || ""}`,
        };
      });
  }

  function updateDraftRow(rowIndex, patch) {
    setMaterialError("");
    setDraftRows((prev) =>
      prev.map((row, idx) => (idx === rowIndex ? { ...row, ...patch } : row))
    );
  }

  function handleChangeSource(rowIndex, source) {
    const next = createEmptyMaterialRow(source);
    setMaterialError("");
    setDraftRows((prev) =>
      prev.map((row, idx) =>
        idx === rowIndex ? { ...next, key: row.key } : row
      )
    );
  }

  function handleSelectMaterial(rowIndex, nextItemId) {
    setMaterialError("");
    if (!nextItemId) {
      updateDraftRow(rowIndex, { itemId: "", locationId: "", quantity: "" });
      return;
    }

    const row = draftRows[rowIndex];
    const isReseller = row?.source === "RESELLER";
    const otherSelectedKeys = new Set(
      draftRows
        .filter((_, idx) => idx !== rowIndex)
        .filter((r) => r.itemId && r.locationId)
        .map((r) => `${r.itemId}:${r.locationId}`)
    );

    const availableLocations = materialLocations.filter((loc) => {
      const locType = loc.type === "RESELLER" ? "RESELLER" : "KANTOR";
      if (locType !== (isReseller ? "RESELLER" : "KANTOR")) return false;
      const key = `${nextItemId}:${loc.id}`;
      if (savedUsageKeys.has(key) || otherSelectedKeys.has(key)) return false;
      if (isReseller) return true;
      const stock = balanceMap.get(key) ?? 0;
      return stock > 0;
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

  function validateAndBuildPayload(rows, { skipSavedCheck = false } = {}) {
    if (rows.length === 0) {
      setMaterialError(
        "Pilih minimal satu material dan lengkapi jumlah pemakaian."
      );
      return null;
    }

    const seenKeys = new Set();
    const payloadItems = [];

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const rowNum = i + 1;
      const qty = Number(row.quantity);

      if (!Number.isFinite(qty) || qty <= 0) {
        setMaterialError(
          `Baris ${rowNum}: Jumlah pemakaian harus lebih dari 0.`
        );
        return null;
      }

      const isReseller = row.source === "RESELLER";
      const warehouseLabel = isReseller ? "Gudang reseller" : "Gudang kantor";

      if (!row.itemId) {
        setMaterialError(`Baris ${rowNum}: Material wajib dipilih.`);
        return null;
      }
      if (!row.locationId) {
        setMaterialError(`Baris ${rowNum}: ${warehouseLabel} wajib dipilih.`);
        return null;
      }

      const comboKey = `${row.itemId}:${row.locationId}`;
      if (!skipSavedCheck && savedUsageKeys.has(comboKey)) {
        setMaterialError(
          `Baris ${rowNum}: Material dan gudang sumber tersebut sudah tercatat di tiket ini.`
        );
        return null;
      }
      if (seenKeys.has(comboKey)) {
        setMaterialError(
          `Baris ${rowNum}: Material dan gudang sumber duplikat. Gabungkan pada satu baris.`
        );
        return null;
      }
      seenKeys.add(comboKey);

      const selectedItem = materialItems.find((m) => m.id === row.itemId);
      const isModemItem =
        selectedItem?.name?.toLowerCase().includes("modem") ||
        selectedItem?.categoryName?.toLowerCase().includes("modem");
      let payloadNotes = row.notes || null;

      if (isModemItem) {
        if (!Number.isInteger(qty) || qty < 1) {
          setMaterialError(
            `Baris ${rowNum}: Jumlah material modem harus bilangan bulat (unit).`
          );
          return null;
        }

        const serials = String(row.notes || "")
          .split(/[,\n]/)
          .map((serial) => serial.trim())
          .filter(Boolean);

        if (serials.length !== qty) {
          setMaterialError(
            `Baris ${rowNum}: SN modem wajib diisi untuk setiap unit (${qty} unit, SN terisi ${serials.length}).`
          );
          return null;
        }

        payloadNotes = serials.join(", ");
      }

      if (!isReseller) {
        const available = balanceMap.get(comboKey) ?? 0;
        if (qty > available) {
          const itemObj = materialItems.find((m) => m.id === row.itemId);
          setMaterialError(
            `Baris ${rowNum}: Jumlah (${qty}) melebihi stok tersedia (${available} ${itemObj?.unit || ""}).`
          );
          return null;
        }
      }

      payloadItems.push({
        source: isReseller ? "RESELLER" : "GUDANG_KANTOR",
        itemId: row.itemId,
        locationId: row.locationId,
        quantity: String(row.quantity).trim(),
        notes: payloadNotes,
      });
    }

    return payloadItems;
  }

  function openEvidenceCamera(category = TICKET_EVIDENCE_CATEGORIES.BUKTI) {
    setEvidenceCategory(category);
    setEvidenceDialogOpen(true);
  }

  async function handleDeleteEvidence(evidence) {
    if (!evidence) return;

    setDeletingEvidenceId(evidence.id);
    setEvidenceDeleteError("");
    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/evidence/${evidence.id}`,
        { method: "DELETE" }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        const message = payload.message || "Gagal menghapus foto bukti.";
        setEvidenceDeleteError(message);
        toast.error(message);
        return;
      }

      toast.success("Foto bukti berhasil dihapus.");
      setEvidenceDeleteTarget(null);
      router.refresh();
    } catch {
      const message = "Terjadi kesalahan saat menghapus foto bukti.";
      setEvidenceDeleteError(message);
      toast.error(message);
    } finally {
      setDeletingEvidenceId(null);
    }
  }

  async function handleSaveMaterials(event) {
    event.preventDefault();
    setMaterialError("");

    const nonEmptyRows = draftRows.filter((r) => rowHasContent(r));
    const payloadItems = validateAndBuildPayload(nonEmptyRows);
    if (!payloadItems) {
      return;
    }

    if (requiresCorrectionReason && !correctionReason.trim()) {
      setMaterialError(
        "Alasan koreksi material setelah DONE wajib diisi."
      );
      return;
    }

    setMaterialSaving(true);

    try {
      const response = await fetch(`/api/tickets/${ticket.id}/materials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: payloadItems,
          ...(requiresCorrectionReason
            ? { reason: correctionReason.trim() }
            : {}),
        }),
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
      if (requiresCorrectionReason) {
        setCorrectionReason("");
      }
      await refreshMaterialOptions();
      router.refresh();
    } catch {
      setMaterialError("Terjadi kesalahan saat menyimpan material.");
    } finally {
      setMaterialSaving(false);
    }
  }

  async function handleSaveReturn(event) {
    event.preventDefault();
    setReturnError("");

    const selectedItem = materialItems.find(
      (item) => item.id === returnDraft.itemId
    );
    const quantity = Number(returnDraft.quantity);

    if (!returnDraft.itemId) {
      setReturnError("Material yang dikembalikan wajib dipilih.");
      return;
    }
    if (!returnDraft.locationId) {
      setReturnError("Gudang tujuan pengembalian wajib dipilih.");
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setReturnError("Jumlah material harus lebih dari 0.");
      return;
    }

    const isModemReturn =
      selectedItem?.name?.toLowerCase().includes("modem") ||
      selectedItem?.categoryName?.toLowerCase().includes("modem");

    if (isModemReturn) {
      if (!Number.isInteger(quantity) || quantity < 1) {
        setReturnError("Jumlah material modem harus bilangan bulat (unit).");
        return;
      }
      const serials = String(returnDraft.notes || "")
        .split(/[,\n]/)
        .map((serial) => serial.trim())
        .filter(Boolean);
      if (serials.length !== quantity) {
        setReturnError(
          `SN modem wajib diisi untuk setiap unit (${quantity} unit, SN terisi ${serials.length}).`
        );
        return;
      }
    }

    setReturnSaving(true);

    try {
      const response = await fetch(`/api/tickets/${ticket.id}/material-returns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: returnDraft.itemId,
          locationId: returnDraft.locationId,
          ...(returnDraft.sourceUsageId
            ? { sourceUsageId: returnDraft.sourceUsageId }
            : {}),
          quantity: String(returnDraft.quantity).trim(),
          notes: returnDraft.notes?.trim() || null,
          idempotencyKey:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : undefined,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setReturnError(payload.message || "Gagal mencatat pengembalian material.");
        return;
      }

      toast.success("Material berhasil dikembalikan ke gudang.");
      setReturnDraft({
        itemId: "",
        locationId: "",
        sourceUsageId: "",
        quantity: "",
        notes: "",
      });
      setReturnFormOpen(false);
      await refreshMaterialOptions();
      router.refresh();
    } catch {
      setReturnError("Terjadi kesalahan saat mencatat pengembalian material.");
    } finally {
      setReturnSaving(false);
    }
  }

  async function handleRemoveReturn(materialReturn) {
    if (
      !window.confirm(
        "Batalkan pengembalian material ini? Stok gudang tujuan akan dikurangi kembali."
      )
    ) {
      return;
    }

    setRemovingReturnId(materialReturn.id);

    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/material-returns/${materialReturn.id}`,
        { method: "DELETE" }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        toast.error(
          payload.message || "Gagal membatalkan pengembalian material."
        );
        return;
      }

      toast.success("Pengembalian material berhasil dibatalkan.");
      await refreshMaterialOptions();
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat membatalkan pengembalian material.");
    } finally {
      setRemovingReturnId(null);
    }
  }

  function handleStartEdit(usage) {
    setMaterialError("");
    setEditingUsageId(usage.id);
    setEditRow({
      key: usage.id,
      source: usage.source || "GUDANG_KANTOR",
      itemId: usage.itemId || "",
      locationId: usage.locationId || "",
      quantity: String(usage.quantity ?? ""),
      notes: usage.notes || "",
    });
  }

  function handleCancelEdit() {
    setEditingUsageId(null);
    setEditRow(null);
    setMaterialError("");
  }

  function updateEditRow(patch) {
    setMaterialError("");
    setEditRow((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  async function handleSaveEdit() {
    if (!editRow) return;
    setMaterialError("");

    const payloadItems = validateAndBuildPayload([editRow], {
      skipSavedCheck: true,
    });
    if (!payloadItems) {
      return;
    }

    if (requiresCorrectionReason && !correctionReason.trim()) {
      setMaterialError("Alasan koreksi material setelah DONE wajib diisi.");
      return;
    }

    setMaterialSaving(true);

    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/materials/${editingUsageId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payloadItems[0],
            ...(requiresCorrectionReason
              ? { reason: correctionReason.trim() }
              : {}),
          }),
        }
      );
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setMaterialError(payload.message || "Gagal memperbarui material.");
        return;
      }

      toast.success("Material berhasil diperbarui.");
      handleCancelEdit();
      setCorrectionReason("");
      await refreshMaterialOptions();
      router.refresh();
    } catch {
      setMaterialError("Terjadi kesalahan saat memperbarui material.");
    } finally {
      setMaterialSaving(false);
    }
  }

  async function handleSaveNoMaterialNote() {
    if (!noMaterialNoteDraft.trim()) {
      toast.error("Catatan tindakan tanpa material wajib diisi.");
      return;
    }
    if (!noMaterialNoteReason.trim()) {
      toast.error("Alasan koreksi catatan wajib diisi.");
      return;
    }

    setSavingNoMaterialNote(true);

    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/no-material-note`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            noMaterialNote: noMaterialNoteDraft,
            noMaterialNoteReason,
          }),
        }
      );
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menyimpan catatan.");
        return;
      }

      toast.success("Catatan tanpa material berhasil diperbarui.");
      setNoMaterialNoteReason("");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan catatan.");
    } finally {
      setSavingNoMaterialNote(false);
    }
  }

  function renderMaterialFields(row, update, { rowIndex = -1, ignoreSavedKey } = {}) {
    const isReseller = row.source === "RESELLER";
    const selectedItem = materialItems.find((m) => m.id === row.itemId);
    const locationOptions = getLocationsForRow(row, rowIndex, ignoreSavedKey);
    const selectedStock =
      !isReseller && row.itemId && row.locationId
        ? balanceMap.get(`${row.itemId}:${row.locationId}`) ?? 0
        : null;
    const isModemItem =
      selectedItem?.name?.toLowerCase().includes("modem") ||
      selectedItem?.categoryName?.toLowerCase().includes("modem");
    const modemQuantity = Number(row.quantity);
    const snCount =
      Number.isInteger(modemQuantity) && modemQuantity > 0
        ? Math.min(modemQuantity, 100)
        : 1;
    const snValues = String(row.notes || "")
      .split(/[,\n]/)
      .map((serial) => serial.trim());

    function updateSerialNumber(index, value) {
      const next = Array.from({ length: snCount }, (_, i) => snValues[i] || "");
      next[index] = value;
      update({ notes: next.join(", ") });
    }

    const inputClass =
      "h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15";

    return (
      <div className="min-w-0 space-y-3">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-foreground">
            Sumber Material
          </label>
          <select
            value={row.source || "GUDANG_KANTOR"}
            onChange={(event) => {
              if (rowIndex >= 0) {
                handleChangeSource(rowIndex, event.target.value);
              } else {
                update({
                  source: event.target.value,
                  itemId: "",
                  locationId: "",
                });
              }
            }}
            className={inputClass}
          >
            <option value="GUDANG_KANTOR">Gudang Kantor</option>
            <option value="RESELLER">Gudang Reseller</option>
          </select>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <label className="block text-xs font-semibold text-foreground">
              Material (Nama / Kode)
            </label>
            <SearchableCombobox
              value={row.itemId}
              onChange={(val) => {
                if (rowIndex >= 0) {
                  handleSelectMaterial(rowIndex, val);
                } else {
                  update({ itemId: val, locationId: "" });
                }
              }}
              onSearchChange={handleMaterialSearchChange}
              options={
                isReseller
                  ? resellerMaterialComboboxOptions
                  : materialComboboxOptions
              }
              loading={loadingMaterials}
              placeholder="Cari nama atau kode material..."
              searchPlaceholder="Ketik nama atau kode material..."
              emptyText="Material tidak ditemukan."
            />
          </div>
          <div className="min-w-0 space-y-1">
            <label className="block text-xs font-semibold text-foreground">
              {isReseller ? "Gudang Reseller" : "Gudang Kantor (Sumber Stok)"}
            </label>
            <SearchableCombobox
              value={row.locationId}
              onChange={(val) => update({ locationId: val })}
              options={locationOptions}
              disabled={!row.itemId}
              placeholder={
                row.itemId
                  ? isReseller
                    ? "Pilih gudang reseller..."
                    : "Pilih gudang kantor..."
                  : "Pilih material dulu"
              }
              searchPlaceholder="Cari nama gudang..."
              emptyText={
                isReseller
                  ? "Gudang reseller tidak ditemukan."
                  : "Gudang kantor tidak ditemukan."
              }
            />
            {isReseller && locationOptions.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                Belum ada gudang reseller. Buat di menu Gudang Stock dengan
                Jenis Gudang Reseller.
              </p>
            ) : null}
          </div>

          <div className="min-w-0 space-y-1">
            <label className="block text-xs font-semibold text-foreground">
              Jumlah Pemakaian
              {selectedItem ? ` (${selectedItem.unit})` : ""}
            </label>
            <input
              type="number"
              min="0.001"
              step="0.001"
              value={row.quantity}
              onChange={(event) => update({ quantity: event.target.value })}
              placeholder="0"
              className={inputClass}
            />
          </div>

          {isModemItem ? (
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <label className="block text-xs font-semibold text-foreground">
                SN Modem (Wajib — {snCount} unit)
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {Array.from({ length: snCount }).map((_, snIndex) => (
                  <SerialScanInput
                    key={snIndex}
                    value={snValues[snIndex] || ""}
                    onChange={(value) => updateSerialNumber(snIndex, value)}
                    placeholder={`SN Modem ${snIndex + 1} (contoh: ZTEG12345678)`}
                    ariaLabel={`SN Modem unit ${snIndex + 1}`}
                    className={inputClass}
                    scannerTitle={`Scan Barcode Modem — Unit ${snIndex + 1}`}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="min-w-0 space-y-1">
              <label className="block text-xs font-semibold text-foreground">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={row.notes}
                onChange={(event) => update({ notes: event.target.value })}
                placeholder="Contoh: Tarikan tiang ke rumah"
                className={inputClass}
              />
            </div>
          )}
        </div>

        {selectedItem ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-1.5 text-[11px]">
            <span className="text-muted-foreground">
              Satuan:{" "}
              <strong className="text-foreground">{selectedItem.unit}</strong>
            </span>
            {isReseller ? (
              <span className="font-semibold text-foreground">
                Pemakaian reseller tidak mengurangi stok kantor.
              </span>
            ) : (
              <span
                className={cn(
                  "font-semibold",
                  selectedStock !== null &&
                    Number(row.quantity || 0) > selectedStock
                    ? "text-danger"
                    : "text-foreground"
                )}
              >
                {row.locationId
                  ? `Stok tersedia di lokasi: ${selectedStock} ${selectedItem.unit}`
                  : `Total stok semua lokasi: ${itemTotalStockMap.get(selectedItem.id) || 0} ${selectedItem.unit}`}
              </span>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  function renderReturnRow(materialReturn) {
    const serialText = (materialReturn.serialNumbers || []).join(", ");
    const noteText = serialText || materialReturn.notes || "";

    return (
      <li
        key={materialReturn.id}
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-foreground">
            {materialReturn.item?.code ? (
              <span className="font-stat mr-1.5 text-primary">
                {materialReturn.item.code}
              </span>
            ) : null}
            {materialReturn.item?.name || "Material"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {`Dikembalikan ke: ${materialReturn.location?.name || "-"} · ${formatDateTime(materialReturn.createdAt)}`}
            {materialReturn.processedByName
              ? ` · oleh ${materialReturn.processedByName}`
              : ""}
            {noteText ? ` · ${noteText}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="text-right">
            <p className="font-stat text-xs font-semibold text-foreground">
              {materialReturn.quantity}{" "}
              {materialReturn.item?.unit || ""}
            </p>
            <Badge variant="success" className="mt-0.5 text-[10px]">
              Masuk gudang
            </Badge>
          </div>
          {canEditMaterialNow ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Batalkan pengembalian material"
              className="text-danger hover:bg-danger-soft"
              disabled={removingReturnId === materialReturn.id}
              onClick={() => handleRemoveReturn(materialReturn)}
            >
              {removingReturnId === materialReturn.id ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
            </Button>
          ) : null}
        </div>
      </li>
    );
  }

  function renderUsageRow(usage) {
    const isReseller = usage.source === "RESELLER";
    const isEditing = editingUsageId === usage.id;

    if (isEditing && editRow) {
      return (
        <li key={usage.id} className="min-w-0 space-y-3 bg-muted/20 px-4 py-3">
          <p className="text-xs font-semibold text-foreground">
            Koreksi Material
          </p>
          {renderMaterialFields(
            editRow,
            (patch) => updateEditRow(patch),
            {
              ignoreSavedKey:
                editRow.itemId && editRow.locationId
                  ? `${editRow.itemId}:${editRow.locationId}`
                  : null,
            }
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCancelEdit}
              disabled={materialSaving}
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveEdit}
              disabled={materialSaving}
            >
              {materialSaving ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </div>
        </li>
      );
    }

    return (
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
            {usage.item?.name || usage.materialName || "Material"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {isReseller
              ? `Gudang Reseller: ${usage.reseller?.name || usage.resellerName || usage.location?.name || "-"}`
              : `Gudang Kantor: ${usage.location?.name || "-"}${usage.item?.categoryName ? ` · ${usage.item.categoryName}` : ""}`}
            {usage.notes ? ` · ${usage.notes}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="text-right">
            <p className="font-stat text-xs font-semibold text-foreground">
              {usage.quantity} {usage.item?.unit || usage.unit || ""}
            </p>
            {isReseller ? (
              <Badge variant="secondary" className="mt-0.5 text-[10px]">
                Material Reseller
              </Badge>
            ) : (
              <Badge
                variant={usage.deductedAt ? "success" : "warning"}
                className="mt-0.5 text-[10px]"
              >
                {usage.deductedAt ? "Sudah dikurangi" : "Belum dikurangi"}
              </Badge>
            )}
          </div>
          {canEditMaterialNow ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Ubah material"
              className="text-muted-foreground hover:bg-muted"
              disabled={materialSaving}
              onClick={() => handleStartEdit(usage)}
            >
              <Pencil className="size-3.5" />
            </Button>
          ) : null}
          {canEditMaterialNow ? (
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
    );
  }

  function focusWorkNotes() {
    setConfirmAction(null);
    setWorkNotesHighlighted(true);

    window.setTimeout(() => {
      document
        .getElementById("catatan-pekerjaan")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => {
        workNotesRef.current?.focus({ preventScroll: true });
      }, 450);
    }, 50);

    window.setTimeout(() => setWorkNotesHighlighted(false), 2500);
  }

  async function handleAction() {
    if (confirmAction !== "complete") return;

    if (!coords) {
      setConfirmAction(null);
      setActionError(
        "Ambil lokasi (GPS) terlebih dahulu sebelum menyelesaikan tiket."
      );
      toast.error(
        "Ambil lokasi (GPS) terlebih dahulu sebelum menyelesaikan tiket."
      );
      return;
    }

    if (
      ticket.materialUsages.length === 0 &&
      noMaterialConfirmed &&
      !hasWorkNote
    ) {
      setActionError(
        "Catatan Pekerjaan wajib diisi sebagai keterangan pekerjaan tanpa material. Contoh: SPLIS ULANG."
      );
      return;
    }

    setActionLoading(true);
    setActionError("");

    try {
      const response = await fetch(`/api/tickets/${ticket.id}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmNoMaterial: noMaterialConfirmed,
          ...(noMaterialConfirmed && notes.trim()
            ? { generalNotes: notes.trim() }
            : {}),
          ...(ticket.type === "PEMELIHARAAN" && notes.trim()
            ? { catatanHasilPekerjaan: notes.trim() }
            : {}),
          ...(coords
            ? {
                latitude: Number(coords.lat),
                longitude: Number(coords.lng),
              }
            : {}),
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setActionError(payload.message || "Aksi gagal diproses.");
        return;
      }

      toast.success("Tiket berhasil diajukan untuk verifikasi Helpdesk.");
      setConfirmAction(null);
      setNoMaterialConfirmed(false);
      router.refresh();
    } catch {
      setActionError("Terjadi kesalahan saat memproses tiket.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleVerify() {
    if (confirmAction !== "verify") return;

    setVerificationLoading(true);
    setVerificationError("");

    try {
      const response = await fetch(`/api/tickets/${ticket.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setVerificationError(
          payload.message || "Gagal memverifikasi tiket."
        );
        return;
      }

      toast.success(
        "Tiket berhasil diverifikasi dan dinyatakan selesai (DONE)."
      );
      setConfirmAction(null);
      router.refresh();
    } catch {
      setVerificationError("Terjadi kesalahan saat memverifikasi tiket.");
    } finally {
      setVerificationLoading(false);
    }
  }

  async function handleRejectVerification() {
    if (confirmAction !== "reject") return;

    const reason = verificationRejectReason.trim();
    if (!reason) {
      setVerificationError("Catatan alasan penolakan wajib diisi.");
      return;
    }

    setVerificationLoading(true);
    setVerificationError("");

    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/reject-verification`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setVerificationError(
          payload.message || "Gagal menolak verifikasi tiket."
        );
        return;
      }

      toast.success(
        "Verifikasi ditolak. Tiket dikembalikan ke status Verifikasi Ditolak."
      );
      setConfirmAction(null);
      setVerificationRejectReason("");
      router.refresh();
    } catch {
      setVerificationError(
        "Terjadi kesalahan saat menolak verifikasi tiket."
      );
    } finally {
      setVerificationLoading(false);
    }
  }

  async function handleSaveNotes() {
    const closed = ticket.status === "DONE";
    const reason = notesCorrectionReason.trim();
    if (closed && !reason) {
      toast.error("Alasan koreksi wajib diisi untuk tiket DONE.");
      return;
    }

    setSavingNotes(true);

    try {
      const response = await fetch(`/api/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generalNotes: notes,
          ...(closed ? { correctionReason: reason } : {}),
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menyimpan catatan.");
        return;
      }

      toast.success(
        closed
          ? "Catatan pekerjaan dikoreksi setelah DONE."
          : "Catatan pekerjaan disimpan."
      );
      if (closed) {
        setNotesCorrectionReason("");
      }
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan catatan.");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleRemoveMaterial(usageId) {
    if (requiresCorrectionReason && !correctionReason.trim()) {
      toast.error("Isi alasan koreksi material terlebih dahulu.");
      return;
    }

    setRemovingUsageId(usageId);

    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/materials/${usageId}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            requiresCorrectionReason
              ? { reason: correctionReason.trim() }
              : {}
          ),
        }
      );
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus material.");
        return;
      }

      toast.success("Material berhasil dihapus.");
      if (requiresCorrectionReason) {
        setCorrectionReason("");
      }
      if (editingUsageId === usageId) {
        handleCancelEdit();
      }
      await refreshMaterialOptions();
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menghapus material.");
    } finally {
      setRemovingUsageId(null);
    }
  }

  async function handleResumeTicket() {
    setResumeLoading(true);
    try {
      const response = await fetch(`/api/tickets/${ticket.id}/resume`, {
        method: "POST",
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal melanjutkan tiket pending.");
        return;
      }
      toast.success(payload.message || "Tiket dilanjutkan.");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat melanjutkan tiket pending.");
    } finally {
      setResumeLoading(false);
    }
  }

  const hasTicketActions =
    canHandover ||
    canEditThisTicket ||
    canCompleteNow ||
    canVerifyNow ||
    canCancelThisTicket ||
    canPending ||
    canResume;

  function renderTicketActionButtons({ fullWidth = false } = {}) {
    const topActionCount =
      Number(Boolean(canHandover)) +
      Number(Boolean(canEditThisTicket)) +
      Number(Boolean(canVerifyNow)) +
      Number(Boolean(canPending)) +
      Number(Boolean(canResume));
    const topButtonClass = cn(
      "w-full min-w-0 justify-center",
      !fullWidth &&
        "h-auto min-h-10 whitespace-normal px-3 py-2 text-xs leading-tight sm:h-10 sm:whitespace-nowrap sm:px-4 sm:py-0 sm:text-sm",
      !fullWidth && topActionCount === 1 ? "col-span-2" : null,
      !fullWidth ? "sm:w-auto" : null
    );
    const completeButtonClass = cn(
      "w-full justify-center",
      !fullWidth ? "col-span-2 sm:col-span-1 sm:w-auto" : null
    );
    const buttonSize = fullWidth ? "sm" : "default";

    const content = (
      <>
        {canHandover ? (
          <Button
            type="button"
            variant="outline"
            size={buttonSize}
            className={topButtonClass}
            onClick={() => setHandoverOpen(true)}
          >
            <ArrowLeftRight className="size-4" />
            Handover Ticket
          </Button>
        ) : null}
        {canEditThisTicket && !isTechnician ? (
          <Link
            href={`/dashboard/tickets/${ticket.id}/edit`}
            className={cn(
              buttonVariants({
                variant: "outline",
                size: buttonSize,
              }),
              topButtonClass
            )}
          >
            <Pencil className="size-4" />
            {ticket.status === "DONE" ? "Koreksi Tiket" : "Edit Tiket"}
          </Link>
        ) : null}
        {canVerifyNow ? (
          <>
            <Button
              type="button"
              size={buttonSize}
              className={completeButtonClass}
              onClick={() => {
                setVerificationError("");
                setConfirmAction("verify");
              }}
            >
              <CheckCircle2 className="size-4" />
              VERIFIKASI
            </Button>
            <Button
              type="button"
              variant="outline"
              size={buttonSize}
              className={topButtonClass}
              onClick={() => {
                setVerificationError("");
                setVerificationRejectReason("");
                setConfirmAction("reject");
              }}
            >
              <X className="size-4" />
              TOLAK VERIFIKASI
            </Button>
          </>
        ) : null}
        {canPending ? (
          <Button
            type="button"
            variant="outline"
            size={buttonSize}
            className={topButtonClass}
            onClick={() => setPendingOpen(true)}
          >
            <Pause className="size-4" />
            Pending Ticket
          </Button>
        ) : null}
        {canResume ? (
          <Button
            type="button"
            size={buttonSize}
            className={completeButtonClass}
            onClick={handleResumeTicket}
            disabled={resumeLoading}
          >
            {resumeLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            {resumeLoading ? "Melanjutkan..." : "Lanjutkan Pekerjaan"}
          </Button>
        ) : null}
        {canCancelThisTicket ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(topButtonClass, "border-danger/30 text-danger hover:bg-danger-soft hover:text-danger")}
            onClick={() => setCancelOpen(true)}
          >
            <Ban className="size-4" />
            Batalkan Tiket
          </Button>
        ) : null}
        {canCompleteNow ? (
          <Button
            type="button"
            size={buttonSize}
            className={completeButtonClass}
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
            Ajukan Verifikasi
          </Button>
        ) : null}
      </>
    );

    if (fullWidth) return content;

    return (
      <div className="grid w-full grid-cols-2 items-stretch gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center lg:hidden">
        {content}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Link
        href="/dashboard/tickets"
        prefetch={false}
        className={cn(buttonVariants({ variant: "link", size: "sm" }), "px-0")}
      >
        <ArrowLeft className="size-3.5" />
        Kembali ke Manajemen Tiket
      </Link>

      <PageHeader
        eyebrow="Detail Tiket"
        title={ticket.ticketNumber}
        description={
          ticket.type === "TERMINASI"
            ? `${ticket.typeLabel}${ticket.termination?.aktivitas ? ` · ${ticket.termination.aktivitas}` : ""}`
            : `${ticket.typeLabel} · ${ticket.customerName}`
        }
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={ticket.status} />
            {ticket.status === "DONE" ? (
              <Badge variant="outline" className="text-[10px]">
                TUTUP BUKU
              </Badge>
            ) : null}
            {ticket.hasHandover ? (
              <Badge variant="warning" className="text-[10px]">
                HANDOVER
              </Badge>
            ) : null}
          </div>
        }
        actions={
          hasTicketActions ? renderTicketActionButtons() : null
        }
      />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {awaitingVerification ? (
            <div className="rounded-xl border border-purple/25 bg-purple-soft px-4 py-3 text-xs text-purple">
              <p className="font-semibold">Menunggu Verifikasi Helpdesk</p>
              <p className="mt-1 leading-relaxed">
                Pekerjaan telah diajukan oleh petugas dan sedang menunggu
                pemeriksaan Helpdesk. Tiket belum dihitung selesai (DONE)
                sampai diverifikasi.
              </p>
            </div>
          ) : null}
          {isPending ? (
            <div className="rounded-xl border border-purple/30 bg-purple-soft px-4 py-3 text-xs text-purple">
              <p className="flex items-center gap-1.5 font-semibold">
                <Pause className="size-3.5" />
                Tiket Sedang Pending
              </p>
              <div className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
                <p>
                  <span className="text-muted-foreground">Sejak: </span>
                  <span className="font-semibold">
                    {ticket.pendingAt ? formatDateTime(ticket.pendingAt) : "-"}
                  </span>
                </p>
                <p>
                  <span className="text-muted-foreground">Rencana lanjut: </span>
                  <span className="font-semibold">
                    {ticket.pendingUntil
                      ? formatDateTime(ticket.pendingUntil)
                      : "Belum ditentukan"}
                  </span>
                </p>
                <p>
                  <span className="text-muted-foreground">Oleh: </span>
                  <span className="font-semibold">
                    {ticket.pendingByName || "-"}
                  </span>
                </p>
                <p>
                  <span className="text-muted-foreground">Status sebelumnya: </span>
                  <span className="font-semibold">
                    {TICKET_STATUS_LABELS[ticket.pendingFromStatus] ||
                      ticket.pendingFromStatus ||
                      "-"}
                  </span>
                </p>
              </div>
              <p className="mt-2 rounded-lg border border-purple/20 bg-background/70 px-3 py-2 font-medium text-foreground">
                Alasan: {ticket.pendingReason || "-"}
              </p>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                Pengerjaan dijeda dan waktu pending tidak dihitung sebagai
                durasi performa teknisi. Tekan Lanjutkan Pekerjaan saat
                pelanggan siap dikerjakan kembali.
              </p>
            </div>
          ) : null}
          {(ticket.status === "PROSES" ||
            ticket.status === "DITOLAK") &&
          lastVerificationRejection ? (
            <div className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs text-danger">
              <p className="font-semibold">Verifikasi Sebelumnya Ditolak</p>
              <p className="mt-1 whitespace-pre-line leading-relaxed">
                {lastVerificationRejection.description ||
                  "Helpdesk meminta perbaikan sebelum tiket diajukan kembali."}
              </p>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {lastVerificationRejection.actor?.name || "Helpdesk"}
                {lastVerificationRejection.createdAt
                  ? ` · ${formatDateTime(lastVerificationRejection.createdAt)}`
                  : ""}
              </p>
            </div>
          ) : null}
          {ticket.type !== "TERMINASI" && ticket.type !== "PEMELIHARAAN" ? (
            <Card>
              <CardHeader>
                <CardTitle>Informasi Pelanggan</CardTitle>
              </CardHeader>
              <CardContent className="p-4 sm:p-4">
                {ticket.type === "INSTALASI" && !ticket.customerId ? (
                  <p className="mb-3 rounded-xl border border-primary/20 bg-brand-soft/40 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                    Pelanggan baru — data master pelanggan dibuat otomatis
                    setelah tiket diverifikasi Helpdesk (DONE).
                  </p>
                ) : null}
                <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
                  <DetailRow
                    label="NAMA"
                    value={
                      ticket.customerName || ticket.customer?.name ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span>
                            {ticket.customerName || ticket.customer?.name}
                          </span>
                          <CopyTextButton
                            value={
                              ticket.customerName || ticket.customer?.name
                            }
                            label="Salin nama pelanggan"
                            successMessage="Nama pelanggan disalin."
                          />
                        </span>
                      ) : (
                        "-"
                      )
                    }
                  />
                  <DetailRow
                    label="TLP / WHATSAPP"
                    value={
                      (() => {
                        const phone =
                          ticket.customerPhone || ticket.customer?.phone || "";
                        if (!phone) return "-";
                        const isTicketTaken = ticket.status !== "BARU";
                        const waHref = buildTechnicianOnTheWayWaHref({
                          ...ticket,
                          customerPhone: phone,
                        });
                        return (
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium tabular-nums text-foreground">
                              {phone}
                            </span>
                            <CopyTextButton
                              value={phone}
                              label="Salin nomor pelanggan"
                              successMessage="Nomor pelanggan disalin."
                            />
                            {waHref ? (
                              isTicketTaken ? (
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Kirim konfirmasi WA teknisi menuju lokasi"
                                  className={cn(
                                    buttonVariants({
                                      variant: "outline",
                                      size: "xs",
                                    }),
                                    "inline-flex gap-1.5 border-success/25 bg-success-soft font-medium text-success hover:border-success/40 hover:bg-success-soft/80"
                                  )}
                                >
                                  <MessageCircle className="size-3.5" />
                                  <span>Konfirmasi melalui WA</span>
                                </a>
                              ) : (
                                <span
                                  title="Tiket belum ditugaskan untuk mengirim konfirmasi WA"
                                  aria-disabled="true"
                                  className={cn(
                                    buttonVariants({
                                      variant: "outline",
                                      size: "xs",
                                    }),
                                    "inline-flex cursor-not-allowed gap-1.5 border-border bg-background font-medium text-muted-foreground opacity-70"
                                  )}
                                >
                                  <MessageCircle className="size-3.5" />
                                  <span>Konfirmasi melalui WA</span>
                                </span>
                              )
                            ) : null}
                          </span>
                        );
                      })()
                    }
                  />
                  <DetailRow
                    label="ALAMAT"
                    value={
                      (() => {
                        const address =
                          ticket.customerAddress || ticket.customer?.address || "";
                        if (!address) return "-";
                        return (
                          <span className="inline-flex items-start gap-1.5">
                            <span className="break-words">{address}</span>
                            <CopyTextButton
                              value={address}
                              label="Salin alamat pelanggan"
                              successMessage="Alamat pelanggan disalin."
                            />
                          </span>
                        );
                      })()
                    }
                    className="sm:col-span-2"
                  />
                  <DetailRow
                    label="PAKET INTERNET"
                    value={
                      customerPackageName ? (
                        <span>
                          {customerPackageName}
                          {customerPackageSpeed != null
                            ? ` (${customerPackageSpeed} Mbps)`
                            : ""}
                        </span>
                      ) : null
                    }
                  />
                  {customerMapUrl ? (
                    <DetailRow
                      label="MAP"
                      value={<MapLink href={customerMapUrl} />}
                      className="sm:col-span-2"
                    />
                  ) : null}
                  <DetailRow
                    label="FOTO RUMAH CUSTOMER"
                    value={
                      customerHousePhotoUrl ? (
                        <div className="max-w-sm">
                          <CustomerHousePhoto
                            photoUrl={customerHousePhotoUrl}
                            customerName={customerDisplayName}
                          />
                        </div>
                      ) : (
                        <span className="block rounded-xl border border-dashed border-border bg-muted/25 px-3 py-3 text-[11px] text-muted-foreground">
                          Belum ada foto rumah customer.
                        </span>
                      )
                    }
                    className="sm:col-span-2"
                  />
                </dl>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>
                  {ticket.type === "TERMINASI"
                    ? "Informasi Terminasi"
                    : `Detail ${ticket.typeLabel}`}
                </CardTitle>
                <Badge variant="secondary">{ticket.typeLabel}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 p-4 sm:p-4">
              <TypeDetail ticket={ticket} />

              <div className="border-t border-border pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {ticket.type === "TERMINASI"
                        ? "Lokasi GPS (Long / Lat)"
                        : "Lokasi (Long / Lat)"}
                    </p>
                    {coords ? (
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                        <span className="tabular-nums">
                          {coords.lat}, {coords.lng}
                        </span>
                        <CopyTextButton
                          value={`${coords.lat}, ${coords.lng}`}
                          label="Salin koordinat"
                          successMessage="Koordinat disalin."
                        />
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Belum ada koordinat yang diambil.
                      </p>
                    )}
                    {locationEditable && canSaveLocation ? (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Lokasi tersimpan otomatis dan dapat diperbarui selama
                        tiket belum selesai.
                      </p>
                    ) : null}
                  </div>

                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    {locationEditable &&
                    (canSaveLocation || isAssignedToMe || canComplete) ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1 justify-center sm:flex-none"
                        onClick={handleGetLocation}
                        disabled={locating}
                      >
                        {locating ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <MapPin className="size-3.5" />
                        )}
                        {locating ? "Mengambil Lokasi..." : "Ambil Lokasi (GPS)"}
                      </Button>
                    ) : null}

                    {coords ? (
                      <a
                        href={`https://www.google.com/maps?q=${coords.lat},${coords.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "flex-1 justify-center gap-1.5 text-primary sm:flex-none"
                        )}
                      >
                        <MapPin className="size-3.5" />
                        Buka di Google Maps
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle>Foto Rumah Customer & Foto Pendukung</CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Wajib memiliki Foto Rumah Customer dan Foto Pendukung. Jumlah
                  foto tidak dibatasi. Foto dapat diambil dari kamera (dengan
                  frame koordinat dan jam), galeri, atau file gambar; unggahan
                  galeri/file mengikuti file aslinya.
                </p>
              </div>
              <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                <Badge variant="outline">{evidenceCount} foto</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {requiredEvidenceCategories.length > 0 ? (
                <div className="grid grid-cols-1 gap-2.5">
                  {requiredEvidenceCategories.map((category) => {
                    const count = evidenceCountByCategory.get(category) || 0;
                    const isHousePhoto =
                      category === TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER;
                    const categoryLabel =
                      TICKET_EVIDENCE_CATEGORY_LABELS[category] || category;
                    const canAdd = canCaptureEvidence;

                    return (
                      <div
                        key={category}
                        className={cn(
                          "rounded-xl border p-3",
                          count > 0
                            ? "border-success/25 bg-success-soft/20"
                            : "border-warning/30 bg-warning-soft/25"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground">
                              {categoryLabel}{" "}
                              <span className="text-danger">*</span>
                            </p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                              {isHousePhoto
                                ? "Wajib. Bila tiket terhubung ke pelanggan, foto rumah ikut tersimpan ke data pelanggan bersama long/lat/maps."
                                : "Wajib. Foto pendukung kondisi/pekerjaan tiket."}
                            </p>
                          </div>
                          <Badge
                            variant={count > 0 ? "success" : "warning"}
                            className="shrink-0"
                          >
                            {count > 0 ? `${count} foto` : "Belum ada"}
                          </Badge>
                        </div>

                        {canAdd ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-2.5 w-full justify-center"
                            onClick={() => openEvidenceCamera(category)}
                          >
                            <Camera className="size-3.5" />
                            Tambah {categoryLabel}
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}
                  {optionalEvidenceCategories.map((category) => {
                    const canAdd = canCaptureEvidence;
                    const categoryLabel =
                      TICKET_EVIDENCE_CATEGORY_LABELS[category] || category;
                    if (!canAdd) return null;
                    return (
                      <div
                        key={category}
                        className="rounded-xl border border-border bg-muted/20 p-3"
                      >
                        <p className="text-xs font-semibold text-foreground">
                          {categoryLabel}{" "}
                          <span className="text-[11px] font-normal text-muted-foreground">
                            (Opsional)
                          </span>
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-2.5 w-full justify-center"
                          onClick={() => openEvidenceCamera(category)}
                        >
                          <Camera className="size-3.5" />
                          Tambah {categoryLabel}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              ) : canCaptureEvidence ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full justify-center sm:w-auto"
                  onClick={() =>
                    openEvidenceCamera(TICKET_EVIDENCE_CATEGORIES.BUKTI)
                  }
                >
                  <Camera className="size-3.5" />
                  Tambah Foto Bukti
                </Button>
              ) : null}

              {ticket.status !== "DONE" &&
              ticket.status !== "MENUNGGU_VERIFIKASI" &&
              missingEvidenceCategories.length > 0 ? (
                <div className="rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[11px] font-medium leading-relaxed text-warning">
                  Wajib dilengkapi sebelum tiket dapat diselesaikan:{" "}
                  {missingEvidenceCategories
                    .map(
                      (category) =>
                        TICKET_EVIDENCE_CATEGORY_LABELS[category] || category
                    )
                    .join(" dan ")}
                  .
                </div>
              ) : null}

              {evidenceCount === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-muted/25 px-4 py-6 text-center">
                  <Camera className="size-6 text-muted-foreground" />
                  <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                    Belum ada foto.
                    {canCaptureEvidence
                      ? " Tambahkan Foto Rumah Customer dan Foto Pendukung melalui tombol di atas."
                      : " Foto akan tampil di sini setelah teknisi pelaksana menambahkannya."}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {evidenceList.map((evidence) => {
                    const canDeleteEvidence =
                      ticket.status !== "DONE" &&
                      ticket.status !== "MENUNGGU_VERIFIKASI" &&
                      ticket.status !== "DIBATALKAN" &&
                      (isSuperAdmin ||
                        (evidence.uploadedById === currentUserId &&
                          (!isTechnician || isAssignedToMe)));
                    const category =
                      evidence.category || TICKET_EVIDENCE_CATEGORIES.BUKTI;
                    const categoryLabel =
                      evidence.categoryLabel ||
                      TICKET_EVIDENCE_CATEGORY_LABELS[category] ||
                      category;
                    return (
                      <div
                        key={evidence.id}
                        className="relative overflow-hidden rounded-xl border border-border bg-muted/20"
                      >
                        <button
                          type="button"
                          onClick={() => setEvidencePreviewTarget(evidence)}
                          title={`Lihat detail ${evidence.fileName}`}
                          aria-label={`Lihat detail ${evidence.fileName}`}
                          className="block w-full cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={evidence.fileUrl}
                            alt={evidence.fileName}
                            loading="lazy"
                            className="aspect-[4/3] w-full bg-black object-contain"
                          />
                        </button>
                        {canDeleteEvidence ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Hapus ${evidence.fileName}`}
                            className="absolute right-2 top-2 bg-black/55 text-white hover:bg-black/70 hover:text-white"
                            disabled={deletingEvidenceId === evidence.id}
                            onClick={() => {
                              setEvidenceDeleteError("");
                              setEvidenceDeleteTarget(evidence);
                            }}
                          >
                            {deletingEvidenceId === evidence.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="size-3.5" />
                            )}
                          </Button>
                        ) : null}
                        <div className="border-t border-border/70 bg-background/60 px-2.5 py-2">
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                            <Badge
                              variant={
                                category ===
                                TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER
                                  ? "secondary"
                                  : category ===
                                      TICKET_EVIDENCE_CATEGORIES.PENDUKUNG
                                    ? "info"
                                    : "outline"
                              }
                              className="text-[10px]"
                            >
                              {categoryLabel}
                            </Badge>
                            {evidence.mapUrl ? (
                              <a
                                href={evidence.mapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-semibold text-primary hover:underline"
                              >
                                Maps
                              </a>
                            ) : null}
                          </div>
                          <p className="truncate text-[11px] font-medium text-foreground">
                            {evidence.fileName}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {formatDateTime(evidence.createdAt)}
                            {evidence.uploadedBy?.name
                              ? ` · ${evidence.uploadedBy.name}`
                              : ""}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <TicketWorkActivities
            ticket={ticket}
            canManage={canManageWorkActivities}
            coords={coords}
          />

          {(ticket.materialUsages.length > 0 ||
            materialReturns.length > 0 ||
            canEditMaterialNow ||
            canMutateInventory) && (
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <div>
                  <CardTitle>Transaksi Penggunaan Material</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {ticket.status === "DONE"
                      ? "Stok material gudang kantor telah dikurangi dan tercatat pada riwayat transaksi inventaris. Material reseller tidak mengurangi stok gudang kantor."
                      : "Pengisian material belum mengurangi stok. Stok baru dikurangi saat tiket berubah menjadi DONE."}
                  </p>
                </div>
                <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                  <Badge variant="outline">
                    Gudang: {totalMaterialSummary.office.count} item
                    {totalMaterialSummary.office.summaryText
                      ? ` · ${totalMaterialSummary.office.summaryText}`
                      : ""}
                  </Badge>
                  <Badge variant="outline">
                    Reseller: {totalMaterialSummary.reseller.count} item
                    {totalMaterialSummary.reseller.summaryText
                      ? ` · ${totalMaterialSummary.reseller.summaryText}`
                      : ""}
                  </Badge>
                  {canEditMaterialNow ? (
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
                    material dari gudang kantor atau gudang reseller di bawah
                    ini, atau selesaikan tiket dengan mencentang{" "}
                    <strong>Tidak Menggunakan Material</strong> dan mengisi{" "}
                    <strong>Catatan Pekerjaan</strong>.
                  </p>
                ) : null}

                {officeUsages.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Material Gudang Kantor (GPN)
                    </p>
                    <div className="overflow-hidden rounded-xl border border-border">
                      <ul className="divide-y divide-border">
                        {officeUsages.map((usage) => renderUsageRow(usage))}
                      </ul>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2.5 text-xs">
                        <span className="font-medium text-muted-foreground">
                          Total Material Gudang
                        </span>
                        <span className="font-stat font-semibold text-foreground">
                          {totalMaterialSummary.office.count} item
                          {totalMaterialSummary.office.summaryText
                            ? ` (${totalMaterialSummary.office.summaryText})`
                            : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : null}

                {resellerUsages.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Material Gudang Reseller
                    </p>
                    <div className="overflow-hidden rounded-xl border border-border">
                      <ul className="divide-y divide-border">
                        {resellerUsages.map((usage) => renderUsageRow(usage))}
                      </ul>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2.5 text-xs">
                        <span className="font-medium text-muted-foreground">
                          Total Material Reseller
                        </span>
                        <span className="font-stat font-semibold text-foreground">
                          {totalMaterialSummary.reseller.count} item
                          {totalMaterialSummary.reseller.summaryText
                            ? ` (${totalMaterialSummary.reseller.summaryText})`
                            : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : null}

                {requiresCorrectionReason && canCorrectMaterial ? (
                  <div className="space-y-1 rounded-xl border border-warning/25 bg-warning-soft px-3.5 py-2.5">
                    <label className="block text-xs font-semibold text-foreground">
                      Alasan Koreksi Material (Wajib)
                    </label>
                    <input
                      type="text"
                      value={correctionReason}
                      onChange={(event) =>
                        setCorrectionReason(event.target.value)
                      }
                      placeholder="Contoh: salah input jumlah material"
                      className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                    />
                    <p className="text-[11px] text-warning">
                      Perubahan setelah DONE hanya dapat dilakukan SUPER ADMIN dan
                      akan tercatat pada audit serta riwayat transaksi stok.
                    </p>
                  </div>
                ) : null}

                {canEditMaterialNow ? (
                  <form
                    onSubmit={handleSaveMaterials}
                    className="space-y-3 border-t border-border pt-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-heading text-xs font-semibold uppercase tracking-wide text-foreground">
                        {requiresCorrectionReason
                          ? "Tambah Material Setelah DONE"
                          : "Tambah Material"}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddDraftRow}
                      >
                        <Plus className="size-3.5" />
                        + Tambah Baris
                      </Button>
                    </div>

                    {materialsLoadError ? (
                      <div className="rounded-xl border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger">
                        {materialsLoadError}
                      </div>
                    ) : null}

                    <div className="min-w-0 space-y-3">
                      {draftRows.map((row, index) => (
                        <div
                          key={row.key}
                          className="min-w-0 space-y-3 rounded-xl border border-border bg-background/50 p-3.5"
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

                          {renderMaterialFields(
                            row,
                            (patch) => {
                              if (Object.prototype.hasOwnProperty.call(patch, "source")) {
                                handleChangeSource(index, patch.source);
                                return;
                              }
                              updateDraftRow(index, patch);
                            },
                            { rowIndex: index }
                          )}
                        </div>
                      ))}
                    </div>

                    {materialError ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{materialError}</span>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Material Baru
                      </span>

                      <Button
                        type="submit"
                        size="sm"
                        className="w-full justify-center sm:w-auto"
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
                    </div>
                  </form>
                ) : null}

                <div className="space-y-3 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-heading text-xs font-semibold uppercase tracking-wide text-foreground">
                        Pengembalian Material
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Material yang dibawa kembali ke gudang kantor (mis.
                        modem lama hasil pergantian) akan menambah stok
                        gudang tujuan.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        {materialReturns.length} pengembalian
                      </Badge>
                      {canEditMaterialNow ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setReturnError("");
                            setReturnFormOpen((prev) => !prev);
                          }}
                        >
                          <Undo2 className="size-3.5" />
                          Kembalikan Material
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {materialReturns.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-border">
                      <ul className="divide-y divide-border">
                        {materialReturns.map((materialReturn) =>
                          renderReturnRow(materialReturn)
                        )}
                      </ul>
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-border bg-muted/25 px-4 py-3 text-xs text-muted-foreground">
                      Belum ada material yang dikembalikan dari tiket ini.
                    </p>
                  )}

                  {canEditMaterialNow && returnFormOpen ? (
                    <form
                      onSubmit={handleSaveReturn}
                      className="min-w-0 space-y-3 rounded-xl border border-border bg-background/50 p-3.5"
                    >
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Undo2 className="size-3.5 text-primary" />
                        Form Pengembalian Material
                      </p>

                      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="min-w-0 space-y-1">
                          <label className="block text-xs font-semibold text-foreground">
                            Material yang Dikembalikan
                          </label>
                          <SearchableCombobox
                            value={returnDraft.itemId}
                            onChange={(val) =>
                              setReturnDraft((prev) => ({
                                ...prev,
                                itemId: val,
                                notes: "",
                              }))
                            }
                            onSearchChange={handleMaterialSearchChange}
                            options={returnItemComboboxOptions}
                            loading={loadingMaterials}
                            placeholder="Cari material yang dikembalikan..."
                            searchPlaceholder="Ketik nama atau kode material..."
                            emptyText="Material tidak ditemukan."
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <label className="block text-xs font-semibold text-foreground">
                            Gudang Tujuan
                          </label>
                          <SearchableCombobox
                            value={returnDraft.locationId}
                            onChange={(val) =>
                              setReturnDraft((prev) => ({
                                ...prev,
                                locationId: val,
                              }))
                            }
                            options={returnLocationComboboxOptions}
                            placeholder="Pilih gudang kantor tujuan..."
                            searchPlaceholder="Cari nama gudang kantor..."
                            emptyText="Gudang kantor tidak ditemukan."
                          />
                        </div>

                        <div className="min-w-0 space-y-1">
                          <label className="block text-xs font-semibold text-foreground">
                            Terkait Pemakaian (Opsional)
                          </label>
                          <select
                            value={returnDraft.sourceUsageId}
                            onChange={(event) =>
                              setReturnDraft((prev) => ({
                                ...prev,
                                sourceUsageId: event.target.value,
                              }))
                            }
                            className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                          >
                            <option value="">Tanpa kaitan pemakaian</option>
                            {ticket.materialUsages.map((usage) => (
                              <option key={usage.id} value={usage.id}>
                                {usage.item?.name || usage.materialName || "Material"} ({usage.quantity} {usage.item?.unit || ""})
                                {usage.notes ? ` · SN: ${usage.notes}` : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <label className="block text-xs font-semibold text-foreground">
                            Jumlah Dikembalikan
                            {(() => {
                              const selected = materialItems.find(
                                (item) => item.id === returnDraft.itemId
                              );
                              return selected ? ` (${selected.unit})` : "";
                            })()}
                          </label>
                          <input
                            type="number"
                            min="0.001"
                            step="0.001"
                            value={returnDraft.quantity}
                            onChange={(event) =>
                              setReturnDraft((prev) => ({
                                ...prev,
                                quantity: event.target.value,
                              }))
                            }
                            placeholder="0"
                            className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                          />
                        </div>

                        {(() => {
                          const selected = materialItems.find(
                            (item) => item.id === returnDraft.itemId
                          );
                          const isModemReturn =
                            selected?.name?.toLowerCase().includes("modem") ||
                            selected?.categoryName
                              ?.toLowerCase()
                              .includes("modem");

                          if (!isModemReturn) {
                            return (
                              <div className="min-w-0 space-y-1 sm:col-span-2">
                                <label className="block text-xs font-semibold text-foreground">
                                  Catatan / Kondisi Barang (Opsional)
                                </label>
                                <input
                                  type="text"
                                  value={returnDraft.notes}
                                  onChange={(event) =>
                                    setReturnDraft((prev) => ({
                                      ...prev,
                                      notes: event.target.value,
                                    }))
                                  }
                                  placeholder="Contoh: modem lama hasil pergantian, kondisi baik"
                                  className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                                />
                              </div>
                            );
                          }

                          const qty = Number(returnDraft.quantity);
                          const snCount =
                            Number.isInteger(qty) && qty > 0
                              ? Math.min(qty, 100)
                              : 1;
                          const snValues = String(returnDraft.notes || "")
                            .split(/[,\n]/)
                            .map((serial) => serial.trim());

                          return (
                            <div className="min-w-0 space-y-1.5 sm:col-span-2">
                              <label className="block text-xs font-semibold text-foreground">
                                SN Modem yang Dikembalikan (Wajib — {snCount} unit)
                              </label>
                              <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-2">
                                {Array.from({ length: snCount }).map(
                                  (_, snIndex) => (
                                    <SerialScanInput
                                      key={snIndex}
                                      value={snValues[snIndex] || ""}
                                      onChange={(value) => {
                                        const next = Array.from(
                                          { length: snCount },
                                          (_, i) => snValues[i] || ""
                                        );
                                        next[snIndex] = value;
                                        setReturnDraft((prev) => ({
                                          ...prev,
                                          notes: next.join(", "),
                                        }));
                                      }}
                                      placeholder={`SN Modem ${snIndex + 1} (contoh: ZTEG12345678)`}
                                      ariaLabel={`SN Modem dikembalikan unit ${snIndex + 1}`}
                                      className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                                      scannerTitle={`Scan Barcode Modem Dikembalikan — Unit ${snIndex + 1}`}
                                    />
                                  )
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {returnError ? (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2 text-xs text-danger"
                        >
                          <AlertCircle className="mt-0.5 size-4 shrink-0" />
                          <span>{returnError}</span>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setReturnError("");
                            setReturnFormOpen(false);
                          }}
                          disabled={returnSaving}
                        >
                          Batal
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={returnSaving}
                        >
                          {returnSaving ? (
                            <>
                              <Loader2 className="size-3.5 animate-spin" />
                              Menyimpan...
                            </>
                          ) : (
                            <>
                              <Undo2 className="size-3.5" />
                              Simpan Pengembalian
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  ) : null}
                </div>

                {ticket.status === "DONE" && canCorrectMaterial && ticket.noMaterialNote ? (
                  <div className="space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-semibold text-foreground">
                      Koreksi Catatan Tidak Menggunakan Material
                    </p>
                    <textarea
                      value={noMaterialNoteDraft}
                      onChange={(event) =>
                        setNoMaterialNoteDraft(event.target.value)
                      }
                      rows={3}
                      className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                    />
                    <input
                      type="text"
                      value={noMaterialNoteReason}
                      onChange={(event) =>
                        setNoMaterialNoteReason(event.target.value)
                      }
                      placeholder="Alasan koreksi catatan (wajib)"
                      className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                    />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveNoMaterialNote}
                        disabled={savingNoMaterialNote}
                      >
                        {savingNoMaterialNote
                          ? "Menyimpan..."
                          : "Simpan Catatan"}
                      </Button>
                    </div>
                  </div>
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
                      className="w-full justify-center sm:w-auto"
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

          <Card
            id="catatan-pekerjaan"
            className={
              workNotesHighlighted
                ? "scroll-mt-24 ring-2 ring-primary/40 transition-shadow"
                : "scroll-mt-24 transition-shadow"
            }
          >
            <CardHeader>
              <CardTitle>Catatan Pekerjaan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {canEditNotes ? (
                <>
                  {ticket.status === "DONE" ? (
                    <div className="rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[11px] leading-relaxed text-warning">
                      Mode koreksi tiket DONE. Perubahan catatan akan tercatat
                      di riwayat dan audit log.
                    </div>
                  ) : null}
                  <textarea
                    ref={workNotesRef}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={4}
                    placeholder="Tulis progres atau keterangan pekerjaan... Contoh: SPLIS ULANG"
                    className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                  />
                  {ticket.status === "DONE" ? (
                    <div className="space-y-1">
                      <label
                        htmlFor="notes-correction-reason"
                        className="block text-xs font-semibold text-foreground"
                      >
                        Alasan Koreksi <span className="text-danger">*</span>
                      </label>
                      <input
                        id="notes-correction-reason"
                        type="text"
                        value={notesCorrectionReason}
                        onChange={(event) =>
                          setNotesCorrectionReason(event.target.value)
                        }
                        placeholder="Contoh: koreksi catatan pekerjaan teknisi"
                        disabled={savingNotes}
                        className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </div>
                  ) : null}
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      className="w-full justify-center sm:w-auto"
                      onClick={handleSaveNotes}
                      disabled={savingNotes}
                    >
                      {savingNotes
                        ? "Menyimpan..."
                        : ticket.status === "DONE"
                          ? "Simpan Koreksi"
                          : "Simpan Catatan"}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="whitespace-pre-line text-sm text-muted-foreground">
                  {ticket.generalNotes ||
                    ticket.noMaterialNote ||
                    "Belum ada catatan pekerjaan."}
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
                          {TICKET_ACTIVITY_LABELS[activity.action] ||
                            activity.action}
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

        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:overscroll-contain">
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Status &amp; Pelaksana</CardTitle>
              </CardHeader>
            <CardContent className="p-0 sm:p-0">
              {hasTicketActions ? (
                <div className="hidden border-b border-border p-4 lg:block sm:p-5">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Aksi Tiket
                  </p>
                  <div className="flex flex-col gap-2">
                    {renderTicketActionButtons({ fullWidth: true })}
                  </div>
                </div>
              ) : null}
              <div className="p-4 sm:p-5">
              <dl className="space-y-3.5">
                <DetailRow
                  label="STATUS"
                  value={
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={ticket.status} />
                      {ticket.status === "DONE" ? (
                        <Badge variant="outline" className="text-[10px]">
                          TUTUP BUKU
                        </Badge>
                      ) : null}
                    </div>
                  }
                />
                <DetailRow
                  label="PERIODE"
                  value={ticket.periodLabel || ticket.periodKey}
                />
                <DetailRow
                  label="BROADCAST"
                  value={ticket.broadcastEnabled === false ? "Nonaktif" : "Aktif"}
                />
                {isCancelled ? (
                  <div className="space-y-1 rounded-lg border border-danger/25 bg-danger-soft/40 p-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-danger">
                      ALASAN PEMBATALAN
                    </p>
                    <p className="text-xs font-medium text-foreground">
                      {ticket.cancelledReason || "-"}
                    </p>
                    {ticket.cancelledByName || ticket.cancelledAt ? (
                      <p className="text-[11px] text-muted-foreground">
                        {ticket.cancelledByName || "-"}
                        {ticket.cancelledAt
                          ? ` • ${formatDateTime(ticket.cancelledAt)}`
                          : ""}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <DetailRow label="TGL" value={formatDate(ticket.ticketDate)} />
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Petugas Pelaksana
                  </p>
                  {assignmentHistory.length === 0 ? (
                    <p className="text-sm text-foreground">Belum ditugaskan</p>
                  ) : (
                    <ul className="space-y-2">
                      {assignmentHistory.map((assignment) => (
                        <li
                          key={assignment.id}
                          className="rounded-lg border border-border bg-muted/20 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="block truncate text-sm font-medium text-foreground">
                                {assignment.technician?.name || "-"}
                              </span>
                              {assignment.technician?.roleName ? (
                                <span className="block text-[10px] font-medium text-muted-foreground">
                                  {assignment.technician.roleName ===
                                  "HELPDESK"
                                    ? "Helpdesk"
                                    : assignment.technician.roleName ===
                                        "TEKNISI"
                                      ? "Teknisi"
                                      : assignment.technician.roleName}
                                </span>
                              ) : null}
                            </div>
                            <Badge
                              variant={
                                assignment.status === "DIAMBIL"
                                  ? "success"
                                  : assignment.status === "SELESAI"
                                    ? "secondary"
                                    : "warning"
                              }
                              className="shrink-0 text-[10px]"
                            >
                              {assignment.status === "DIAMBIL"
                                ? "PIC Aktif"
                                : assignment.status === "SELESAI"
                                  ? "Selesai"
                                  : assignment.status === "DIBATALKAN"
                                    ? "Handover"
                                    : "Ditugaskan"}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {assignment.status === "DIAMBIL"
                              ? "Sedang menangani tiket"
                              : assignment.status === "SELESAI"
                                ? "Pekerjaan selesai"
                                : assignment.status === "DIBATALKAN"
                                  ? "Dialihkan melalui handover"
                                  : "Ditugaskan"}
                          </p>
                          {assignment.notes ? (
                            <p className="mt-1.5 whitespace-pre-line rounded-md bg-background/70 px-2 py-1.5 text-[11px] text-foreground">
                              <span className="font-semibold">
                                Catatan Serah Terima:
                              </span>{" "}
                              {assignment.notes}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {canAssignTechnicians ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setAddTechnicianOpen(true)}
                    >
                      <UserPlus className="size-4" />
                      Tambah Petugas
                    </Button>
                  ) : null}
                </div>
                <DetailRow
                  label="DIBUAT OLEH"
                  value={ticket.createdBy?.name || "-"}
                />
                <DetailRow
                  label="DIBUAT"
                  value={formatDateTime(ticket.createdAt)}
                />
              </dl>
              </div>
            </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmAction === "complete"}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title="Ajukan Verifikasi Tiket?"
        description={
          ticket.materialUsages.length === 0
            ? "Tiket belum memiliki pemakaian material. Centang konfirmasi Tidak Menggunakan Material dan pastikan Catatan Pekerjaan sudah terisi untuk melanjutkan pengajuan verifikasi."
            : "Pastikan pekerjaan dan pemakaian material sudah benar. Tiket akan dikirim ke Helpdesk dengan status MENUNGGU VERIFIKASI. Stok material dan perubahan data pelanggan diproses setelah Helpdesk memverifikasi."
        }
        confirmLabel="Ajukan Verifikasi"
        variant="default"
        loading={actionLoading}
        errorMessage={actionError}
        confirmDisabled={
          ticket.materialUsages.length === 0 &&
          (!noMaterialConfirmed || !hasWorkNote)
        }
        onConfirm={handleAction}
      >
        {ticket.materialUsages.length === 0 ? (
          <div className="mt-3 space-y-3 overflow-hidden rounded-xl border border-border bg-background/60 p-3 text-xs">
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={noMaterialConfirmed}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setNoMaterialConfirmed(checked);
                  if (checked) {
                    focusWorkNotes();
                  }
                }}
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

            {noMaterialConfirmed ? (
              <button
                type="button"
                onClick={focusWorkNotes}
                className="w-full rounded-lg bg-background px-3 py-2 text-left text-[11px] leading-relaxed text-muted-foreground transition hover:ring-2 hover:ring-primary/30"
              >
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Pencil className="size-3.5" />
                  {hasWorkNote
                    ? "Lihat Catatan Pekerjaan"
                    : "Isi Catatan Pekerjaan"}
                </span>
                <span className="mt-0.5 block">
                  Keterangan pekerjaan diambil dari{" "}
                  <strong className="text-foreground">
                    Catatan Pekerjaan
                  </strong>
                  .{" "}
                  {hasWorkNote
                    ? "Catatan Pekerjaan sudah terisi dan akan disimpan bersama penyelesaian tiket."
                    : "Isi Catatan Pekerjaan terlebih dahulu (contoh: SPLIS ULANG) sebelum menyelesaikan tiket."}
                </span>
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
            <p className="font-semibold text-foreground">
              Tinjauan Pemakaian Material
            </p>
            <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
              {officeUsages.length > 0 ? (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Gudang Kantor (GPN) ·{" "}
                    {totalMaterialSummary.office.count} item
                  </p>
                  <ul className="mt-0.5 space-y-0.5 text-foreground">
                    {officeUsages.map((usage) => (
                      <li key={`review-office-${usage.id}`}>
                        {usage.item?.code ? `${usage.item.code} — ` : ""}
                        {usage.item?.name || usage.materialName || "Material"}
                        {usage.location?.name
                          ? ` (${usage.location.name})`
                          : ""}{" "}
                        · {usage.quantity} {usage.item?.unit || ""}
                      </li>
                    ))}
                  </ul>
                  {totalMaterialSummary.office.summaryText ? (
                    <p className="text-[11px] text-muted-foreground">
                      Total: {totalMaterialSummary.office.summaryText}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {resellerUsages.length > 0 ? (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Gudang Reseller · {totalMaterialSummary.reseller.count} item
                  </p>
                  <ul className="mt-0.5 space-y-0.5 text-foreground">
                    {resellerUsages.map((usage) => (
                      <li key={`review-reseller-${usage.id}`}>
                        {usage.item?.code ? `${usage.item.code} — ` : ""}
                        {usage.item?.name || usage.materialName || "Material"}
                        {usage.reseller?.name ||
                        usage.resellerName ||
                        usage.location?.name
                          ? ` (${usage.reseller?.name || usage.resellerName || usage.location?.name})`
                          : ""}{" "}
                        · {usage.quantity} {usage.item?.unit || usage.unit || ""}
                      </li>
                    ))}
                  </ul>
                  {totalMaterialSummary.reseller.summaryText ? (
                    <p className="text-[11px] text-muted-foreground">
                      Total: {totalMaterialSummary.reseller.summaryText}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Stok material gudang kantor akan dikurangi setelah Helpdesk
              memverifikasi tiket (DONE). Material reseller tidak mengurangi
              stok gudang kantor.
            </p>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmAction === "verify"}
        onOpenChange={(open) => {
          if (!open && !verificationLoading) setConfirmAction(null);
        }}
        title="Verifikasi Tiket Ini?"
        description="Pastikan hasil pekerjaan, dokumentasi, foto bukti, material, dan keterangan penyelesaian sudah sesuai. Status tiket akan menjadi DONE dan data pelanggan/stok diproses."
        confirmLabel="VERIFIKASI"
        variant="default"
        loading={verificationLoading}
        errorMessage={verificationError}
        onConfirm={handleVerify}
      />

      <ConfirmDialog
        open={confirmAction === "reject"}
        onOpenChange={(open) => {
          if (!open && !verificationLoading) setConfirmAction(null);
        }}
        title="Tolak Verifikasi Tiket?"
        description="Tiket akan dikembalikan ke status Verifikasi Ditolak dan petugas pelaksana menerima notifikasi beserta catatan perbaikan."
        confirmLabel="TOLAK VERIFIKASI"
        variant="destructive"
        loading={verificationLoading}
        confirmDisabled={!verificationRejectReason.trim()}
        errorMessage={verificationError}
        onConfirm={handleRejectVerification}
      >
        <div className="mt-3 space-y-1.5">
          <label
            htmlFor="verification-reject-reason"
            className="block text-xs font-semibold text-foreground"
          >
            Catatan Alasan Perbaikan <span className="text-danger">*</span>
          </label>
          <textarea
            id="verification-reject-reason"
            value={verificationRejectReason}
            onChange={(event) =>
              setVerificationRejectReason(event.target.value)
            }
            rows={3}
            disabled={verificationLoading}
            placeholder="Contoh: Foto bukti belum sesuai, mohon lengkapi dokumentasi pekerjaan."
            className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>
      </ConfirmDialog>

      <AddTechnicianDialog
        open={addTechnicianOpen}
        onOpenChange={setAddTechnicianOpen}
        ticketId={ticket.id}
        assignedTechnicianIds={activeAssignments.map((a) => a.technicianId)}
        onSaved={() => router.refresh()}
      />

      <HandoverTicketDialog
        open={handoverOpen}
        onOpenChange={setHandoverOpen}
        ticketId={ticket.id}
        currentUserId={currentUserId}
        actorRoleName={currentUserRoleName}
        excludedUserIds={activeAssignments.map((a) => a.technicianId)}
        onSaved={() => {
          if (isTechnician) {
            // Navigasi ulang + refresh agar daftar "Tiket Saya" tidak
            // menampilkan tiket yang sudah diserahterimakan.
            router.replace("/dashboard/tickets");
            router.refresh();
            return;
          }
          router.refresh();
        }}
      />

      <Dialog
        open={Boolean(evidencePreviewTarget)}
        onOpenChange={(open) => {
          if (!open) setEvidencePreviewTarget(null);
        }}
      >
        <DialogContent maxWidth="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Detail Foto Bukti</DialogTitle>
            <DialogDescription>
              {evidencePreviewTarget
                ? `${evidencePreviewTarget.fileName} · ${formatDateTime(
                    evidencePreviewTarget.createdAt
                  )}${
                    evidencePreviewTarget.uploadedBy?.name
                      ? ` · ${evidencePreviewTarget.uploadedBy.name}`
                      : ""
                  }`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {evidencePreviewTarget ? (
            <div className="overflow-hidden rounded-xl border border-border bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={evidencePreviewTarget.fileUrl}
                alt={evidencePreviewTarget.fileName}
                className="mx-auto max-h-[70dvh] w-auto max-w-full object-contain"
              />
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="flex-1 justify-center sm:flex-none"
              onClick={() => setEvidencePreviewTarget(null)}
            >
              <X className="size-4" />
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(evidenceDeleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingEvidenceId) {
            setEvidenceDeleteTarget(null);
            setEvidenceDeleteError("");
          }
        }}
        title="Hapus Foto Bukti?"
        description={
          evidenceDeleteTarget
            ? `Foto bukti "${evidenceDeleteTarget.fileName}" akan dihapus permanen dan tidak dapat dikembalikan.`
            : ""
        }
        confirmLabel="Hapus"
        variant="destructive"
        loading={Boolean(
          evidenceDeleteTarget &&
            deletingEvidenceId === evidenceDeleteTarget.id
        )}
        errorMessage={evidenceDeleteError}
        onConfirm={() => handleDeleteEvidence(evidenceDeleteTarget)}
      />

      <TicketEvidenceCamera
        open={evidenceDialogOpen}
        onOpenChange={setEvidenceDialogOpen}
        ticketId={ticket.id}
        ticketNumber={ticket.ticketNumber}
        initialCoords={coords}
        category={evidenceCategory}
        onSaved={() => router.refresh()}
      />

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
      {isCancelled ? (
        <Card className="border-danger/30 bg-danger-soft/30">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base text-danger">
              <Ban className="size-4" />
              Riwayat Pembatalan
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground">Dibatalkan oleh</p>
                <p className="font-semibold text-foreground">{ticket.cancelledByName || "-"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Waktu pembatalan</p>
                <p className="font-semibold text-foreground">
                  {ticket.cancelledAt ? formatDateTime(ticket.cancelledAt) : "-"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Status sebelumnya</p>
                <p className="font-semibold text-foreground">{ticket.cancelledFromStatus || "-"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Nomor tiket</p>
                <p className="font-stat font-semibold text-foreground">{ticket.ticketNumber}</p>
              </div>
            </div>
            <div className="rounded-lg border border-danger/20 bg-background/80 p-3">
              <p className="text-muted-foreground">Alasan pembatalan</p>
              <p className="mt-1 font-medium text-foreground">{ticket.cancelledReason || "-"}</p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <CancelTicketDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        ticket={ticket}
        onSuccess={(_data, msg) => {
          if (msg) toast.success(msg);
          router.refresh();
        }}
      />

      <PendingTicketDialog
        open={pendingOpen}
        onOpenChange={setPendingOpen}
        ticket={ticket}
        onSuccess={(_data, msg) => {
          if (msg) toast.success(msg);
          router.refresh();
        }}
      />
    </div>
  );
}
