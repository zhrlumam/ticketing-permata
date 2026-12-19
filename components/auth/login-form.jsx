"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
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
import { loginAction } from "@/lib/actions/auth";

const initialState = { error: null };

export function LoginForm({ callbackUrl = "/dashboard" }) {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState
  );
  const [showPassword, setShowPassword] = useState(false);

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

      {state?.error ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      ) : null}

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />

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
