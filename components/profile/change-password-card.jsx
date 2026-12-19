"use client";

import { useState } from "react";
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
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

function PasswordInput({
  id,
  value,
  onChange,
  disabled,
  autoComplete,
  placeholder,
  required,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        disabled={disabled}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
        className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function ChangePasswordCard() {
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/me/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const payload = await response.json();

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
        const msg = payload.message || "Gagal memperbarui password.";
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success(
        payload.message || "Password Anda berhasil diperbarui."
      );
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
          <KeyRound className="size-5" />
        </div>
        <div>
          <CardTitle>Keamanan &amp; Ganti Password</CardTitle>
          <CardDescription>
            Gunakan password minimal 8 karakter dengan kombinasi huruf dan
            angka.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="max-w-md space-y-4">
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
            htmlFor="profile-current-password"
            label="Password Saat Ini"
            required
            error={fieldErrors.currentPassword}
          >
            <PasswordInput
              id="profile-current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={submitting}
              autoComplete="current-password"
              required
            />
          </FormField>

          <FormField
            htmlFor="profile-new-password"
            label="Password Baru"
            required
            error={fieldErrors.newPassword}
          >
            <PasswordInput
              id="profile-new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={submitting}
              autoComplete="new-password"
              placeholder="Min. 8 karakter, huruf & angka"
              required
            />
          </FormField>

          <FormField
            htmlFor="profile-confirm-password"
            label="Konfirmasi Password Baru"
            required
            error={fieldErrors.confirmPassword}
          >
            <PasswordInput
              id="profile-confirm-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={submitting}
              autoComplete="new-password"
              required
            />
          </FormField>

          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              "Perbarui Password"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
