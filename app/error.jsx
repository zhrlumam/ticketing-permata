"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { AlertTriangle, LayoutDashboard, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { reportClientError } from "@/lib/client-error-report";
import { cn } from "@/lib/utils";

export default function AppError({ error, retry }) {
  const reported = useRef(false);

  useEffect(() => {
    if (reported.current) return;
    reported.current = true;
    reportClientError({
      message: error instanceof Error ? error.message : String(error),
      digest: error && typeof error === "object" && "digest" in error ? String(error.digest) : null,
      stack: error instanceof Error ? error.stack : null,
    });
  }, [error]);

  const digest =
    error && typeof error === "object" && "digest" in error ? String(error.digest) : null;

  return (
    <main className="flex min-h-[50vh] flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="surface-card w-full max-w-md p-6 text-center sm:p-7">
        <div className="mx-auto mb-3.5 flex size-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
          <AlertTriangle className="size-6" />
        </div>

        <h1 className="font-heading text-lg font-semibold text-foreground sm:text-xl">
          Terjadi Kesalahan
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Aplikasi mengalami gangguan saat membuka halaman ini. Coba muat
          ulang, atau kembali ke dashboard. Detail teknisnya sudah dicatat
          di audit log.
        </p>

        {digest ? (
          <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 font-stat text-[11px] text-muted-foreground">
            Kode error: {digest}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button
            type="button"
            onClick={() => retry()}
            className="w-full gap-1.5 sm:w-auto"
          >
            <RotateCcw className="size-4" />
            Coba Lagi
          </Button>
          <Link
            href="/dashboard"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "w-full gap-1.5 sm:w-auto"
            )}
          >
            <LayoutDashboard className="size-4" />
            Ke Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
