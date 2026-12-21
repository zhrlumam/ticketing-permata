"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { loginSchema } from "@/lib/validations/auth";

export function LoginForm({ callbackUrl = "/dashboard" }) {
  const [error, setError] = useState(null);
  const [isPending, setIsPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isPending) return;

    setError(null);
    const formData = new FormData(event.currentTarget);
    const rawEmail = formData.get("email");
    const rawPassword = formData.get("password");
    const rememberMe = formData.get("rememberMe") === "on";

    const parsed = loginSchema.safeParse({
      email: typeof rawEmail === "string" ? rawEmail : "",
      password: typeof rawPassword === "string" ? rawPassword : "",
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Input tidak valid.");
      return;
    }

    setIsPending(true);
    try {
      const result = await signIn("credentials", {
        email: parsed.data.email,
        password: parsed.data.password,
        rememberMe: rememberMe ? "true" : "false",
        redirect: false,
        redirectTo: callbackUrl,
      });

      if (result?.ok && !result?.error) {
        // Navigasi relatif di client agar origin + port aktif (termasuk di balik NAT) tetap terbawa.
        window.location.assign(callbackUrl);
        return;
      }

      if (
        result?.code === "account_inactive" ||
        result?.error === "account_inactive"
      ) {
        setError(
          "Akun Anda berstatus nonaktif. Silakan hubungi Super Admin."
        );
      } else if (result?.error === "CredentialsSignin") {
        setError("Email atau password tidak sesuai.");
      } else if (result?.error === "MissingCSRF") {
        setError(
          "Sesi login kedaluwarsa. Muat ulang halaman lalu coba lagi."
        );
      } else if (result?.error === "Configuration") {
        setError(
          "Konfigurasi autentikasi server bermasalah. Hubungi administrator."
        );
      } else {
        setError("Gagal melakukan autentikasi. Silakan coba lagi.");
      }
    } catch {
      setError("Gagal melakukan autentikasi. Silakan coba lagi.");
    }
    setIsPending(false);
  }

  return (
    <div className="surface-card w-full max-w-md overflow-hidden p-5 sm:p-7">
      <div className="mb-5 text-center">
        <div className="mb-2 flex justify-center">
          <BrandLogo size={48} className="size-11 sm:size-12" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-purple">
          Operational Management System
        </p>
        <h1 className="font-heading mt-1 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
          Masuk ke Akun
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Masukkan email dan password Anda untuk melanjutkan.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="email"
            className="block text-xs font-semibold text-foreground"
          >
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              disabled={isPending}
              placeholder="nama@perusahaan.com"
              className="h-11 w-full rounded-xl border border-input bg-card pr-3.5 pl-10 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-xs font-semibold text-foreground"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              disabled={isPending}
              placeholder="Masukkan password"
              className="h-11 w-full rounded-xl border border-input bg-card pr-11 pl-10 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus:border-primary focus:ring-3 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Sembunyikan password" : "Tampilkan password"
              }
              className="absolute top-1/2 right-2.5 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="rememberMe"
            className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-normal text-muted-foreground select-none"
          >
            <input
              id="rememberMe"
              name="rememberMe"
              type="checkbox"
              disabled={isPending}
              className="size-3.5 shrink-0 cursor-pointer rounded-[4px] border-input accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
            />
            Remember Me
          </label>
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="mt-1 w-full font-semibold"
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Memproses...
            </>
          ) : (
            "Masuk"
          )}
        </Button>
      </form>

      <div className="mt-5 border-t border-border pt-4 text-center">
        <Link
          href="/"
          className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Kembali ke beranda
        </Link>
      </div>
    </div>
  );
}
