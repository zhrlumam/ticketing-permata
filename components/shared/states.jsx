import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Tampilan kondisi data kosong yang informatif dan dapat diberi aksi lanjutan.
 */
export function EmptyState({
  icon: Icon = Inbox,
  title = "Belum ada data",
  description,
  action,
  className,
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-12 text-center",
        className
      )}
    >
      <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-brand-soft text-primary">
        <Icon className="size-5" />
      </div>
      <p className="font-heading text-sm font-semibold text-foreground">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/**
 * Indikator loading standar.
 */
export function LoadingState({ message = "Memuat data...", className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2.5 px-6 py-14 text-center text-sm text-muted-foreground",
        className
      )}
    >
      <div className="flex size-10 items-center justify-center rounded-xl bg-brand-soft text-primary">
        <Loader2 className="size-5 animate-spin" />
      </div>
      <span className="text-xs font-medium">{message}</span>
    </div>
  );
}

/**
 * Tampilan kondisi gagal memuat data dengan tombol coba lagi opsional.
 */
export function ErrorState({
  title = "Gagal memuat data",
  message = "Terjadi kendala saat mengambil data dari server.",
  onRetry,
  retryLabel = "Coba Lagi",
  className,
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        className
      )}
    >
      <div className="flex size-11 items-center justify-center rounded-xl bg-danger-soft text-danger">
        <AlertCircle className="size-5" />
      </div>
      <div>
        <p className="font-heading text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
          {message}
        </p>
      </div>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
