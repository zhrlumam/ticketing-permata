"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  ClipboardList,
  ListChecks,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  EntriesSelector,
  FormField,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { NocNetworkLookup } from "@/components/noc/noc-network-lookup";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { getNocTextQualityError } from "@/lib/noc-content-validation";
import { cn } from "@/lib/utils";

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function getTodayJakarta() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatReportDate(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return DATE_FORMATTER.format(new Date(Date.UTC(year, month - 1, day)));
}

function dateLooksValid(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "").trim());
}

function createEmptyActivityForm() {
  return {
    activityDate: getTodayJakarta(),
    title: "",
    location: "",
    description: "",
    status: "BERLANGSUNG",
  };
}

function sortActivities(activities) {
  return [...activities].sort((a, b) => {
    if (a.activityDate !== b.activityDate) {
      return a.activityDate < b.activityDate ? 1 : -1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function getStatusMeta(status) {
  if (status === "SELESAI") return { label: "Selesai", variant: "success" };
  return { label: "Berlangsung", variant: "warning" };
}

function getStatusSelectClassName(status) {
  return status === "SELESAI" ? "text-success" : "text-warning";
}

function getActivityReportCount(activity) {
  return activity?.reportCount ?? activity?.reports?.length ?? 0;
}

function activityHasWorks(activity) {
  return getActivityReportCount(activity) > 0;
}

const SELESAI_REQUIRES_WORK_MESSAGE =
  "Status Selesai belum dapat dipilih karena belum ada pekerjaan yang diisi. Tambahkan minimal 1 pekerjaan terlebih dahulu.";

const TEXTAREA_CLASS =
  "w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-60";

const SELECT_CLASS =
  "h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-60 sm:h-10";

const STATUS_OPTIONS = [
  { value: "BERLANGSUNG", label: "Berlangsung" },
  { value: "SELESAI", label: "Selesai" },
];

export function NocFormClient({
  initialActivities = [],
  canManage = false,
  showOwner = false,
}) {
  const toast = useToast();

  const [activities, setActivities] = useState(initialActivities);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [activityDialogOpen, setActivityDialogOpen] = useState(false);
  const [activityForm, setActivityForm] = useState(createEmptyActivityForm);
  const [editingActivityId, setEditingActivityId] = useState(null);
  const [activityError, setActivityError] = useState("");
  const [savingActivity, setSavingActivity] = useState(false);

  const [deletingActivity, setDeletingActivity] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  // Muat ulang data terbaru saat kembali dari halaman detail agar jumlah
  // pekerjaan (dan opsi status Selesai) tidak memakai data cache lama.
  useEffect(() => {
    let cancelled = false;

    async function loadLatestActivities() {
      try {
        const response = await fetch("/api/noc-activities", {
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (
          !cancelled &&
          response.ok &&
          payload.success &&
          Array.isArray(payload.data)
        ) {
          setActivities(payload.data);
        }
      } catch {
        // Abaikan; data awal dari server tetap ditampilkan.
      }
    }

    function handleFocus() {
      loadLatestActivities();
    }

    loadLatestActivities();
    window.addEventListener("focus", handleFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const totalWorks = useMemo(
    () =>
      activities.reduce(
        (total, activity) => total + (activity.reports?.length || 0),
        0
      ),
    [activities]
  );

  const filteredActivities = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return activities;
    return activities.filter((activity) =>
      [
        activity.activityDate,
        formatReportDate(activity.activityDate),
        activity.title,
        activity.location,
        activity.description,
        activity.status,
        activity.createdByName,
        ...(activity.reports || []).flatMap((report) => [
          report.workDescription,
          ...(report.ipAddresses || []),
          ...(report.networkEntries || []).flatMap((entry) => [
            entry?.type,
            entry?.value,
            entry?.subnet,
            entry?.gateway,
            entry?.note,
          ]),
          ...(report.devices || []),
          ...(report.attachments || []).map((attachment) => attachment?.caption),
          report.revisionNote,
        ]),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [activities, search]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredActivities.length / limit)
  );
  const safePage = Math.min(page, totalPages);
  const pagedActivities = useMemo(
    () =>
      filteredActivities.slice(
        (safePage - 1) * limit,
        safePage * limit
      ),
    [filteredActivities, safePage, limit]
  );

  function updateActivityField(field, value) {
    setActivityForm((prev) => ({ ...prev, [field]: value }));
  }

  function resetActivityForm() {
    setActivityForm(createEmptyActivityForm());
    setEditingActivityId(null);
    setActivityError("");
  }

  function openCreateActivityDialog() {
    resetActivityForm();
    setActivityDialogOpen(true);
  }

  function handleStartEditActivity(activity) {
    setEditingActivityId(activity.id);
    setActivityForm({
      activityDate: activity.activityDate || getTodayJakarta(),
      title: activity.title || "",
      location: activity.location || "",
      description: activity.description || "",
      status: activity.status || "BERLANGSUNG",
    });
    setActivityError("");
    setActivityDialogOpen(true);
  }

  function handleActivityDialogOpenChange(open) {
    if (savingActivity) return;
    setActivityDialogOpen(open);
    if (!open) resetActivityForm();
  }

  async function handleSubmitActivity(event) {
    event.preventDefault();

    const title = activityForm.title.trim();
    if (!dateLooksValid(activityForm.activityDate)) {
      setActivityError("Tanggal kegiatan wajib diisi dengan format yang benar.");
      return;
    }
    const titleError = getNocTextQualityError(title, {
      label: "Nama kegiatan",
      minLength: 5,
      guidance:
        "Contoh: Instalasi dan Konfigurasi Jaringan atau Maintenance ODP.",
    });
    if (titleError) {
      setActivityError(titleError);
      return;
    }

    const location = activityForm.location.trim();
    if (location) {
      const locationError = getNocTextQualityError(location, {
        label: "Lokasi kegiatan",
        minLength: 2,
        required: false,
      });
      if (locationError) {
        setActivityError(locationError);
        return;
      }
    }

    const description = activityForm.description.trim();
    if (description) {
      const descriptionError = getNocTextQualityError(description, {
        label: "Keterangan kegiatan",
        minLength: 5,
        required: false,
      });
      if (descriptionError) {
        setActivityError(descriptionError);
        return;
      }
    }

    if (activityForm.status === "SELESAI") {
      const targetActivity = editingActivityId
        ? activities.find((item) => item.id === editingActivityId)
        : null;
      if (!activityHasWorks(targetActivity)) {
        setActivityError(SELESAI_REQUIRES_WORK_MESSAGE);
        return;
      }
    }

    setSavingActivity(true);
    setActivityError("");

    try {
      const isEditing = Boolean(editingActivityId);
      const response = await fetch(
        isEditing
          ? `/api/noc-activities/${editingActivityId}`
          : "/api/noc-activities",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activityDate: activityForm.activityDate,
            title,
            location,
            description,
            status: activityForm.status,
          }),
        }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setActivityError(payload.message || "Gagal menyimpan kegiatan NOC.");
        return;
      }

      const saved = payload.data;
      setActivities((prev) =>
        sortActivities(
          isEditing
            ? prev.map((item) => (item.id === saved.id ? saved : item))
            : [saved, ...prev]
        )
      );
      resetActivityForm();
      setActivityDialogOpen(false);
      toast.success(
        isEditing
          ? "Kegiatan NOC berhasil diperbarui."
          : "Kegiatan NOC berhasil dibuat. Buka detail kegiatan untuk menambahkan pekerjaan."
      );
    } catch {
      setActivityError("Terjadi kesalahan saat menyimpan kegiatan NOC.");
    } finally {
      setSavingActivity(false);
    }
  }

  async function handleStatusChange(activity, nextStatus) {
    if (!nextStatus || nextStatus === activity.status) return;

    if (nextStatus === "SELESAI" && !activityHasWorks(activity)) {
      toast.error(SELESAI_REQUIRES_WORK_MESSAGE);
      return;
    }

    const previousStatus = activity.status;
    setUpdatingStatusId(activity.id);
    setActivities((prev) =>
      prev.map((item) =>
        item.id === activity.id ? { ...item, status: nextStatus } : item
      )
    );

    try {
      const response = await fetch(
        `/api/noc-activities/${activity.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setActivities((prev) =>
          prev.map((item) =>
            item.id === activity.id ? { ...item, status: previousStatus } : item
          )
        );
        toast.error(payload.message || "Gagal memperbarui status kegiatan NOC.");
        return;
      }

      const saved = payload.data;
      setActivities((prev) =>
        prev.map((item) => (item.id === saved.id ? saved : item))
      );
      toast.success(
        `Status "${activity.title}" diubah menjadi ${getStatusMeta(nextStatus).label}.`
      );
    } catch {
      setActivities((prev) =>
        prev.map((item) =>
          item.id === activity.id ? { ...item, status: previousStatus } : item
        )
      );
      toast.error("Terjadi kesalahan saat memperbarui status kegiatan NOC.");
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function handleConfirmDeleteActivity() {
    if (!deletingActivity) return;

    setDeleting(true);
    try {
      const response = await fetch(
        `/api/noc-activities/${deletingActivity.id}`,
        { method: "DELETE" }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus kegiatan NOC.");
        return;
      }

      setActivities((prev) =>
        prev.filter((activity) => activity.id !== deletingActivity.id)
      );
      if (editingActivityId === deletingActivity.id) {
        resetActivityForm();
        setActivityDialogOpen(false);
      }
      setDeletingActivity(null);
      toast.success("Kegiatan NOC beserta pekerjaannya berhasil dihapus.");
    } catch {
      toast.error("Terjadi kesalahan saat menghapus kegiatan NOC.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Laporan Harian"
        title="Aktivitas"
        description={
          canManage
            ? "Buat kegiatan terlebih dahulu, lalu buka detail kegiatan untuk mencatat pekerjaan apa saja yang dikerjakan di lokasi tersebut."
            : "Pantau kegiatan harian seluruh tim NOC. Buka detail kegiatan untuk melihat seluruh pekerjaan dan catatannya."
        }
        badge={
          <Badge variant="secondary">{canManage ? "NOC" : "SUPER ADMIN"}</Badge>
        }
        actions={
          canManage ? (
            <Button
              type="button"
              onClick={openCreateActivityDialog}
              className="w-full sm:w-auto"
            >
              <Plus className="size-4" />
              Tambah Kegiatan
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 font-medium">
          <Briefcase className="size-3.5" />
          {activities.length} kegiatan
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 font-medium">
          <ListChecks className="size-3.5" />
          {totalWorks} pekerjaan
        </span>
      </div>

      <NocNetworkLookup />

      <Card className="overflow-hidden">
        <CardHeader className="flex-col gap-1 space-y-0">
          <div className="min-w-0">
            <CardTitle>Daftar Kegiatan</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {showOwner
                ? "Seluruh kegiatan harian yang diisi tim NOC. Klik Lihat Detail untuk membuka daftar pekerjaannya."
                : "Kegiatan yang Anda buat, terbaru di atas. Status dapat diubah langsung dari tabel, dan klik Lihat Detail untuk mengisi pekerjaannya."}
            </p>
          </div>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6">
            <EntriesSelector
              value={limit}
              onChange={(value) => {
                setLimit(value);
                setPage(1);
              }}
            />
            <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
              <span className="shrink-0 text-xs text-muted-foreground sm:text-sm">
                Search:
              </span>
              <SearchInput
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                onClear={() => {
                  setSearch("");
                  setPage(1);
                }}
                placeholder="Cari tanggal, kegiatan, lokasi, pekerjaan..."
                ariaLabel="Cari kegiatan NOC"
                className="w-full min-w-0 sm:w-72 sm:flex-none"
              />
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title={
                activities.length === 0
                  ? "Belum ada kegiatan NOC"
                  : "Tidak ada kegiatan yang cocok"
              }
              description={
                activities.length === 0
                  ? canManage
                    ? "Klik tombol Tambah Kegiatan untuk membuat kegiatan baru."
                    : "Kegiatan akan tampil setelah tim NOC mengisi formulir."
                  : "Coba gunakan kata kunci pencarian lain."
              }
              className="py-10"
            />
          ) : (
            <>
              <div className="divide-y divide-border md:hidden">
                {pagedActivities.map((activity) => (
                  <div key={activity.id} className="space-y-3 p-4">
                    <div className="space-y-1.5">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                          <span className="font-medium">
                            {formatReportDate(activity.activityDate)}
                          </span>
                          {activity.createdByName ? (
                            <>
                              <span aria-hidden="true">•</span>
                              <span className="truncate">
                                {activity.createdByName}
                              </span>
                            </>
                          ) : null}
                        </div>
                        {canManage ? (
                          <span className="inline-flex shrink-0 items-center gap-1.5">
                            <select
                              value={activity.status || "BERLANGSUNG"}
                              disabled={
                                updatingStatusId === activity.id ||
                                savingActivity ||
                                deleting
                              }
                              onChange={(e) =>
                                handleStatusChange(activity, e.target.value)
                              }
                              aria-label={`Ubah status ${activity.title}`}
                              title={
                                activityHasWorks(activity)
                                  ? "Ubah status langsung"
                                  : "Tambahkan minimal 1 pekerjaan di halaman detail sebelum menandai Selesai"
                              }
                              className={cn(
                                "h-8 cursor-pointer rounded-lg border border-input bg-card px-2 text-[11px] font-medium outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60",
                                getStatusSelectClassName(
                                  activity.status || "BERLANGSUNG"
                                )
                              )}
                            >
                              {STATUS_OPTIONS.map((option) => (
                                <option
                                  key={option.value}
                                  value={option.value}
                                  disabled={
                                    option.value === "SELESAI" &&
                                    !activityHasWorks(activity)
                                  }
                                >
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            {updatingStatusId === activity.id ? (
                              <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                            ) : null}
                          </span>
                        ) : (
                          <Badge
                            variant={getStatusMeta(activity.status).variant}
                            className="shrink-0"
                          >
                            {getStatusMeta(activity.status).label}
                          </Badge>
                        )}
                      </div>
                      <p className="break-words text-sm leading-snug font-semibold text-foreground">
                        {activity.title}
                      </p>
                      {activity.description ? (
                        <p className="line-clamp-2 text-xs break-words whitespace-pre-line text-muted-foreground">
                          {activity.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
                      <span className="inline-flex min-w-0 items-start gap-1">
                        <MapPin className="mt-0.5 size-3.5 shrink-0" />
                        <span className="break-words">
                          {activity.location || "Tanpa lokasi"}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ListChecks className="size-3.5 shrink-0" />
                        {activity.reportCount ??
                          activity.reports?.length ??
                          0}{" "}
                        pekerjaan
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/dashboard/noc-form/${activity.id}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "h-11 min-w-0 flex-1 rounded-xl sm:h-10"
                        )}
                      >
                        <ClipboardList className="size-3.5" />
                        Lihat Detail
                      </Link>
                      {canManage ? (
                        <>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            onClick={() => handleStartEditActivity(activity)}
                            disabled={savingActivity || deleting}
                            aria-label="Edit kegiatan NOC"
                            title="Edit kegiatan"
                            className="size-11 rounded-xl sm:size-10"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            onClick={() => setDeletingActivity(activity)}
                            disabled={savingActivity || deleting}
                            aria-label="Hapus kegiatan NOC"
                            title="Hapus kegiatan"
                            className="size-11 rounded-xl text-danger hover:bg-danger-soft hover:text-danger sm:size-10"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[860px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Nama Kegiatan</TableHead>
                    <TableHead>Lokasi</TableHead>
                    <TableHead>NOC</TableHead>
                    <TableHead className="text-center">Pekerjaan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedActivities.map((activity) => (
                    <TableRow key={activity.id}>
                      <TableCell className="whitespace-nowrap align-top text-xs font-medium">
                        {formatReportDate(activity.activityDate)}
                      </TableCell>
                      <TableCell className="max-w-xs align-top text-xs">
                        <p className="font-medium text-foreground">
                          {activity.title}
                        </p>
                        {activity.description ? (
                          <p className="mt-1 line-clamp-2 whitespace-pre-line break-words text-[11px] text-muted-foreground">
                            {activity.description}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="max-w-48 align-top text-xs text-muted-foreground">
                        {activity.location ? (
                          <span className="inline-flex items-start gap-1">
                            <MapPin className="mt-0.5 size-3.5 shrink-0" />
                            <span className="break-words">
                              {activity.location}
                            </span>
                          </span>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell className="align-top text-xs font-medium">
                        {activity.createdByName || "-"}
                      </TableCell>
                      <TableCell className="align-top text-center text-xs">
                        <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-muted px-2 py-0.5 font-semibold">
                          {activity.reportCount ??
                            activity.reports?.length ??
                            0}
                        </span>
                      </TableCell>
                      <TableCell className="align-top">
                        {canManage ? (
                          <span className="inline-flex items-center gap-1.5">
                            <select
                              value={activity.status || "BERLANGSUNG"}
                              disabled={
                                updatingStatusId === activity.id ||
                                savingActivity ||
                                deleting
                              }
                              onChange={(e) =>
                                handleStatusChange(activity, e.target.value)
                              }
                              aria-label={`Ubah status ${activity.title}`}
                              title={
                                activityHasWorks(activity)
                                  ? "Ubah status langsung"
                                  : "Tambahkan minimal 1 pekerjaan di halaman detail sebelum menandai Selesai"
                              }
                              className={cn(
                                "h-8 cursor-pointer rounded-lg border border-input bg-card px-2 text-xs font-medium outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60",
                                getStatusSelectClassName(activity.status || "BERLANGSUNG")
                              )}
                            >
                              {STATUS_OPTIONS.map((option) => (
                                <option
                                  key={option.value}
                                  value={option.value}
                                  disabled={
                                    option.value === "SELESAI" &&
                                    !activityHasWorks(activity)
                                  }
                                >
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            {updatingStatusId === activity.id ? (
                              <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                            ) : null}
                          </span>
                        ) : (
                          <Badge variant={getStatusMeta(activity.status).variant}>
                            {getStatusMeta(activity.status).label}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Link
                            href={`/dashboard/noc-form/${activity.id}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                          >
                            <ClipboardList className="size-3.5" />
                            Lihat Detail
                          </Link>
                          {canManage ? (
                            <>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => handleStartEditActivity(activity)}
                                disabled={savingActivity || deleting}
                                aria-label="Edit kegiatan NOC"
                                title="Edit kegiatan"
                              >
                                <Pencil className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setDeletingActivity(activity)}
                                disabled={savingActivity || deleting}
                                aria-label="Hapus kegiatan NOC"
                                title="Hapus kegiatan"
                                className="text-danger hover:bg-danger-soft hover:text-danger"
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>

              {filteredActivities.length > 0 ? (
                <Pagination
                  page={safePage}
                  totalPages={totalPages}
                  totalItems={filteredActivities.length}
                  currentCount={pagedActivities.length}
                  limit={limit}
                  itemLabel="kegiatan"
                  onPageChange={setPage}
                />
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deletingActivity)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingActivity(null);
        }}
        title="Hapus kegiatan NOC?"
        description={
          deletingActivity
            ? `Kegiatan "${deletingActivity.title}" beserta ${
                deletingActivity.reportCount ??
                deletingActivity.reports?.length ??
                0
              } pekerjaan di dalamnya akan dihapus permanen.`
            : ""
        }
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleConfirmDeleteActivity}
      />

      <Dialog
        open={activityDialogOpen}
        onOpenChange={handleActivityDialogOpenChange}
      >
        <DialogContent maxWidth="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingActivityId
                ? "Edit Kegiatan NOC"
                : "Tambah Kegiatan NOC"}
            </DialogTitle>
            <DialogDescription>
              {editingActivityId
                ? "Perbarui tanggal, nama, lokasi, keterangan, atau status kegiatan."
                : "Isi data kegiatan terlebih dahulu. Setelah disimpan, kegiatan masuk ke daftar Kegiatan Aktif dan Anda dapat membuka detailnya untuk menambahkan pekerjaan."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitActivity} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[190px_1fr]">
              <FormField
                htmlFor="noc-activity-date"
                label="Tanggal Kegiatan"
                required
              >
                <Input
                  id="noc-activity-date"
                  type="date"
                  value={activityForm.activityDate}
                  onChange={(e) =>
                    updateActivityField("activityDate", e.target.value)
                  }
                  disabled={savingActivity}
                  required
                />
              </FormField>

              <FormField
                htmlFor="noc-activity-title"
                label="Nama Kegiatan"
                required
                hint="Tulis nama kegiatan yang jelas (minimal 5 karakter). Contoh: Instalasi dan Konfigurasi Jaringan atau Maintenance ODP."
              >
                <Input
                  id="noc-activity-title"
                  value={activityForm.title}
                  onChange={(e) => updateActivityField("title", e.target.value)}
                  placeholder="Contoh: Instalasi dan Konfigurasi Jaringan"
                  maxLength={200}
                  disabled={savingActivity}
                  required
                />
              </FormField>
            </div>

            <FormField
              htmlFor="noc-activity-location"
              label="Lokasi Kegiatan"
              hint="Opsional. Contoh: SD Muhammadiyah 1 Lamongan."
            >
              <Input
                id="noc-activity-location"
                value={activityForm.location}
                onChange={(e) =>
                  updateActivityField("location", e.target.value)
                }
                placeholder="Contoh: SD Muhammadiyah 1 Lamongan"
                maxLength={200}
                disabled={savingActivity}
              />
            </FormField>

            <FormField
              htmlFor="noc-activity-description"
              label="Keterangan Kegiatan"
              hint="Opsional. Contoh: Penambahan IP, konfigurasi VLAN, dan pengujian koneksi."
            >
              <textarea
                id="noc-activity-description"
                value={activityForm.description}
                onChange={(e) =>
                  updateActivityField("description", e.target.value)
                }
                placeholder="Tulis keterangan singkat kegiatan..."
                rows={2}
                maxLength={2000}
                disabled={savingActivity}
                className={TEXTAREA_CLASS}
              />
            </FormField>

            <FormField
              htmlFor="noc-activity-status"
              label="Status Kegiatan"
              hint={
                activityHasWorks(
                  editingActivityId
                    ? activities.find((item) => item.id === editingActivityId)
                    : null
                )
                  ? "Status Selesai dapat dipilih karena kegiatan sudah memiliki pekerjaan."
                  : "Status Selesai dapat dipilih setelah minimal 1 pekerjaan ditambahkan di halaman detail kegiatan."
              }
            >
              <div className="flex items-center gap-2">
                <select
                  id="noc-activity-status"
                  value={activityForm.status}
                  onChange={(e) => updateActivityField("status", e.target.value)}
                  disabled={savingActivity}
                  className={cn(
                    SELECT_CLASS,
                    getStatusSelectClassName(activityForm.status)
                  )}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                      disabled={
                        option.value === "SELESAI" &&
                        !activityHasWorks(
                          editingActivityId
                            ? activities.find(
                                (item) => item.id === editingActivityId
                              )
                            : null
                        )
                      }
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
                <Badge
                  variant={getStatusMeta(activityForm.status).variant}
                  className="shrink-0"
                >
                  {getStatusMeta(activityForm.status).label}
                </Badge>
              </div>
            </FormField>

            {activityError ? (
              <p className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
                {activityError}
              </p>
            ) : null}

            <DialogFooter className="flex-col-reverse sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="w-full justify-center sm:w-auto"
                onClick={() => handleActivityDialogOpenChange(false)}
                disabled={savingActivity}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="w-full justify-center sm:w-auto"
                disabled={savingActivity}
              >
                {savingActivity ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : editingActivityId ? (
                  <Save className="size-4" />
                ) : (
                  <Plus className="size-4" />
                )}
                {editingActivityId ? "Perbarui Kegiatan" : "Simpan Kegiatan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
