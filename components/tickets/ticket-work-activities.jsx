"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Clock,
  Images,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { TicketEvidenceCamera } from "@/components/tickets/ticket-evidence-camera";
import {
  IMAGE_ACCEPT_ATTR,
  validateImageUploadFile,
} from "@/lib/image-upload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${DATE_TIME_FORMATTER.format(date)} WIB`;
}

export function TicketWorkActivities({
  ticket,
  canManage = false,
  coords = null,
}) {
  const router = useRouter();
  const toast = useToast();
  const activities = ticket.workActivities || [];

  const [description, setDescription] = useState("");
  const [photoItems, setPhotoItems] = useState([]);
  const [sourceDialogOpen, setSourceDialogOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const galleryInputRef = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [previewActivity, setPreviewActivity] = useState(null);
  const photoItemsRef = useRef([]);

  useEffect(() => {
    photoItemsRef.current = photoItems;
  }, [photoItems]);

  useEffect(() => {
    return () => {
      photoItemsRef.current.forEach((item) =>
        URL.revokeObjectURL(item.previewUrl)
      );
    };
  }, []);

  function clearPhotoItems() {
    setPhotoItems((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  }

  function addPhotoFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    const accepted = [];
    let validationError = "";
    for (const file of files) {
      const validation = validateImageUploadFile(file);
      if (!validation.valid) {
        if (!validationError) {
          validationError = `${file.name || "File"}: ${validation.message}`;
        }
        continue;
      }
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        name: file.name || `foto-aktivitas-${Date.now()}.jpg`,
      });
    }
    if (accepted.length > 0) {
      setPhotoItems((prev) => [...prev, ...accepted]);
    }
    if (validationError) {
      setFormError(validationError);
    } else {
      setFormError("");
    }
    setSourceDialogOpen(false);
  }

  function handleGalleryChange(event) {
    const input = event.target;
    // Salin daftar file sebelum input dikosongkan; FileList bersifat live
    // sehingga value = "" dapat mengosongkannya di sebagian browser mobile.
    const files = Array.from(input.files || []);
    input.value = "";
    addPhotoFiles(files);
  }

  function removePhotoItem(id) {
    setPhotoItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const text = description.trim();
    if (!text) {
      setFormError("Keterangan aktivitas pengerjaan wajib diisi.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const formData = new FormData();
      formData.append("description", text);
      for (const item of photoItems) {
        formData.append("files", item.file, item.name);
      }

      const response = await fetch(`/api/tickets/${ticket.id}/activities`, {
        method: "POST",
        body: formData,
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setFormError(payload.message || "Gagal menyimpan aktivitas pengerjaan.");
        return;
      }

      toast.success("Aktivitas pengerjaan berhasil disimpan.");
      setDescription("");
      clearPhotoItems();
      router.refresh();
    } catch {
      setFormError("Terjadi kesalahan saat menyimpan aktivitas pengerjaan.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget || deletingId) return;
    setDeletingId(deleteTarget.id);
    setDeleteError("");

    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/activities/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setDeleteError(payload.message || "Gagal menghapus aktivitas pengerjaan.");
        return;
      }

      toast.success("Aktivitas pengerjaan berhasil dihapus.");
      setDeleteTarget(null);
      router.refresh();
    } catch {
      setDeleteError("Terjadi kesalahan saat menghapus aktivitas pengerjaan.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle>Aktivitas Pengerjaan</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Catatan berkala pekerjaan tiket beserta foto opsional. Jam aktivitas
            direkam otomatis oleh server (WIB). Minimal 1 aktivitas wajib diisi
            sebelum tiket dapat diselesaikan.
          </p>
        </div>
        <Badge
          variant={activities.length > 0 ? "success" : "warning"}
          className="shrink-0"
        >
          {activities.length} aktivitas
        </Badge>
      </CardHeader>

      <CardContent className="space-y-5">
        {canManage ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-xl border border-border bg-background/50 p-3.5"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="work-activity-description"
                className="block text-xs font-semibold text-foreground"
              >
                Keterangan Aktivitas <span className="text-danger">*</span>
              </label>
              <textarea
                id="work-activity-description"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  if (formError) setFormError("");
                }}
                disabled={submitting}
                placeholder="Contoh: Pemeriksaan jalur, pemasangan perangkat, dan pengujian koneksi..."
                className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            {photoItems.length > 0 ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {photoItems.map((item) => (
                  <div
                    key={item.id}
                    className="relative overflow-hidden rounded-xl border border-border bg-black"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={`Pratinjau ${item.name}`}
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Hapus foto aktivitas"
                      disabled={submitting}
                      onClick={() => removePhotoItem(item.id)}
                      className="absolute top-1.5 right-1.5 bg-black/55 text-white hover:bg-black/70 hover:text-white"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSourceDialogOpen(true)}
                disabled={submitting}
              >
                <Camera className="size-3.5" />
                {photoItems.length > 0
                  ? "Tambah Foto"
                  : "Ambil Foto (Opsional)"}
              </Button>
              <span className="text-[11px] text-muted-foreground">
                Jumlah foto tidak dibatasi; tidak mengurangi kuota Foto Tiket.
              </span>
            </div>

            {formError ? (
              <p
                role="alert"
                className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
              >
                {formError}
              </p>
            ) : null}

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                {submitting ? "Menyimpan..." : "Simpan Aktivitas"}
              </Button>
            </div>
          </form>
        ) : ticket.status === "DONE" ? (
          <p className="rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] text-muted-foreground">
            Tiket sudah selesai (DONE). Aktivitas pengerjaan bersifat read-only.
          </p>
        ) : ticket.status === "MENUNGGU_VERIFIKASI" ? (
          <p className="rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] text-muted-foreground">
            Tiket sedang menunggu verifikasi Helpdesk. Aktivitas pengerjaan
            bersifat read-only sampai diverifikasi atau ditolak.
          </p>
        ) : ticket.status === "PENDING" ? (
          <p className="rounded-xl border border-purple/30 bg-purple-soft px-3.5 py-2.5 text-[11px] font-medium text-purple">
            Tiket sedang pending. Aktivitas pengerjaan bersifat read-only
            sampai pekerjaan dilanjutkan.
          </p>
        ) : (
          <p className="rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[11px] font-medium text-warning">
            Hanya teknisi yang sedang bertugas pada tiket ini dan SUPER ADMIN
            yang dapat menambah atau menghapus aktivitas pengerjaan saat tiket
            berstatus PROSES atau DITOLAK.
          </p>
        )}

        {activities.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/25 px-4 py-5 text-center text-xs text-muted-foreground">
            Belum ada aktivitas pengerjaan.
            {(ticket.status === "PROSES" ||
              ticket.status === "DITOLAK") &&
            canManage
              ? " Isi minimal satu aktivitas agar tiket dapat diselesaikan."
              : ""}
          </div>
        ) : (
          <ol className="relative ml-2 space-y-4 border-l border-border pl-5">
            {activities.map((activity) => (
              <li key={activity.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute top-2 -left-[26px] size-2.5 rounded-full border-2 border-card bg-primary ring-2 ring-primary/20"
                />
                <div className="rounded-xl border border-border bg-background/50 p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Clock className="size-3.5 shrink-0 text-primary" />
                        {formatDateTime(activity.createdAt)}
                      </p>
                      {activity.createdBy?.name ? (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          oleh {activity.createdBy.name}
                        </p>
                      ) : null}
                    </div>
                    {canManage ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Hapus aktivitas pengerjaan"
                        className="text-danger hover:bg-danger-soft"
                        disabled={deletingId === activity.id}
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(activity);
                        }}
                      >
                        {deletingId === activity.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                      </Button>
                    ) : null}
                  </div>

                  <p className="mt-2 break-words whitespace-pre-line text-sm text-foreground">
                    {activity.description}
                  </p>

                  {(() => {
                    const activityPhotos =
                      Array.isArray(activity.photos) &&
                      activity.photos.length > 0
                        ? activity.photos
                        : activity.photoUrl
                          ? [
                              {
                                id: "legacy",
                                photoUrl: activity.photoUrl,
                                fileName: activity.photoFileName,
                              },
                            ]
                          : [];
                    if (activityPhotos.length === 0) return null;
                    return (
                      <div
                        className={cn(
                          "mt-2 grid gap-2",
                          activityPhotos.length === 1
                            ? "max-w-sm grid-cols-1"
                            : "grid-cols-2 sm:grid-cols-3"
                        )}
                      >
                        {activityPhotos.map((photo) => (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() =>
                              setPreviewActivity({
                                ...activity,
                                activePhotoUrl: photo.photoUrl,
                                activePhotoFileName: photo.fileName,
                              })
                            }
                            aria-label="Lihat detail foto aktivitas pengerjaan"
                            className="block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border bg-black outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={photo.photoUrl}
                              alt={
                                photo.fileName || "Foto aktivitas pengerjaan"
                              }
                              loading="lazy"
                              className="aspect-[4/3] w-full object-contain"
                            />
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>

      <Dialog open={sourceDialogOpen} onOpenChange={setSourceDialogOpen}>
        <DialogContent maxWidth="max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Foto Aktivitas Pengerjaan</DialogTitle>
            <DialogDescription>
              Pilih sumber foto: ambil langsung dari kamera HP atau pilih dari
              galeri. Format JPG, JPEG, PNG, atau WEBP maksimal 10 MB per foto.
              Jumlah foto tidak dibatasi.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setSourceDialogOpen(false);
                setCameraOpen(true);
              }}
              className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition hover:border-primary/50 hover:bg-muted/40 sm:flex-col sm:items-center sm:justify-center sm:gap-2 sm:py-3 sm:text-center"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Camera className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-foreground">
                  Ambil Foto
                </span>
                <span className="block text-[10px] text-muted-foreground">
                  Buka kamera HP
                </span>
              </span>
            </button>

            <label
              htmlFor="work-activity-gallery-input"
              className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition hover:border-primary/50 hover:bg-muted/40 sm:flex-col sm:items-center sm:justify-center sm:gap-2 sm:py-3 sm:text-center"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Images className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-foreground">
                  Pilih dari Galeri
                </span>
                <span className="block text-[10px] text-muted-foreground">
                  Foto tersimpan di HP
                </span>
              </span>
            </label>
            <input
              id="work-activity-gallery-input"
              ref={galleryInputRef}
              type="file"
              accept={IMAGE_ACCEPT_ATTR}
              multiple
              className="sr-only"
              onChange={handleGalleryChange}
            />
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSourceDialogOpen(false)}
            >
              Batal
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <TicketEvidenceCamera
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        ticketId={ticket.id}
        ticketNumber={ticket.ticketNumber}
        initialCoords={coords}
        title="Ambil Foto Aktivitas Pengerjaan"
        description="Foto diambil langsung dari kamera dan akan diberi frame, logo Permata, jam, dan koordinat lokasi. Foto aktivitas bersifat opsional dan terpisah dari kuota Foto Tiket."
        onCapture={(blob) => {
          const fileName = `foto-kamera-${Date.now()}.jpg`;
          const file = new File([blob], fileName, {
            type: blob.type || "image/jpeg",
            lastModified: Date.now(),
          });
          setPhotoItems((prev) => [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              file,
              previewUrl: URL.createObjectURL(blob),
              name: fileName,
            },
          ]);
          setCameraOpen(false);
          setFormError("");
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingId) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
        title="Hapus Aktivitas Pengerjaan?"
        description={
          deleteTarget
            ? `Aktivitas "${deleteTarget.description.slice(0, 120)}${deleteTarget.description.length > 120 ? "…" : ""}" akan dihapus permanen.`
            : ""
        }
        confirmLabel="Ya, Hapus"
        variant="destructive"
        loading={Boolean(deleteTarget) && deletingId === deleteTarget?.id}
        errorMessage={deleteError}
        onConfirm={handleDeleteConfirm}
      />

      <Dialog
        open={Boolean(previewActivity)}
        onOpenChange={(open) => {
          if (!open) setPreviewActivity(null);
        }}
      >
        <DialogContent maxWidth="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Foto Aktivitas Pengerjaan</DialogTitle>
            <DialogDescription>
              {previewActivity
                ? `${formatDateTime(previewActivity.createdAt)}${
                    previewActivity.createdBy?.name
                      ? ` · ${previewActivity.createdBy.name}`
                      : ""
                  }`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {previewActivity?.activePhotoUrl || previewActivity?.photoUrl ? (
            <div className="overflow-hidden rounded-xl border border-border bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  previewActivity.activePhotoUrl || previewActivity.photoUrl
                }
                alt={
                  previewActivity.activePhotoFileName ||
                  previewActivity.photoFileName ||
                  "Foto aktivitas pengerjaan"
                }
                className="max-h-[70dvh] w-full object-contain"
              />
            </div>
          ) : null}
          {previewActivity?.description ? (
            <p className="mt-3 break-words whitespace-pre-line rounded-xl bg-muted/40 px-3.5 py-2.5 text-xs text-foreground">
              {previewActivity.description}
            </p>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
