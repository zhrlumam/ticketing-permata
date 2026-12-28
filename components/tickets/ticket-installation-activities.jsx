"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Clock,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { TicketEvidenceCamera } from "@/components/tickets/ticket-evidence-camera";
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

export function TicketInstallationActivities({
  ticket,
  canManage = false,
  coords = null,
}) {
  const router = useRouter();
  const toast = useToast();
  const activities = ticket.installation?.activities || [];

  const [description, setDescription] = useState("");
  const [photoBlob, setPhotoBlob] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [previewActivity, setPreviewActivity] = useState(null);

  const photoPreviewUrl = useMemo(
    () => (photoBlob ? URL.createObjectURL(photoBlob) : ""),
    [photoBlob]
  );

  useEffect(() => {
    if (!photoPreviewUrl) return undefined;
    return () => URL.revokeObjectURL(photoPreviewUrl);
  }, [photoPreviewUrl]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const text = description.trim();
    if (!text) {
      setFormError("Keterangan aktivitas wajib diisi.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const formData = new FormData();
      formData.append("description", text);
      if (photoBlob) {
        formData.append(
          "file",
          photoBlob,
          `foto-aktivitas-${Date.now()}.jpg`
        );
      }

      const response = await fetch(
        `/api/tickets/${ticket.id}/installation-activities`,
        {
          method: "POST",
          body: formData,
        }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setFormError(payload.message || "Gagal menyimpan Aktivitas Instalasi.");
        return;
      }

      toast.success("Aktivitas Instalasi berhasil disimpan.");
      setDescription("");
      setPhotoBlob(null);
      router.refresh();
    } catch {
      setFormError("Terjadi kesalahan saat menyimpan Aktivitas Instalasi.");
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
        `/api/tickets/${ticket.id}/installation-activities/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        setDeleteError(payload.message || "Gagal menghapus Aktivitas Instalasi.");
        return;
      }

      toast.success("Aktivitas Instalasi berhasil dihapus.");
      setDeleteTarget(null);
      router.refresh();
    } catch {
      setDeleteError("Terjadi kesalahan saat menghapus Aktivitas Instalasi.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle>Aktivitas Instalasi</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Catatan berkala pekerjaan Instalasi beserta foto opsional. Jam
            aktivitas direkam otomatis oleh server (WIB). Minimal 1 aktivitas
            wajib diisi sebelum tiket dapat diselesaikan.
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
                htmlFor="installation-activity-description"
                className="block text-xs font-semibold text-foreground"
              >
                Keterangan Aktivitas <span className="text-danger">*</span>
              </label>
              <textarea
                id="installation-activity-description"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  if (formError) setFormError("");
                }}
                disabled={submitting}
                placeholder="Contoh: Pemasangan kabel dari ODP menuju rumah customer..."
                className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            {photoPreviewUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-border bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreviewUrl}
                  alt="Pratinjau foto aktivitas Instalasi"
                  className="max-h-64 w-full object-contain"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Hapus foto aktivitas"
                  disabled={submitting}
                  onClick={() => setPhotoBlob(null)}
                  className="absolute top-2 right-2 bg-black/55 text-white hover:bg-black/70 hover:text-white"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCameraOpen(true)}
                disabled={submitting}
              >
                <Camera className="size-3.5" />
                {photoBlob ? "Ganti Foto" : "Ambil Foto (Opsional)"}
              </Button>
              <span className="text-[11px] text-muted-foreground">
                Maksimal 1 foto per aktivitas; tidak mengurangi kuota Foto
                Tiket.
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
            Tiket sudah selesai (DONE). Aktivitas Instalasi bersifat read-only.
          </p>
        ) : ticket.status === "MENUNGGU_VERIFIKASI" ? (
          <p className="rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] text-muted-foreground">
            Tiket sedang menunggu verifikasi Helpdesk. Aktivitas Instalasi
            bersifat read-only sampai diverifikasi atau ditolak.
          </p>
        ) : (
          <p className="rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[11px] font-medium text-warning">
            Hanya Teknisi dengan role tambahan SERPO yang sedang menangani tiket
            ini yang dapat menambah atau menghapus Aktivitas Instalasi saat
            tiket berstatus PROSES atau DITOLAK.
          </p>
        )}

        {activities.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/25 px-4 py-5 text-center text-xs text-muted-foreground">
            Belum ada Aktivitas Instalasi.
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
                        aria-label="Hapus Aktivitas Instalasi"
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

                  {activity.photoUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreviewActivity(activity)}
                      aria-label="Lihat detail foto aktivitas Instalasi"
                      className="mt-2 block w-full max-w-sm cursor-zoom-in overflow-hidden rounded-xl border border-border bg-black outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activity.photoUrl}
                        alt={activity.photoFileName || "Foto aktivitas Instalasi"}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-contain"
                      />
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>

      <TicketEvidenceCamera
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        ticketId={ticket.id}
        ticketNumber={ticket.ticketNumber}
        initialCoords={coords}
        title="Ambil Foto Aktivitas Instalasi"
        description="Foto harus diambil langsung dari kamera dan akan diberi frame, logo Permata, jam, dan koordinat lokasi. Foto aktivitas bersifat opsional dan terpisah dari kuota Foto Tiket."
        onCapture={(blob) => {
          setPhotoBlob(blob);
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
        title="Hapus Aktivitas Instalasi?"
        description={
          deleteTarget
            ? `Aktivitas "${deleteTarget.description.slice(0, 120)}${deleteTarget.description.length > 120 ? "…" : ""}" akan dihapus permanen.`
            : ""
        }
        confirmLabel="Ya, Hapus"
        variant="destructive"
        loading={
          Boolean(deleteTarget) && deletingId === deleteTarget?.id
        }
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
            <DialogTitle>Foto Aktivitas Instalasi</DialogTitle>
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
          {previewActivity?.photoUrl ? (
            <div className="overflow-hidden rounded-xl border border-border bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewActivity.photoUrl}
                alt={previewActivity.photoFileName || "Foto aktivitas Instalasi"}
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
