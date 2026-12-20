"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

export function ProfileAvatarEditor({
  name,
  avatarUrl,
  uploadUrl = "/api/me/avatar",
  onChanged,
}) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);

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
      <UserAvatar name={name} avatarUrl={avatarUrl} className="size-16" />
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
