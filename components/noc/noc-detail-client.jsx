"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  ClipboardList,
  Clock,
  ListChecks,
  Loader2,
  MapPin,
  Monitor,
  Network,
  Pencil,
  Plus,
  Save,
  Trash2,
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

function createEmptyReportForm() {
  return {
    workDescription: "",
    ipAddresses: [""],
    devices: [""],
    revisionNote: "",
  };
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

  function resetReportForm() {
    setReportForm(createEmptyReportForm());
    setEditingReportId(null);
    setReportError("");
  }

  function openCreateWorkDialog() {
    resetReportForm();
    setWorkDialogOpen(true);
  }

  function handleStartEditReport(report) {
    setEditingReportId(report.id);
    setReportForm({
      workDescription: report.workDescription || "",
      ipAddresses:
        report.ipAddresses?.length > 0 ? [...report.ipAddresses] : [""],
      devices: report.devices?.length > 0 ? [...report.devices] : [""],
      revisionNote: report.revisionNote || "",
    });
    setReportError("");
    setWorkDialogOpen(true);
  }

  function handleWorkDialogOpenChange(open) {
    if (savingReport) return;
    setWorkDialogOpen(open);
    if (!open) resetReportForm();
  }

  async function handleSubmitReport(event) {
    event.preventDefault();

    const workDescription = reportForm.workDescription.trim();
    if (workDescription.length < 2) {
      setReportError("Nama / uraian pekerjaan wajib diisi minimal 2 karakter.");
      return;
    }

    const invalidIps = reportForm.ipAddresses
      .map((value) => value.trim())
      .filter((value) => value && !isValidIp(value));
    if (invalidIps.length > 0) {
      setReportError(
        `Format IP Address tidak valid: ${invalidIps
          .map((value) => `"${value}"`)
          .join(
            ", "
          )}. Gunakan IPv4 (contoh 10.20.0.5), IPv6 (contoh 2001:db8::1), atau CIDR (contoh 10.20.0.5/24).`
      );
      return;
    }

    setSavingReport(true);
    setReportError("");

    try {
      const isEditing = Boolean(editingReportId);
      const ipAddresses = reportForm.ipAddresses
        .map((value) => value.trim())
        .filter(Boolean);
      const devices = reportForm.devices
        .map((value) => value.trim())
        .filter(Boolean);

      const response = await fetch(
        isEditing ? `/api/noc-reports/${editingReportId}` : "/api/noc-reports",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activityId: activity.id,
            workDescription,
            ipAddresses,
            devices,
            revisionNote: reportForm.revisionNote.trim(),
          }),
        }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setReportError(payload.message || "Gagal menyimpan pekerjaan NOC.");
        return;
      }

      const saved = payload.data;
      setActivity((prev) => {
        const nextReports = sortReports(
          isEditing
            ? (prev.reports || []).map((item) =>
                item.id === saved.id ? saved : item
              )
            : [...(prev.reports || []), saved]
        );
        return {
          ...prev,
          reports: nextReports,
          reportCount: nextReports.length,
        };
      });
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
              className={buttonVariants({ variant: "outline" })}
            >
              <ArrowLeft className="size-4" />
              Kembali
            </Link>
            {canManage ? (
              <Button type="button" onClick={openCreateWorkDialog}>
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
                const ipAddresses = report.ipAddresses || [];
                const devices = report.devices || [];
                const hasDetails =
                  ipAddresses.length > 0 ||
                  devices.length > 0 ||
                  Boolean(report.revisionNote);
                const detailCount =
                  (ipAddresses.length > 0 ? 1 : 0) +
                  (devices.length > 0 ? 1 : 0) +
                  (report.revisionNote ? 1 : 0);

                return (
                  <div
                    key={report.id}
                    className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/25"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-xs font-semibold text-primary">
                        {index + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                          <div className="min-w-0 flex-1">
                            <p className="whitespace-pre-line break-words text-sm font-semibold leading-snug text-foreground">
                              {report.workDescription}
                            </p>
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                              <Clock className="size-3.5 shrink-0" />
                              Waktu Input: {formatDateTime(report.createdAt)}
                            </p>
                          </div>

                          {canEditWorks ? (
                            <div className="flex shrink-0 items-center gap-0.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => handleStartEditReport(report)}
                                disabled={savingReport || deleting}
                                aria-label="Edit pekerjaan NOC"
                                title="Edit pekerjaan"
                                className="h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                <Pencil className="size-3.5" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setDeletingReport(report)}
                                disabled={savingReport || deleting}
                                aria-label="Hapus pekerjaan NOC"
                                title="Hapus pekerjaan"
                                className="h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-danger-soft hover:text-danger"
                              >
                                <Trash2 className="size-3.5" />
                                Hapus
                              </Button>
                            </div>
                          ) : null}
                        </div>

                        {hasDetails ? (
                          <div
                            className={`mt-3 grid gap-x-5 gap-y-3 rounded-lg border border-border/60 bg-muted/25 px-3.5 py-3 text-xs ${
                              detailCount === 2
                                ? "grid-cols-1 sm:grid-cols-2"
                                : detailCount >= 3
                                  ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                                  : "grid-cols-1"
                            }`}
                          >
                            {ipAddresses.length > 0 ? (
                              <div className="min-w-0">
                                <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                                  <Network className="size-3.5" />
                                  IP Address
                                </p>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {ipAddresses.map((ip, ipIndex) => (
                                    <Badge
                                      key={`${ip}-${ipIndex}`}
                                      variant="secondary"
                                      className="px-2 py-0.5 font-mono text-[10px]"
                                    >
                                      {ip}
                                    </Badge>
                                  ))}
                                </div>
                              </div>
                            ) : null}

                            {devices.length > 0 ? (
                              <div className="min-w-0">
                                <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                                  <Monitor className="size-3.5" />
                                  Perangkat
                                </p>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                                <p className="text-[11px] font-medium text-muted-foreground">
                                  Catatan
                                </p>
                                <p className="mt-1 whitespace-pre-line break-words text-[11px] text-foreground">
                                  {report.revisionNote}
                                </p>
                                <p className="mt-1 text-[10px] text-muted-foreground">
                                  Diperbarui {formatDateTime(report.updatedAt)}
                                </p>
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
              hint="Tulis bebas sesuai pekerjaan yang dilakukan. Contoh: Konfigurasi VLAN 513, Penambahan IP Address perangkat, Pengujian koneksi jaringan."
            >
              <textarea
                id="noc-report-description"
                value={reportForm.workDescription}
                onChange={(e) =>
                  updateReportField("workDescription", e.target.value)
                }
                placeholder="Tulis pekerjaan yang dikerjakan..."
                rows={3}
                maxLength={2000}
                disabled={savingReport}
                required
                className={TEXTAREA_CLASS}
              />
            </FormField>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Network className="size-3.5" />
                    IP Address
                    <span className="font-normal text-muted-foreground">
                      (opsional)
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Boleh lebih dari satu. Format IPv4 atau IPv6. Kosongkan jika
                    pekerjaan tidak berkaitan dengan IP Address.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => addListField("ipAddresses")}
                  disabled={savingReport}
                >
                  <Plus className="size-3.5" />
                  Tambah IP Address
                </Button>
              </div>

              {reportForm.ipAddresses.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {reportForm.ipAddresses.map((value, index) => {
                    const trimmed = value.trim();
                    const isInvalid = Boolean(trimmed) && !isValidIp(trimmed);

                    return (
                      <div key={index} className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <Input
                            id={index === 0 ? "noc-report-ip" : undefined}
                            value={value}
                            onChange={(e) =>
                              updateListField(
                                "ipAddresses",
                                index,
                                e.target.value
                              )
                            }
                            placeholder={
                              index === 0
                                ? "Contoh: 10.20.0.5 atau 10.20.0.5/24"
                                : "Contoh: 2001:db8::1"
                            }
                            maxLength={64}
                            disabled={savingReport}
                            aria-label={`IP Address ${index + 1}`}
                            aria-invalid={isInvalid}
                            className={
                              isInvalid ? "border-danger focus-visible:border-danger" : undefined
                            }
                          />
                          {isInvalid ? (
                            <p className="mt-1 text-[11px] font-medium text-danger">
                              Format IP Address tidak valid. Gunakan IPv4
                              (contoh 10.20.0.5), IPv6 (contoh 2001:db8::1), atau
                              CIDR (contoh 10.20.0.5/24).
                            </p>
                          ) : null}
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => removeListField("ipAddresses", index)}
                          disabled={savingReport}
                          aria-label={`Hapus IP Address ${index + 1}`}
                          title="Hapus IP Address"
                          className="shrink-0 text-muted-foreground hover:bg-danger-soft hover:text-danger"
                        >
                          <X className="size-4" />
                        </Button>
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
                    Boleh lebih dari satu. Contoh: Mikrotik Core, Switch
                    Management, OLT, ONU, Router.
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
                        maxLength={200}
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
    </div>
  );
}
