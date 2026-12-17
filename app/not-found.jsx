import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { headers } from "next/headers";
import { LayoutDashboard, LogIn, SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getAuthenticatedUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Halaman Tidak Ditemukan",
};

function NotFoundCard({ user }) {
  return (
    <div className="surface-card w-full max-w-md p-6 text-center sm:p-7">
      <p className="font-stat text-4xl font-bold text-primary">404</p>
      <div className="mx-auto mb-3.5 mt-3 flex size-12 items-center justify-center rounded-xl bg-brand-soft text-primary">
        <SearchX className="size-6" />
      </div>

      <h1 className="font-heading text-lg font-semibold text-foreground sm:text-xl">
        Halaman Tidak Ditemukan
      </h1>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
        Tautan atau alamat yang Anda buka tidak tersedia, atau data yang
        Anda cari sudah tidak ada. Periksa kembali alamatnya, atau kembali
        ke dashboard.
      </p>

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
        {user ? (
          <Link
            href="/dashboard"
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "w-full gap-1.5 sm:w-auto"
            )}
          >
            <LayoutDashboard className="size-4" />
            Ke Dashboard
          </Link>
        ) : (
          <Link
            href="/login"
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "w-full gap-1.5 sm:w-auto"
            )}
          >
            <LogIn className="size-4" />
            Masuk ke Aplikasi
          </Link>
        )}
      </div>
    </div>
  );
}

async function NotFoundContent() {
  await io();

  let user = null;
  try {
    user = await getAuthenticatedUser();
  } catch {
    user = null;
  }

  // URL acak/terlarang yang dibuka pengguna tetap tercatat agar
  // percobaan probing terlihat di audit log.
  try {
    const h = await headers();
    const forwardedFor = h.get("x-forwarded-for");
    await recordAuditLog(prisma, {
      userId: user?.id || null,
      action: "PAGE_NOT_FOUND",
      entity: "NotFound",
      entityId: null,
      newData: { referer: h.get("referer")?.slice(0, 254) || null },
      ipAddress: forwardedFor
        ? forwardedFor.split(",")[0]?.trim().slice(0, 100)
        : h.get("x-real-ip")?.slice(0, 100) || null,
      userAgent: h.get("user-agent")?.slice(0, 500) || null,
    });
  } catch {
    // Pencatatan 404 tidak boleh mengubah halaman 404 itu sendiri.
  }

  return <NotFoundCard user={user} />;
}

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-background px-4 py-10">
      <Suspense fallback={<NotFoundCard user={null} />}>
        <NotFoundContent />
      </Suspense>
    </main>
  );
}
