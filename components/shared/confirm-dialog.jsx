"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Dialog konfirmasi standar untuk tindakan penting atau berisiko.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Ya, Lanjutkan",
  cancelLabel = "Batal",
  variant = "destructive",
  loading = false,
  confirmDisabled = false,
  errorMessage,
  onConfirm,
  children,
}) {
  const buttonVariant = variant === "destructive" ? "destructive" : "default";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-md">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div
              className={
                variant === "destructive"
                  ? "flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger"
                  : "flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning"
              }
            >
              <AlertTriangle className="size-5" />
            </div>
            <div>
              <DialogTitle>{title}</DialogTitle>
              {description ? (
                <DialogDescription>{description}</DialogDescription>
              ) : null}
            </div>
          </div>
        </DialogHeader>

        {children}

        {errorMessage ? (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
          >
            {errorMessage}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="flex-1 justify-center sm:flex-none"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={buttonVariant}
            className="flex-1 justify-center sm:flex-none"
            onClick={onConfirm}
            disabled={loading || confirmDisabled}
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Memproses...
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
