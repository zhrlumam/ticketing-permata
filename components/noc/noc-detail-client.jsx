"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  Camera,
  ClipboardList,
  Clock,
  ImagePlus,
  Images,
  ListChecks,
  Loader2,
  MapPin,
  Monitor,
  Network,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField } from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  getCurrentCoordinates,
  watermarkPhotoFile,
} from "@/lib/photo-watermark";
import { NocCameraModal } from "@/components/noc/noc-camera-modal";
import { NocPhotoDialog } from "@/components/noc/noc-photo-dialog";
import {
  getNocDevicesQualityError,
  getNocTextQualityError,
} from "@/lib/noc-content-validation";
import { cn } from "@/lib/utils";

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const TEXTAREA_CLASS =
  "w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-60";

function formatReportDate(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return DATE_FORMATTER.format(new Date(Date.UTC(year, month - 1, day)));
}

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

function isValidIpv4(value) {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  return parts.every(
    (part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255
  );
}

function isValidIpv6(value) {
  if (!value.includes(":")) return false;
  try {
    const url = new URL(`http://[${value}]/`);
    return url.hostname.startsWith("[") && url.hostname.endsWith("]");
  } catch {
    return false;
  }
}

function isValidIp(value) {
  const parts = value.split("/");
  if (parts.length > 2) return false;

  const [address, prefix] = parts;
  const isV4 = isValidIpv4(address);
  const isV6 = !isV4 && isValidIpv6(address);
  if (!isV4 && !isV6) return false;
  if (prefix === undefined) return true;

  if (!/^\d{1,3}$/.test(prefix)) return false;
  const prefixLength = Number(prefix);
  return isV4 ? prefixLength <= 32 : prefixLength <= 128;
}

const NETWORK_ENTRY_TYPE_SUGGESTIONS = [
  "IP Address",
  "VLAN",
  "Subnet",
  "Gateway",
  "Lainnya",
];

function isIpEntryType(type) {
  const normalized = String(type || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  return (
    normalized === "ip" ||
    normalized === "ipaddress" ||
    normalized.startsWith("ipv")
  );
}

function isVlanEntryType(type) {
  return String(type || "").toLowerCase().includes("vlan");
}

function normalizeNetworkEntryType(type) {
  const raw = String(type || "").trim();
  const normalized = raw.toLowerCase().replace(/[\s_-]+/g, "");
  if (
    normalized === "ip" ||
    normalized === "ipaddress" ||
    normalized.startsWith("ipv")
  ) {
    return "IP Address";
  }
  if (normalized === "vlan") return "VLAN";
  if (normalized === "subnet") return "Subnet";
  if (normalized === "gateway") return "Gateway";
  return raw || "IP Address";
}

function isValidSubnet(value) {
  const raw = String(value || "").trim();
  if (!raw) return true;
  if (/^\/?\d{1,3}$/.test(raw)) {
    const prefixLength = Number(raw.replace("/", ""));
    return prefixLength >= 0 && prefixLength <= 128;
  }
  if (!isValidIpv4(raw)) return false;
  const binary = raw
    .split(".")
    .map((part) => Number(part).toString(2).padStart(8, "0"))
    .join("");
  return /^1*0*$/.test(binary);
}

function getNetworkEntryValidationError(type, value) {
  const normalizedType = normalizeNetworkEntryType(type);
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (normalizedType === "IP Address") {
    if (!isValidIp(raw)) {
      return `Format IP Address tidak valid: "${raw}". Gunakan IPv4 (contoh 10.20.0.5), IPv6 (contoh 2001:db8::1), atau CIDR (contoh 10.20.0.5/24). Jika ini VLAN, ubah Jenis menjadi VLAN.`;
    }
    return "";
  }
  if (normalizedType === "Subnet") {
    if (!isValidSubnet(raw)) {
      return `Format Subnet tidak valid: "${raw}". Gunakan prefix CIDR (contoh /24 atau 24) atau netmask IPv4 (contoh 255.255.255.0).`;
    }
    return "";
  }
  if (normalizedType === "Gateway") {
    if (!isValidIpv4(raw) && !isValidIpv6(raw)) {
      return `Format Gateway tidak valid: "${raw}". Gunakan IPv4 (contoh 10.20.0.1) atau IPv6 (contoh 2001:db8::1) tanpa prefix CIDR.`;
    }
    return "";
  }
  return "";
}

function formatNetworkTypeLabel(type) {
  const raw = String(type || "").trim();
  if (!raw) return "IP Address";
  if (raw.toLowerCase() === "ip") return "IP Address";
  if (raw.toLowerCase() === "lainnya") return "Lainnya";
  return raw;
}

function getNetworkTypeBadgeClass(type) {
  const normalized = String(type || "").trim().toLowerCase();
  if (isIpEntryType(normalized)) {
    return "border-info/25 bg-info-soft text-info";
  }
  if (normalized.includes("vlan")) {
    return "border-purple/25 bg-purple-soft text-purple";
  }
  if (normalized === "subnet") {
    return "border-success/25 bg-success-soft text-success";
  }
  if (normalized === "gateway") {
    return "border-warning/25 bg-warning-soft text-warning";
  }
  return "border-border bg-muted text-muted-foreground";
}

function getNetworkTypeDotClass(type) {
  const normalized = String(type || "").trim().toLowerCase();
  if (isIpEntryType(normalized)) return "bg-info";
  if (normalized.includes("vlan")) return "bg-purple";
  if (normalized === "subnet") return "bg-success";
  if (normalized === "gateway") return "bg-warning";
  return "bg-muted-foreground/50";
}

function getNetworkValueLabelClass(type) {
  const normalized = String(type || "").trim().toLowerCase();
  if (isIpEntryType(normalized)) return "text-info";
  if (normalized.includes("vlan")) return "text-purple";
  if (normalized === "subnet") return "text-success";
  if (normalized === "gateway") return "text-warning";
  return "text-muted-foreground";
}

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 12;

function createEmptyNetworkEntry() {
  return {
    type: "IP Address",
    value: "",
    subnet: "",
    gateway: "",
    note: "",
  };
}

function createEmptyReportForm() {
  return {
    workDescription: "",
    networkEntries: [createEmptyNetworkEntry()],
    devices: [""],
    revisionNote: "",
  };
}

function expandLegacyNetworkEntries(rawEntries = []) {
  const result = [];
  const seen = new Set();
  const push = (type, value, note = "") => {
    const trimmedType = String(type || "").trim() || "IP Address";
    const trimmedValue = String(value || "").trim();
    if (!trimmedValue) return;
    const key = `${trimmedType.toLowerCase()}:${trimmedValue.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      type: trimmedType,
      value: trimmedValue,
      subnet: "",
      gateway: "",
      note: String(note || ""),
    });
  };

  for (const entry of rawEntries) {
    if (!entry || typeof entry !== "object") continue;
    const note = entry.note || "";
    push(entry.type || "IP Address", entry.value, note);
    if (entry.subnet) {
      push("Subnet", entry.subnet, "");
    }
    if (entry.gateway) {
      push("Gateway", entry.gateway, "");
    }
  }
  return result;
}

function getReportNetworkEntries(report) {
  const entries = Array.isArray(report?.networkEntries)
    ? expandLegacyNetworkEntries(report.networkEntries)
    : [];
  if (entries.length > 0) {
    return entries;
  }
  const legacy = Array.isArray(report?.ipAddresses)
    ? report.ipAddresses
    : [];
  return legacy.map((ip) => ({
    type: "IP Address",
    value: ip,
    subnet: "",
    gateway: "",
    note: "",
  }));
}

function revokePendingImages(images = []) {
  images.forEach((image) => {
    if (image?.previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(image.previewUrl);
    }
  });
}

function sortReports(reports) {
  return [...reports].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

function getStatusMeta(status) {
  if (status === "SELESAI") return { label: "Selesai", variant: "success" };
  return { label: "Berlangsung", variant: "warning" };
}

export function NocDetailClient({
  activity: initialActivity,
  canManage = false,
}) {
  const toast = useToast();

  const [activity, setActivity] = useState(initialActivity);
  const [workDialogOpen, setWorkDialogOpen] = useState(false);
  const [reportForm, setReportForm] = useState(createEmptyReportForm);
  const [editingReportId, setEditingReportId] = useState(null);
  const [reportError, setReportError] = useState("");
  const [savingReport, setSavingReport] = useState(false);
  const [deletingReport, setDeletingReport] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [dialogAttachments, setDialogAttachments] = useState([]);
  const [pendingImages, setPendingImages] = useState([]);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState(null);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const fileInputRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [photoReport, setPhotoReport] = useState(null);
  const [confirmDeleteAttachment, setConfirmDeleteAttachment] = useState(null);

  const reports = useMemo(
    () => sortReports(activity.reports || []),
    [activity.reports]
  );
  const canEditWorks = canManage;

  function updateReportField(field, value) {
    setReportForm((prev) => ({ ...prev, [field]: value }));
  }

  function updateListField(field, index, value) {
    setReportForm((prev) => ({
      ...prev,
      [field]: prev[field].map((item, itemIndex) =>
        itemIndex === index ? value : item
      ),
    }));
  }

  function addListField(field) {
    if (field === "devices" && reportForm.devices.length >= 30) {
      setReportError("Perangkat maksimal 30 entri.");
      return;
    }
    setReportForm((prev) => ({
      ...prev,
      [field]: [...prev[field], ""],
    }));
  }

  function removeListField(field, index) {
    setReportForm((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function updateNetworkEntry(index, field, value) {
    setReportForm((prev) => ({
      ...prev,
      networkEntries: prev.networkEntries.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [field]: value } : entry
      ),
    }));
  }

  function addNetworkEntry() {
    if (reportForm.networkEntries.length >= 50) {
      setReportError("IP Address / VLAN maksimal 50 entri.");
      return;
    }
    setReportForm((prev) => ({
      ...prev,
      networkEntries: [...prev.networkEntries, createEmptyNetworkEntry()],
    }));
  }

  function removeNetworkEntry(index) {
    setReportForm((prev) => ({
      ...prev,
      networkEntries: prev.networkEntries.filter(
        (_, entryIndex) => entryIndex !== index
      ),
    }));
  }

  function resetReportForm() {
    setPendingImages((prev) => {
      revokePendingImages(prev);
      return [];
    });
    setDialogAttachments([]);
    setDeletingAttachmentId(null);
    setReportForm(createEmptyReportForm());
    setEditingReportId(null);
    setReportError("");
  }

  function openCreateWorkDialog() {
    resetReportForm();
    setWorkDialogOpen(true);
  }

  function handleStartEditReport(report) {
    const existingAttachments = Array.isArray(report.attachments)
      ? report.attachments
      : [];
    setEditingReportId(report.id);
    setPendingImages((prev) => {
      revokePendingImages(prev);
      return [];
    });
    setDialogAttachments(existingAttachments);
    setReportForm({
      workDescription: report.workDescription || "",
      networkEntries: (() => {
        const entries = getReportNetworkEntries(report);
        return entries.length > 0 ? entries : [createEmptyNetworkEntry()];
      })(),
      devices: report.devices?.length > 0 ? [...report.devices] : [""],
      revisionNote: report.revisionNote || "",
    });
    setReportError("");
    setWorkDialogOpen(true);
  }

  async function handlePickImages(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (files.length === 0) return;

    const remaining = MAX_ATTACHMENTS - dialogAttachments.length - pendingImages.length;
    if (remaining <= 0) {
      setReportError(`Maksimal ${MAX_ATTACHMENTS} gambar per pekerjaan.`);
      return;
    }

    const validFiles = [];
    let nextError = "";
    for (const file of files) {
      if (validFiles.length >= remaining) {
        nextError = `Maksimal ${MAX_ATTACHMENTS} gambar per pekerjaan.`;
        break;
      }
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
        nextError = `Format "${file.name}" tidak didukung. Gunakan JPG, PNG, atau WebP.`;
        continue;
      }
      if (file.size > MAX_IMAGE_SIZE) {
        nextError = `Ukuran "${file.name}" melebihi 10 MB.`;
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) {
      if (nextError) setReportError(nextError);
      return;
    }

    const coords = await getCurrentCoordinates();
    const label = activity?.title ? `NOC · ${activity.title}` : "NOC";
    const accepted = [];

    for (const file of validFiles) {
      try {
        const stampedFile = await watermarkPhotoFile(file, { coords, label });
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          file: stampedFile,
          previewUrl: URL.createObjectURL(stampedFile),
          caption: "",
        });
      } catch {
        if (!nextError) {
          nextError = `Gagal memberi watermark pada "${file.name}". Coba foto lain atau periksa izin browser.`;
        }
      }
    }

    if (accepted.length > 0) {
      setPendingImages((prev) => [...prev, ...accepted]);
    }
    setReportError(nextError);
  }

  function updatePendingImageCaption(id, caption) {
    setPendingImages((prev) =>
      prev.map((item) => (item.id === id ? { ...item, caption } : item))
    );
  }

  function removePendingImage(id) {
    setPendingImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) revokePendingImages([target]);
      return prev.filter((item) => item.id !== id);
    });
  }

  async function handleDeleteAttachment(attachment, reportIdOverride = null) {
    const targetReportId = reportIdOverride || editingReportId;
    if (!targetReportId) return;
    setDeletingAttachmentId(attachment.id);
    try {
      const response = await fetch(
        `/api/noc-reports/${targetReportId}/attachments/${attachment.id}`,
        { method: "DELETE" }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus gambar.");
        return;
      }

      setDialogAttachments((prev) =>
        prev.filter((item) => item.id !== attachment.id)
      );
      setActivity((prev) => ({
        ...prev,
        reports: (prev.reports || []).map((report) =>
          report.id === targetReportId
            ? {
                ...report,
                attachments: (report.attachments || []).filter(
                  (item) => item.id !== attachment.id
                ),
              }
            : report
        ),
      }));
      toast.success("Gambar berhasil dihapus.");
    } catch {
      toast.error("Terjadi kesalahan saat menghapus gambar.");
    } finally {
      setDeletingAttachmentId(null);
    }
  }

  function handleWorkDialogOpenChange(open) {
    if (savingReport) return;
    setWorkDialogOpen(open);
    if (!open) resetReportForm();
  }

  async function handleSubmitReport(event) {
    event.preventDefault();

    const workDescription = reportForm.workDescription.trim();
    const workError = getNocTextQualityError(workDescription, {
      label: "Nama / uraian pekerjaan",
      minLength: 10,
      guidance:
        "Jelaskan apa yang dikerjakan, misalnya: Konfigurasi VLAN 513 atau Perbaikan koneksi jaringan.",
    });
    if (workError) {
      setReportError(workError);
      return;
    }

    const devices = reportForm.devices
      .map((value) => value.trim())
      .filter(Boolean);
    const devicesError = getNocDevicesQualityError(devices);
    if (devicesError) {
      setReportError(devicesError);
      return;
    }

    const revisionNote = reportForm.revisionNote.trim();
    if (revisionNote) {
      const revisionError = getNocTextQualityError(revisionNote, {
        label: "Catatan",
        minLength: 3,
        required: false,
      });
      if (revisionError) {
        setReportError(revisionError);
        return;
      }
    }

    const networkEntries = reportForm.networkEntries
      .map((entry) => ({
        type: String(entry.type || "").trim() || "IP Address",
        value: String(entry.value || "").trim(),
        note: String(entry.note || "").trim(),
      }))
      .filter((entry) => entry.value);

    const invalidEntryError = networkEntries
      .map((entry) => getNetworkEntryValidationError(entry.type, entry.value))
      .find(Boolean);
    if (invalidEntryError) {
      setReportError(invalidEntryError);
      return;
    }

    setSavingReport(true);
    setReportError("");

    try {
      const isEditing = Boolean(editingReportId);
      const ipAddresses = [
        ...new Set(
          networkEntries
            .filter((entry) => isIpEntryType(entry.type))
            .map((entry) => entry.value)
        ),
      ];

      const response = await fetch(
        isEditing ? `/api/noc-reports/${editingReportId}` : "/api/noc-reports",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activityId: activity.id,
            workDescription,
            ipAddresses,
            networkEntries,
            devices,
            revisionNote,
          }),
        }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setReportError(payload.message || "Gagal menyimpan pekerjaan NOC.");
        return;
      }

      const saved = payload.data;
      const uploaded = [];
      const failed = [];
      const succeededIds = [];

      for (const pending of pendingImages) {
        const formData = new FormData();
        formData.append("file", pending.file, pending.file.name);
        formData.append("caption", pending.caption.trim());
        try {
          const uploadRes = await fetch(
            `/api/noc-reports/${saved.id}/attachments`,
            { method: "POST", body: formData }
          );
          const uploadPayload = await uploadRes.json().catch(() => ({}));
          if (!uploadRes.ok || !uploadPayload.success) {
            failed.push({
              ...pending,
              error: uploadPayload.message || "Gagal mengunggah gambar.",
            });
          } else {
            uploaded.push(uploadPayload.data);
            succeededIds.push(pending.id);
          }
        } catch {
          failed.push({ ...pending, error: "Gagal mengunggah gambar." });
        }
      }

      const savedReport = {
        ...saved,
        attachments: [...(saved.attachments || []), ...uploaded],
      };

      setActivity((prev) => {
        const nextReports = sortReports(
          isEditing
            ? (prev.reports || []).map((item) =>
                item.id === savedReport.id ? savedReport : item
              )
            : [...(prev.reports || []), savedReport]
        );
        return {
          ...prev,
          reports: nextReports,
          reportCount: nextReports.length,
        };
      });

      if (failed.length > 0) {
        revokePendingImages(
          pendingImages.filter((item) => succeededIds.includes(item.id))
        );
        setEditingReportId(savedReport.id);
        setDialogAttachments(savedReport.attachments);
        setPendingImages(failed);
        setReportError(
          `Pekerjaan sudah tersimpan, tetapi ${failed.length} gambar gagal diunggah: ${failed[0].error}`
        );
        toast.error("Sebagian gambar gagal diunggah.");
        return;
      }

      resetReportForm();
      setWorkDialogOpen(false);
      toast.success(
        isEditing
          ? "Pekerjaan berhasil diperbarui."
          : "Pekerjaan berhasil ditambahkan ke kegiatan ini."
      );
    } catch {
      setReportError("Terjadi kesalahan saat menyimpan pekerjaan NOC.");
    } finally {
      setSavingReport(false);
    }
  }

  async function handleConfirmDeleteReport() {
    if (!deletingReport) return;

    setDeleting(true);
    try {
      const response = await fetch(`/api/noc-reports/${deletingReport.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus pekerjaan NOC.");
        return;
      }

      setActivity((prev) => {
        const nextReports = (prev.reports || []).filter(
          (report) => report.id !== deletingReport.id
        );
        return {
          ...prev,
          reports: nextReports,
          reportCount: nextReports.length,
        };
      });
      if (editingReportId === deletingReport.id) {
        resetReportForm();
        setWorkDialogOpen(false);
      }
      setDeletingReport(null);
      toast.success("Pekerjaan berhasil dihapus.");
    } catch {
      toast.error("Terjadi kesalahan saat menghapus pekerjaan NOC.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Detail Kegiatan NOC"
        title={activity.title}
        description={
          canManage
            ? "Catat seluruh pekerjaan yang dikerjakan di lokasi kegiatan ini. Semua pekerjaan tersimpan di dalam satu kegiatan yang sama."
            : "Lihat informasi kegiatan dan seluruh pekerjaan yang dikerjakan tim NOC di lokasi ini."
        }
        badge={
          <>
            <Badge variant={getStatusMeta(activity.status).variant}>
              {getStatusMeta(activity.status).label}
            </Badge>
            <Badge variant="secondary">
              {canManage ? "NOC" : "SUPER ADMIN"}
            </Badge>
          </>
        }
        actions={
          <>
            <Link
              href="/dashboard/noc-form"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "w-full sm:w-auto"
              )}
            >
              <ArrowLeft className="size-4" />
              Kembali
            </Link>
            {canManage ? (
              <Button
                type="button"
                onClick={openCreateWorkDialog}
                className="w-full sm:w-auto"
              >
                <Plus className="size-4" />
                Tambah Pekerjaan
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Informasi Kegiatan</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <Briefcase className="size-3.5" />
                Nama Kegiatan
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-foreground">
                {activity.title}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <CalendarDays className="size-3.5" />
                Tanggal Kegiatan
              </dt>
              <dd className="mt-1 whitespace-nowrap text-sm font-semibold text-foreground">
                {formatReportDate(activity.activityDate)}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <MapPin className="size-3.5" />
                Lokasi
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-foreground">
                {activity.location || "-"}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <dt className="text-[11px] font-medium text-muted-foreground">
                Nama NOC
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-foreground">
                {activity.createdByName || "-"}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <dt className="text-[11px] font-medium text-muted-foreground">
                Status Kegiatan
              </dt>
              <dd className="mt-1.5">
                <Badge variant={getStatusMeta(activity.status).variant}>
                  {getStatusMeta(activity.status).label}
                </Badge>
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <ListChecks className="size-3.5" />
                Jumlah Pekerjaan
              </dt>
              <dd className="mt-1 text-sm font-semibold text-foreground">
                {reports.length} pekerjaan
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5 sm:col-span-2 lg:col-span-3">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <ClipboardList className="size-3.5" />
                Keterangan Kegiatan
              </dt>
              <dd className="mt-1 whitespace-pre-line break-words text-sm text-foreground">
                {activity.description || "-"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <CardTitle>Daftar Pekerjaan</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {canEditWorks
                ? "Pekerjaan ditampilkan berdasarkan waktu input. Tambahkan pekerjaan sebanyak yang diperlukan dalam kegiatan ini."
                : "Pekerjaan yang dikerjakan pada kegiatan ini, berdasarkan waktu input."}
            </p>
          </div>
          <Badge variant="secondary">{reports.length} pekerjaan</Badge>
        </CardHeader>

        <CardContent className="space-y-4 p-4 sm:p-5">
          {reports.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="Belum ada pekerjaan di kegiatan ini"
              description={
                canEditWorks
                  ? "Klik tombol Tambah Pekerjaan untuk mencatat pekerjaan yang dikerjakan, misalnya konfigurasi VLAN, penambahan IP Address, atau pengujian koneksi."
                  : "Pekerjaan akan tampil setelah tim NOC mengisinya."
              }
              className="py-10"
            />
          ) : (
            <div className="space-y-3">
              {reports.map((report, index) => {
                const networkEntries = getReportNetworkEntries(report);
                const devices = report.devices || [];
                const attachments = report.attachments || [];
                const hasDetails =
                  networkEntries.length > 0 ||
                  devices.length > 0 ||
                  Boolean(report.revisionNote) ||
                  attachments.length > 0;

                return (
                  <div
                    key={report.id}
                    className="rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/25 sm:p-4"
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-3">
                      <span className="hidden size-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-xs font-semibold text-primary sm:flex">
                        {index + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-2 sm:block">
                              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-soft text-[11px] font-semibold text-primary sm:hidden">
                                {index + 1}
                              </span>
                              <p className="whitespace-pre-line break-words text-sm font-semibold leading-snug text-foreground">
                                {report.workDescription}
                              </p>
                            </div>
                            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                              <Clock className="size-3.5 shrink-0" />
                              <span>
                                Waktu Input: {formatDateTime(report.createdAt)}
                              </span>
                            </p>
                          </div>

                          {canEditWorks ? (
                            <div className="grid w-full shrink-0 grid-cols-3 gap-2 self-start sm:flex sm:w-auto sm:items-center sm:gap-0.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setPhotoReport(report)}
                                disabled={savingReport || deleting}
                                aria-label="Upload foto pekerjaan NOC"
                                title="Upload Foto / Galeri"
                                className="h-10 w-full justify-center gap-1.5 rounded-lg px-2 text-xs text-primary hover:bg-brand-soft sm:h-9 sm:w-auto sm:border-transparent sm:bg-transparent sm:px-2.5 sm:shadow-none"
                              >
                                <Camera className="size-3.5" />
                                Foto
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleStartEditReport(report)}
                                disabled={savingReport || deleting}
                                aria-label="Edit pekerjaan NOC"
                                title="Edit pekerjaan"
                                className="h-10 w-full justify-center gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground sm:h-9 sm:w-auto sm:border-transparent sm:bg-transparent sm:px-2.5 sm:shadow-none"
                              >
                                <Pencil className="size-3.5" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setDeletingReport(report)}
                                disabled={savingReport || deleting}
                                aria-label="Hapus pekerjaan NOC"
                                title="Hapus pekerjaan"
                                className="h-10 w-full justify-center gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:bg-danger-soft hover:text-danger sm:h-9 sm:w-auto sm:border-transparent sm:bg-transparent sm:px-2.5 sm:shadow-none"
                              >
                                <Trash2 className="size-3.5" />
                                Hapus
                              </Button>
                            </div>
                          ) : null}
                        </div>

                        {hasDetails ? (
                          <div className="mt-3 space-y-4 rounded-xl border border-border/60 bg-muted/25 px-3.5 py-3.5 text-xs">
                            {networkEntries.length > 0 ? (
                              <div className="min-w-0">
                                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  <Network className="size-3.5" />
                                  IP Address / VLAN
                                </p>
                                <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2">
                                  {networkEntries.map((entry, entryIndex) => (
                                    <div
                                      key={`${entry.type}-${entry.value}-${entryIndex}`}
                                      className="min-w-0 rounded-xl border border-border/60 bg-card p-3"
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <Badge
                                          variant="outline"
                                          className={`shrink-0 px-2 py-0.5 text-[10px] font-semibold ${getNetworkTypeBadgeClass(
                                            entry.type
                                          )}`}
                                        >
                                          {formatNetworkTypeLabel(entry.type)}
                                        </Badge>
                                        <span className="break-all font-mono text-xs font-semibold text-foreground">
                                          {entry.value}
                                        </span>
                                      </div>
                                      {entry.note ? (
                                        <p className="mt-2 whitespace-pre-line break-words text-[11px] text-muted-foreground">
                                          {entry.note}
                                        </p>
                                      ) : null}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : null}

                            {devices.length > 0 || report.revisionNote ? (
                              <div
                                className={`grid gap-4 sm:grid-cols-2 ${
                                  networkEntries.length > 0
                                    ? "border-t border-border/60 pt-3.5"
                                    : ""
                                }`}
                              >
                                {devices.length > 0 ? (
                                  <div className="min-w-0">
                                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                      <Monitor className="size-3.5" />
                                      Perangkat
                                    </p>
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                      {devices.map((device, deviceIndex) => (
                                        <Badge
                                          key={`${device}-${deviceIndex}`}
                                          variant="outline"
                                          className="bg-card px-2 py-0.5 text-[10px] font-medium"
                                        >
                                          {device}
                                        </Badge>
                                      ))}
                                    </div>
                                  </div>
                                ) : null}

                                {report.revisionNote ? (
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                      Catatan
                                    </p>
                                    <p className="mt-2 whitespace-pre-line break-words text-[11px] text-foreground">
                                      {report.revisionNote}
                                    </p>
                                    <p className="mt-1 text-[10px] text-muted-foreground">
                                      Diperbarui{" "}
                                      {formatDateTime(report.updatedAt)}
                                    </p>
                                  </div>
                                ) : null}
                              </div>
                            ) : null}

                            {attachments.length > 0 ? (
                              <div
                                className={`min-w-0 ${
                                  networkEntries.length > 0 ||
                                  devices.length > 0 ||
                                  report.revisionNote
                                    ? "border-t border-border/60 pt-3.5"
                                    : ""
                                }`}
                              >
                                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  <ImagePlus className="size-3.5" />
                                  Gambar ({attachments.length})
                                </p>
                                <div className="mt-2 grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                                  {attachments.map((attachment) => (
                                    <div
                                      key={attachment.id}
                                      className="group relative overflow-hidden rounded-xl border border-border bg-card text-left transition hover:border-primary/40"
                                    >
                                      {canEditWorks ? (
                                        <button
                                          type="button"
                                          disabled={
                                            deletingAttachmentId ===
                                            attachment.id
                                          }
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setConfirmDeleteAttachment({
                                              attachment,
                                              reportId: report.id,
                                            });
                                          }}
                                          aria-label="Hapus foto"
                                          title="Hapus foto"
                                          className="absolute top-2 right-2 z-10 inline-flex size-7 items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-sm transition hover:bg-danger disabled:opacity-50"
                                        >
                                          {deletingAttachmentId ===
                                          attachment.id ? (
                                            <Loader2 className="size-3.5 animate-spin" />
                                          ) : (
                                            <Trash2 className="size-3.5" />
                                          )}
                                        </button>
                                      ) : null}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewAttachment(attachment)
                                        }
                                        className="block w-full text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/15"
                                        title={
                                          attachment.caption ||
                                          attachment.fileName ||
                                          "Lihat gambar"
                                        }
                                      >
                                        <img
                                          src={attachment.fileUrl}
                                          alt={
                                            attachment.caption ||
                                            attachment.fileName ||
                                            "Gambar pekerjaan NOC"
                                          }
                                          className="aspect-video w-full bg-muted/40 object-contain p-1"
                                          loading="lazy"
                                        />
                                        <span className="block line-clamp-2 break-words border-t border-border/60 px-2.5 py-2 text-[11px] text-muted-foreground">
                                          {attachment.caption ||
                                            attachment.fileName ||
                                            "Lihat gambar"}
                                        </span>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(previewAttachment)}
        onOpenChange={(open) => {
          if (!open) setPreviewAttachment(null);
        }}
      >
        <DialogContent maxWidth="max-w-4xl" className="p-3 sm:p-4">
          <DialogHeader className="mb-3 pr-10">
            <DialogTitle className="text-sm sm:text-base">
              {previewAttachment?.caption ||
                previewAttachment?.fileName ||
                "Gambar Pekerjaan"}
            </DialogTitle>
            {previewAttachment?.caption && previewAttachment?.fileName ? (
              <DialogDescription>{previewAttachment.fileName}</DialogDescription>
            ) : null}
          </DialogHeader>
          {previewAttachment ? (
            <img
              src={previewAttachment.fileUrl}
              alt={
                previewAttachment.caption ||
                previewAttachment.fileName ||
                "Gambar pekerjaan NOC"
              }
              className="max-h-[72vh] w-full rounded-xl bg-muted/40 object-contain"
            />
          ) : null}
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewAttachment(null)}
            >
              Tutup
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={workDialogOpen} onOpenChange={handleWorkDialogOpenChange}>
        <DialogContent maxWidth="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingReportId ? "Edit Pekerjaan" : "Tambah Pekerjaan"}
            </DialogTitle>
            <DialogDescription>
              {editingReportId
                ? "Perbarui catatan pekerjaan pada kegiatan ini."
                : `Tambahkan pekerjaan yang dikerjakan pada kegiatan "${activity.title}". Waktu input tercatat otomatis saat disimpan.`}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitReport} className="space-y-4">
            <FormField
              htmlFor="noc-report-description"
              label="Nama / Uraian Pekerjaan"
              required
              hint="Tulis jelas apa yang dikerjakan, perangkat/lokasi, dan hasilnya (minimal 10 karakter). Contoh: Konfigurasi VLAN 513 pada Switch Management, Perbaikan koneksi jaringan lab komputer."
            >
              <textarea
                id="noc-report-description"
                value={reportForm.workDescription}
                onChange={(e) =>
                  updateReportField("workDescription", e.target.value)
                }
                placeholder="Contoh: Konfigurasi VLAN 513 pada Switch Management..."
                rows={3}
                maxLength={2000}
                disabled={savingReport}
                required
                className={TEXTAREA_CLASS}
              />
              <p className="mt-1 text-right text-[10px] text-muted-foreground">
                {reportForm.workDescription.trim().length}/2000 karakter
              </p>
            </FormField>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Network className="size-3.5 shrink-0" />
                    IP Address / VLAN
                    <span className="font-normal text-muted-foreground">
                      (opsional)
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Pilih jenisnya: IP Address, VLAN, Subnet, Gateway, atau
                    Lainnya. Boleh lebih dari satu entri.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addNetworkEntry}
                  disabled={savingReport}
                  className="w-full shrink-0 sm:w-auto"
                >
                  <Plus className="size-3.5" />
                  Tambah Entri
                </Button>
              </div>

              {reportForm.networkEntries.length > 0 ? (
                <div className="mt-3 space-y-2.5">
                  {reportForm.networkEntries.map((entry, index) => {
                    const type = String(entry.type || "");
                    const normalizedType = normalizeNetworkEntryType(type);
                    const isIpType = normalizedType === "IP Address";
                    const isVlanType = isVlanEntryType(type);
                    const trimmed = String(entry.value || "").trim();
                    const valueError = getNetworkEntryValidationError(
                      type,
                      trimmed
                    );
                    const isInvalid = Boolean(valueError);
                    const typeLabel = formatNetworkTypeLabel(type);
                    const valueLabel = isIpType
                      ? "IP Address"
                      : isVlanType
                        ? "Nama / ID VLAN"
                        : type.trim() === "Subnet"
                          ? "Nilai Subnet"
                          : type.trim() === "Gateway"
                            ? "Nilai Gateway"
                            : type.trim()
                              ? `Nilai ${type.trim()}`
                              : "Nilai";
                    const typeOptions = NETWORK_ENTRY_TYPE_SUGGESTIONS.includes(
                      typeLabel
                    )
                      ? NETWORK_ENTRY_TYPE_SUGGESTIONS
                      : [...NETWORK_ENTRY_TYPE_SUGGESTIONS, typeLabel];

                    return (
                      <div
                        key={index}
                        className="rounded-xl border border-border bg-card p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            <span
                              className={`size-2 rounded-full ${getNetworkTypeDotClass(type)}`}
                            />
                            Entri {index + 1}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => removeNetworkEntry(index)}
                            disabled={savingReport}
                            aria-label={`Hapus entri ${index + 1}`}
                            title="Hapus entri"
                            className="h-8 gap-1.5 rounded-lg px-2 text-[11px] text-muted-foreground hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="size-3.5" />
                            Hapus
                          </Button>
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-2.5">
                          <div className="min-w-0">
                            <label
                              htmlFor={`noc-network-type-${index}`}
                              className="mb-1 block text-[11px] font-medium text-muted-foreground"
                            >
                              Jenis
                            </label>
                            <select
                              id={`noc-network-type-${index}`}
                              value={typeLabel}
                              onChange={(e) =>
                                updateNetworkEntry(
                                  index,
                                  "type",
                                  e.target.value
                                )
                              }
                              disabled={savingReport}
                              aria-label={`Jenis entri ${index + 1}`}
                              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-sm font-medium text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
                            >
                              {typeOptions.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="min-w-0">
                            <label
                              htmlFor={`noc-network-value-${index}`}
                              className={`mb-1 block text-[11px] font-semibold ${getNetworkValueLabelClass(type)}`}
                            >
                              {valueLabel}
                            </label>
                            <Input
                              id={`noc-network-value-${index}`}
                              value={entry.value}
                              onChange={(e) =>
                                updateNetworkEntry(
                                  index,
                                  "value",
                                  e.target.value
                                )
                              }
                              placeholder={
                                isIpType
                                  ? "Contoh: 10.20.0.5"
                                  : isVlanType
                                    ? "Contoh: VLAN 513 atau 513"
                                    : type.trim() === "Subnet"
                                      ? "Contoh: 255.255.255.0 atau /24"
                                      : type.trim() === "Gateway"
                                        ? "Contoh: 10.20.0.1"
                                        : "Masukkan nilai sesuai jenis"
                              }
                              maxLength={200}
                              disabled={savingReport}
                              aria-label={`${valueLabel} ${index + 1}`}
                              aria-invalid={isInvalid}
                              className={
                                isInvalid
                                  ? "border-danger focus-visible:border-danger"
                                  : undefined
                              }
                            />
                          </div>
                        </div>

                        {isInvalid ? (
                          <p className="mt-1.5 text-[11px] font-medium text-danger">
                            {valueError}
                          </p>
                        ) : null}

                        <div className="mt-2.5">
                          <label
                            htmlFor={`noc-network-note-${index}`}
                            className="mb-1 block text-[11px] font-medium text-muted-foreground"
                          >
                            Keterangan{" "}
                            <span className="font-normal">(opsional)</span>
                          </label>
                          <Input
                            id={`noc-network-note-${index}`}
                            value={entry.note || ""}
                            onChange={(e) =>
                              updateNetworkEntry(index, "note", e.target.value)
                            }
                            placeholder={
                              isVlanType
                                ? "Contoh: VLAN Lab Komputer"
                                : isIpType
                                  ? "Contoh: IP Siswa / IP Access Point"
                                  : "Tambahkan keterangan bila perlu"
                            }
                            maxLength={300}
                            disabled={savingReport}
                            aria-label={`Keterangan ${typeLabel} ${index + 1}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Monitor className="size-3.5" />
                    Perangkat
                    <span className="font-normal text-muted-foreground">
                      (opsional)
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Boleh lebih dari satu. Tulis nama perangkat yang nyata
                    (bukan kata contoh seperti &quot;test&quot;). Contoh:
                    Mikrotik Core, Switch Management, OLT, ONU, Router.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => addListField("devices")}
                  disabled={savingReport}
                >
                  <Plus className="size-3.5" />
                  Tambah Perangkat
                </Button>
              </div>

              {reportForm.devices.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {reportForm.devices.map((value, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        id={index === 0 ? "noc-report-device" : undefined}
                        value={value}
                        onChange={(e) =>
                          updateListField("devices", index, e.target.value)
                        }
                        placeholder={
                          index === 0
                            ? "Contoh: Switch Management"
                            : "Contoh: Mikrotik Core"
                        }
                        maxLength={100}
                        disabled={savingReport}
                        aria-label={`Perangkat ${index + 1}`}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => removeListField("devices", index)}
                        disabled={savingReport}
                        aria-label={`Hapus Perangkat ${index + 1}`}
                        title="Hapus Perangkat"
                        className="shrink-0 text-muted-foreground hover:bg-danger-soft hover:text-danger"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <ImagePlus className="size-3.5 shrink-0" />
                    Upload Gambar
                    <span className="font-normal text-muted-foreground">
                      (opsional)
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Upload gambar topologi, dokumentasi, atau foto pekerjaan
                    beserta keterangannya. Setiap foto otomatis diberi watermark
                    logo Permata, waktu WIB, dan koordinat GPS. Format JPG, PNG,
                    atau WebP, maksimal 10 MB per gambar.
                  </p>
                </div>
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCameraOpen(true)}
                    disabled={savingReport}
                    className="flex-1 sm:flex-none"
                  >
                    <Camera className="size-3.5" />
                    Foto
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={savingReport}
                    className="flex-1 sm:flex-none"
                  >
                    <Images className="size-3.5" />
                    Galeri
                  </Button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={handlePickImages}
                />
                <NocCameraModal
                  open={cameraOpen}
                  onOpenChange={setCameraOpen}
                  label={activity?.title ? `NOC · ${activity.title}` : "NOC"}
                  onCapture={(stampedFile) => {
                    const remaining =
                      MAX_ATTACHMENTS -
                      dialogAttachments.length -
                      pendingImages.length;
                    if (remaining <= 0) {
                      setReportError(
                        `Maksimal ${MAX_ATTACHMENTS} gambar per pekerjaan.`
                      );
                      return;
                    }
                    setPendingImages((prev) => [
                      ...prev,
                      {
                        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                        file: stampedFile,
                        previewUrl: URL.createObjectURL(stampedFile),
                        caption: "",
                      },
                    ]);
                  }}
                />
              </div>

              {dialogAttachments.length === 0 && pendingImages.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-border bg-card px-3 py-2.5 text-[11px] text-muted-foreground">
                  Belum ada gambar. Klik Foto atau Galeri untuk menambahkan
                  gambar pendukung dan tulis keterangannya.
                </p>
              ) : null}

              {dialogAttachments.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {dialogAttachments.map((attachment) => (
                    <div
                      key={attachment.id}
                      className="flex items-start gap-2 rounded-lg border border-border bg-card p-2.5"
                    >
                      <a
                        href={attachment.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0"
                      >
                        <img
                          src={attachment.fileUrl}
                          alt={attachment.caption || attachment.fileName}
                          className="size-16 rounded-lg border border-border object-cover"
                        />
                      </a>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-foreground">
                          {attachment.fileName}
                        </p>
                        <p className="mt-0.5 whitespace-pre-line break-words text-[11px] text-muted-foreground">
                          {attachment.caption || "Tanpa keterangan"}
                        </p>
                        <a
                          href={attachment.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-[11px] font-medium text-primary hover:underline"
                        >
                          Lihat gambar
                        </a>
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteAttachment(attachment)}
                        disabled={
                          savingReport ||
                          deletingAttachmentId === attachment.id
                        }
                        aria-label="Hapus gambar"
                        title="Hapus gambar"
                        className="shrink-0 text-muted-foreground hover:bg-danger-soft hover:text-danger"
                      >
                        {deletingAttachmentId === attachment.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}

              {pendingImages.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {pendingImages.map((pending) => (
                    <div
                      key={pending.id}
                      className="flex items-start gap-2 rounded-lg border border-border bg-card p-2.5"
                    >
                      <img
                        src={pending.previewUrl}
                        alt={`Pratinjau ${pending.file.name}`}
                        className="size-16 shrink-0 rounded-lg border border-border object-cover"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="truncate text-[11px] font-medium text-foreground">
                          {pending.file.name}
                        </p>
                        <Input
                          value={pending.caption}
                          onChange={(e) =>
                            updatePendingImageCaption(
                              pending.id,
                              e.target.value
                            )
                          }
                          placeholder="Keterangan gambar (opsional). Contoh: Topologi jaringan sekolah"
                          maxLength={300}
                          disabled={savingReport}
                          aria-label={`Keterangan gambar ${pending.file.name}`}
                          className="h-10 text-xs sm:h-9"
                        />
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => removePendingImage(pending.id)}
                        disabled={savingReport}
                        aria-label={`Hapus gambar ${pending.file.name}`}
                        title="Hapus gambar"
                        className="shrink-0 text-muted-foreground hover:bg-danger-soft hover:text-danger"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <FormField
              htmlFor="noc-report-revision"
              label="Catatan (Opsional)"
              hint="Opsional. Tambahkan catatan tambahan terkait pekerjaan ini jika diperlukan."
            >
              <textarea
                id="noc-report-revision"
                value={reportForm.revisionNote}
                onChange={(e) =>
                  updateReportField("revisionNote", e.target.value)
                }
                placeholder="Tambahkan catatan bila perlu"
                rows={2}
                maxLength={1000}
                disabled={savingReport}
                className={TEXTAREA_CLASS}
              />
            </FormField>

            <p className="rounded-xl bg-muted/60 px-3.5 py-2.5 text-[11px] text-muted-foreground">
              Waktu Input otomatis tercatat oleh sistem saat pekerjaan disimpan
              dan tidak dapat diubah.
            </p>

            {reportError ? (
              <p className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
                {reportError}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleWorkDialogOpenChange(false)}
                disabled={savingReport}
              >
                Batal
              </Button>
              <Button type="submit" disabled={savingReport}>
                {savingReport ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : editingReportId ? (
                  <Save className="size-4" />
                ) : (
                  <Plus className="size-4" />
                )}
                {editingReportId ? "Perbarui Pekerjaan" : "Simpan Pekerjaan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingReport)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingReport(null);
        }}
        title="Hapus pekerjaan?"
        description={
          deletingReport
            ? `Pekerjaan "${
                deletingReport.workDescription?.slice(0, 80) || ""
              }" akan dihapus permanen dari kegiatan ini.`
            : ""
        }
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleConfirmDeleteReport}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteAttachment)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setConfirmDeleteAttachment(null);
        }}
        title="Hapus Foto Bukti?"
        description={
          confirmDeleteAttachment
            ? `Foto "${
                confirmDeleteAttachment.attachment.caption ||
                confirmDeleteAttachment.attachment.fileName ||
                "gambar"
              }" akan dihapus permanen dan tidak dapat dikembalikan.`
            : ""
        }
        confirmLabel="Hapus"
        cancelLabel="Batal"
        loading={Boolean(deletingAttachmentId)}
        onConfirm={async () => {
          if (!confirmDeleteAttachment) return;
          await handleDeleteAttachment(
            confirmDeleteAttachment.attachment,
            confirmDeleteAttachment.reportId
          );
          setConfirmDeleteAttachment(null);
        }}
      />

      <NocPhotoDialog
        open={Boolean(photoReport)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPhotoReport(null);
        }}
        report={photoReport}
        activityTitle={activity?.title || ""}
        onUploaded={(reportId, uploadedAttachments) => {
          setActivity((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              reports: (prev.reports || []).map((r) =>
                r.id === reportId
                  ? {
                      ...r,
                      attachments: [
                        ...(r.attachments || []),
                        ...uploadedAttachments,
                      ],
                    }
                  : r
              ),
            };
          });
        }}
      />
    </div>
  );
}
