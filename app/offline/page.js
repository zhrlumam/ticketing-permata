import Link from "next/link";
import { WifiOff } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Offline",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-background px-4 py-10">
      <div className="surface-card w-full max-w-md p-6 text-center sm:p-7">
        <div className="mx-auto mb-3.5 flex size-12 items-center justify-center rounded-xl bg-brand-soft text-primary">
          <WifiOff className="size-6" />
        </div>

        <h1 className="font-heading text-lg font-semibold text-foreground sm:text-xl">
          Tidak Ada Koneksi Internet
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Halaman yang Anda buka belum tersedia di cache. Periksa koneksi
          jaringan Anda, lalu coba muat ulang halaman.
        </p>

        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className={cn(buttonVariants({ variant: "default", size: "default" }))}
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
