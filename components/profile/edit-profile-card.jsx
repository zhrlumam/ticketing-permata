"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, UserPen } from "lucide-react";
import { FormField } from "@/components/shared/data-controls";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

export function EditProfileCard({ initialProfile }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(initialProfile?.name || "");
  const [email, setEmail] = useState(initialProfile?.email || "");
  const [phone, setPhone] = useState(initialProfile?.phone || "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        const map = {};
        if (Array.isArray(payload?.errors)) {
          for (const item of payload.errors) {
            if (item.field && !map[item.field]) {
              map[item.field] = item.message;
            }
          }
        }
        setFieldErrors(map);
        const msg = payload.message || "Gagal memperbarui profil.";
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }

      if (payload.data) {
        setName(payload.data.name || "");
        setEmail(payload.data.email || "");
        setPhone(payload.data.phone || "");
      }
      toast.success(payload.message || "Profil Anda berhasil diperbarui.");
      router.refresh();
    } catch {
      const msg = "Terjadi kesalahan jaringan saat menghubungi server.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center gap-3 space-y-0">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
          <UserPen className="size-5" />
        </div>
        <div>
          <CardTitle>Edit Profil Saya</CardTitle>
          <CardDescription>
            Perbarui nama, email, dan nomor telepon akun Anda sendiri.
            Perubahan email berlaku untuk login berikutnya.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <FormField
            htmlFor="profile-name"
            label="Nama Lengkap"
            required
            error={fieldErrors.name}
          >
            <Input
              id="profile-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              autoComplete="name"
              placeholder="Nama lengkap Anda"
              required
            />
          </FormField>

          <FormField
            htmlFor="profile-email"
            label="Email"
            required
            hint="Dipakai untuk masuk ke sistem."
            error={fieldErrors.email}
          >
            <Input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              autoComplete="email"
              placeholder="email@perusahaan.id"
              required
            />
          </FormField>

          <FormField
            htmlFor="profile-phone"
            label="Nomor Telepon / WhatsApp"
            hint="Boleh dikosongkan bila belum ada."
            error={fieldErrors.phone}
          >
            <Input
              id="profile-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={submitting}
              autoComplete="tel"
              placeholder="08xxxxxxxxxx"
            />
          </FormField>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Peran dan status aktif akun hanya dapat diubah oleh administrator
            melalui menu Pengguna.
          </p>

          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              "Simpan Profil"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
