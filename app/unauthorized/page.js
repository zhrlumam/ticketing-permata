import Link from "next/link";
import { ArrowLeft, LogOut, ShieldAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { logoutAction } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Akses Ditolak",
};

export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-background px-4 py-10">
      <div className="surface-card w-full max-w-md p-6 text-center sm:p-7">
        <div className="mx-auto mb-3.5 flex size-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
          <ShieldAlert className="size-6" />
        </div>

        <h1 className="font-heading text-lg font-semibold text-foreground sm:text-xl">
          Akses Ditolak
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Role Anda tidak memiliki izin untuk membuka halaman ini.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "w-full gap-1.5 sm:w-auto"
            )}
          >
            <ArrowLeft className="size-4" />
            Dashboard
          </Link>

          <form action={logoutAction} className="w-full sm:w-auto">
            <Button
              type="submit"
              variant="destructive"
              size="default"
              className="w-full sm:w-auto"
            >
              <LogOut className="size-4" />
              Keluar
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
