"use client";

import { useRef, useState } from "react";
import { Camera, Images, Loader2, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { NocCameraModal } from "@/components/noc/noc-camera-modal";
import {
  getCurrentCoordinates,
  watermarkPhotoFile,
} from "@/lib/photo-watermark";

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 12;

export function NocPhotoDialog({
  open,
  onOpenChange,
  report,
  activityTitle = "",
  onUploaded,
}) {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pending, setPending] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const existing = Array.isArray(report?.attachments) ? report.attachments : [];
  const label = activityTitle ? `NOC · ${activityTitle}` : "NOC";

  function clearPending() {
    setPending((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  }

  function handleClose(nextOpen) {
    if (uploading) return;
    if (!nextOpen) {
      clearPending();
      setError("");
    }
    onOpenChange(nextOpen);
  }

  function addStampedFile(stampedFile) {
    const remaining = MAX_ATTACHMENTS - existing.length - pending.length;
    if (remaining <= 0) {
      setError(`Maksimal ${MAX_ATTACHMENTS} gambar per pekerjaan.`);
      return;
    }
    setPending((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file: stampedFile,
        previewUrl: URL.createObjectURL(stampedFile),
        caption: "",
      },
    ]);
    setError("");
  }

  async function handlePickGallery(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (files.length === 0) return;

    const remaining = MAX_ATTACHMENTS - existing.length - pending.length;
    if (remaining <= 0) {
      setError(`Maksimal ${MAX_ATTACHMENTS} gambar per pekerjaan.`);
      return;
    }

    const valid = files.filter((file) => {
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
        setError(`Format "${file.name}" tidak didukung. Gunakan JPG, PNG, atau WebP.`);
        return false;
      }
      if (file.size > MAX_IMAGE_SIZE) {
        setError(`Ukuran "${file.name}" melebihi 10 MB.`);
        return false;
      }
      return true;
    }).slice(0, remaining);

    if (valid.length === 0) return;

    const coords = await getCurrentCoordinates();
    const stampedItems = [];
    let stampError = "";
    for (const file of valid) {
      try {
        const stamped = await watermarkPhotoFile(file, { coords, label });
        stampedItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          file: stamped,
          previewUrl: URL.createObjectURL(stamped),
          caption: "",
        });
      } catch {
        if (!stampError) {
          stampError = `Gagal memberi watermark pada "${file.name}". Coba foto lain atau periksa izin browser.`;
        }
      }
    }
    if (stampedItems.length > 0) {
      setPending((prev) => [...prev, ...stampedItems]);
    }
    if (stampError) setError(stampError);
  }

  async function handleUpload() {
    if (!report?.id || pending.length === 0) return;
    setUploading(true);
    setError("");

    const uploaded = [];
    const succeededIds = new Set();
    try {
      for (const item of pending) {
        const formData = new FormData();
        formData.append("file", item.file);
        if (item.caption.trim()) {
          formData.append("caption", item.caption.trim());
        }
        const res = await fetch(`/api/noc-reports/${report.id}/attachments`, {
          method: "POST",
          body: formData,
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload?.success) {
          throw new Error(payload?.message || "Gagal mengunggah foto.");
        }
        uploaded.push(payload.data);
        succeededIds.add(item.id);
      }

      toast.success(`${uploaded.length} foto berhasil diunggah.`);
      clearPending();
      onUploaded?.(report.id, uploaded);
      onOpenChange(false);
    } catch (err) {
      if (uploaded.length > 0) {
        pending
          .filter((item) => succeededIds.has(item.id))
          .forEach((item) => URL.revokeObjectURL(item.previewUrl));
        setPending((prev) =>
          prev.filter((item) => !succeededIds.has(item.id))
        );
        onUploaded?.(report.id, uploaded);
        toast.success(`${uploaded.length} foto berhasil diunggah.`);
      }
      setError(err?.message || "Gagal mengunggah foto.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Tambah Foto Pendukung
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Pilih sumber foto: ambil langsung dari kamera atau pilih dari
              galeri. Format JPG, JPEG, PNG, atau WEBP maksimal 10 MB per foto.
              Foto otomatis diberi logo Permata, jam WIB, dan koordinat lokasi.
              Maksimal {MAX_ATTACHMENTS} foto per pekerjaan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                disabled={uploading}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-4 py-5 text-center transition hover:border-primary/40 hover:bg-brand-soft/40 disabled:opacity-50"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-primary">
                  <Camera className="size-5" />
                </span>
                <span className="text-xs font-semibold text-foreground">
                  Ambil Foto
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Buka kamera
                </span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-4 py-5 text-center transition hover:border-primary/40 hover:bg-brand-soft/40 disabled:opacity-50"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-primary">
                  <Images className="size-5" />
                </span>
                <span className="text-xs font-semibold text-foreground">
                  Pilih dari Galeri
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Foto tersimpan di perangkat
                </span>
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={handlePickGallery}
            />

            {error ? (
              <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
                {error}
              </p>
            ) : null}

            {pending.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-4 text-center text-xs text-muted-foreground">
                Belum ada foto dipilih. Ambil foto lewat kamera atau pilih dari
                galeri. Anda dapat memilih beberapa foto sekaligus.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {pending.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-lg border border-border bg-card p-2"
                  >
                    <img
                      src={item.previewUrl}
                      alt="Preview"
                      className="size-14 shrink-0 rounded-md object-cover"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <Input
                        value={item.caption}
                        onChange={(e) =>
                          setPending((prev) =>
                            prev.map((p) =>
                              p.id === item.id
                                ? { ...p, caption: e.target.value }
                                : p
                            )
                          )
                        }
                        placeholder="Keterangan foto (opsional)"
                        maxLength={300}
                        className="h-8 text-xs"
                        disabled={uploading}
                      />
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0 text-muted-foreground hover:text-danger"
                      onClick={() => {
                        URL.revokeObjectURL(item.previewUrl);
                        setPending((prev) =>
                          prev.filter((p) => p.id !== item.id)
                        );
                      }}
                      disabled={uploading}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleClose(false)}
              disabled={uploading}
            >
              <X className="size-3.5" />
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleUpload}
              disabled={uploading || pending.length === 0}
            >
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              Unggah Foto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NocCameraModal
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        label={label}
        onCapture={addStampedFile}
      />
    </>
  );
}
