"use client";

import { useState } from "react";
import { AlertCircle, Ban, Loader2 } from "lucide-react";
import { FormField } from "@/components/shared/data-controls";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function CancelTicketDialog({
  open,
  onOpenChange,
  ticket,
  onSuccess,
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setErrorMessage("Alasan pembatalan wajib diisi.");
      return;
    }
    if (trimmed.length < 3) {
      setErrorMessage("Alasan pembatalan minimal 3 karakter.");
      return;
    }

    setSubmitting(true);
    setErrorMessage("");
    try {
      const response = await fetch(`/api/tickets/${ticket.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: trimmed }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal membatalkan tiket.");
        return;
      }

      setReason("");
      onOpenChange(false);
      onSuccess?.(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat membatalkan tiket.");
    } finally {
      setSubmitting(false);
    }
  }

  const locationOrCustomer =
    ticket?.type === "PEMELIHARAAN"
      ? ticket?.pemeliharaan?.lokasi ||
        ticket?.pemeliharaan?.namaObjek ||
        ticket?.customerName ||
        "-"
      : ticket?.customerName || "-";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-md">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
              <Ban className="size-5" />
            </div>
            <div>
              <DialogTitle>Batalkan Tiket</DialogTitle>
              <DialogDescription>
                Tiket yang dibatalkan tidak akan dihapus dan nomor tiket tetap
                terpakai. Tindakan ini tidak dapat dikembalikan.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-1.5 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Nomor Tiket</span>
            <span className="font-stat font-semibold text-foreground">
              {ticket?.ticketNumber || "-"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Jenis Tiket</span>
            <span className="font-semibold text-foreground">
              {ticket?.typeLabel || ticket?.type || "-"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Pelanggan / Lokasi</span>
            <span className="truncate font-semibold text-foreground">
              {locationOrCustomer}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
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
            htmlFor="cancel-ticket-reason"
            label="Alasan Pembatalan"
            required
            hint="Wajib diisi. Alasan akan disimpan permanen sebagai arsip pembatalan."
          >
            <textarea
              id="cancel-ticket-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
              placeholder="Tuliskan alasan pembatalan tiket..."
              rows={3}
              maxLength={500}
              required
              className="flex min-h-[84px] w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </FormField>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Kembali
            </Button>
            <Button type="submit" variant="destructive" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Membatalkan...
                </>
              ) : (
                <>
                  <Ban className="size-4" />
                  Konfirmasi Batalkan
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
