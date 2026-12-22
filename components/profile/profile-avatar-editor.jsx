"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2, ZoomIn } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

export function ProfileAvatarEditor({
  name,
  avatarUrl,
  email,
  phone,
  roleName,
  isActive,
  joinedAt,
  uploadUrl = "/api/me/avatar",
  onChanged,
}) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const busy = uploading || removing;
  const hasPhoto = Boolean(avatarUrl);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Format foto tidak didukung. Gunakan JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      toast.error("Ukuran foto profil maksimal 2 MB.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setUploading(true);
    try {
      const response = await fetch(uploadUrl, {
        method: "POST",
        body: formData,
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menyimpan foto profil.");
        return;
      }

      toast.success("Foto profil berhasil diperbarui.");
      if (onChanged) {
        onChanged(payload.data || null);
      } else {
        router.refresh();
      }
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setUploading(false);
    }
  }

  async function handleRemovePhoto() {
    if (!window.confirm("Hapus foto profil? Logo Permata akan dipakai kembali sebagai foto bawaan.")) {
      return;
    }

    setRemoving(true);
    try {
      const response = await fetch(uploadUrl, { method: "DELETE" });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus foto profil.");
        return;
      }

      toast.success("Foto profil berhasil dihapus.");
      if (onChanged) {
        onChanged(payload.data || null);
      } else {
        router.refresh();
      }
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="flex max-w-full flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        title="Klik untuk melihat detail foto profil"
        aria-label="Lihat detail foto profil"
        className="group relative shrink-0 cursor-zoom-in rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <UserAvatar name={name} avatarUrl={avatarUrl} className="size-16" />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/45 opacity-0 transition-opacity group-hover:opacity-100">
          <ZoomIn className="size-5 text-white" />
        </span>
      </button>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent maxWidth="max-w-sm">
          <DialogHeader className="text-center">
            <DialogTitle>Detail Foto Profil</DialogTitle>
            <DialogDescription>
              {avatarUrl
                ? "Foto profil yang sedang digunakan."
                : "Belum ada foto profil. Logo Permata Data dipakai sebagai foto bawaan."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex justify-center">
            <UserAvatar
              name={name}
              avatarUrl={avatarUrl}
              className="size-28 shadow-sm"
            />
          </div>

          <div className="mt-4 space-y-3 rounded-xl border border-border bg-background/60 p-4 text-sm">
            <div className="text-center">
              <p className="text-base font-semibold text-foreground">{name}</p>
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                {roleName ? <RoleBadge roleName={roleName} /> : null}
                {typeof isActive === "boolean" ? (
                  <StatusBadge isActive={isActive} />
                ) : null}
              </div>
            </div>
            <dl className="space-y-2 border-t border-border pt-3 text-xs">
              {email ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">Email</dt>
                  <dd className="min-w-0 break-all text-right font-medium text-foreground">
                    {email}
                  </dd>
                </div>
              ) : null}
              {phone ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">Telepon</dt>
                  <dd className="min-w-0 break-all text-right font-medium text-foreground">
                    {phone}
                  </dd>
                </div>
              ) : null}
              {joinedAt ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">
                    Bergabung sejak
                  </dt>
                  <dd className="text-right font-medium text-foreground">
                    {joinedAt}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </DialogContent>
      </Dialog>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 sm:flex-none">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Camera className="size-3.5" />
            )}
            {uploading ? "Mengunggah..." : hasPhoto ? "Ganti Foto" : "Tambah Foto"}
          </Button>
          {hasPhoto ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              onClick={handleRemovePhoto}
              title="Hapus Foto"
              aria-label="Hapus Foto"
              className="text-danger hover:bg-danger-soft"
            >
              {removing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
            </Button>
          ) : null}
        </div>
        <p className="text-[11px] text-muted-foreground">
          JPG, PNG, WebP · maks. 2 MB
        </p>
      </div>
    </div>
  );
}
