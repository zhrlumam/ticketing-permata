"use client";

import { useState } from "react";
import { AlertCircle, CalendarClock, Loader2, Pause } from "lucide-react";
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

export function PendingTicketDialog({
  open,
  onOpenChange,
  ticket,
  onSuccess,
}) {
  const [reason, setReason] = useState("");
  const [pendingUntil, setPendingUntil] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setErrorMessage("Alasan pending wajib diisi.");
      return;
    }
    if (trimmed.length < 3) {
      setErrorMessage("Alasan pending minimal 3 karakter.");
      return;
    }

    let pendingUntilIso;
    if (pendingUntil) {
      const parsed = new Date(pendingUntil);
      if (Number.isNaN(parsed.getTime())) {
        setErrorMessage("Format jadwal lanjut tidak valid.");
        return;
      }
      if (parsed.getTime() <= Date.now()) {
        setErrorMessage("Jadwal lanjut harus di masa depan.");
        return;
      }
      pendingUntilIso = parsed.toISOString();
    }

    setSubmitting(true);
    setErrorMessage("");
    try {
      const response = await fetch(`/api/tickets/${ticket.id}/pending`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: trimmed,
          ...(pendingUntilIso ? { pendingUntil: pendingUntilIso } : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal men-pending tiket.");
        return;
      }

      setReason("");
      setPendingUntil("");
      onOpenChange(false);
      onSuccess?.(payload.data, payload.message);
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat men-pending tiket.");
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
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-purple-soft text-purple">
              <Pause className="size-5" />
            </div>
            <div>
              <DialogTitle>Pending Ticket</DialogTitle>
              <DialogDescription>
                Jeda pengerjaan tiket, misalnya karena pelanggan meminta
                re-schedule. Waktu pending tidak dihitung sebagai durasi
                performa teknisi.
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
            htmlFor="pending-ticket-reason"
            label="Alasan Pending"
            required
            hint="Wajib diisi. Contoh: Pelanggan minta jadwal ulang ke hari Sabtu."
          >
            <textarea
              id="pending-ticket-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={submitting}
              placeholder="Tuliskan alasan tiket di-pending..."
              rows={3}
              maxLength={500}
              required
              className="flex min-h-[84px] w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </FormField>

          <FormField
            htmlFor="pending-ticket-until"
            label="Rencana Jadwal Lanjut (Opsional)"
            hint="Boleh dikosongkan. Jadwal hanya pengingat dan tidak melanjutkan tiket otomatis."
          >
            <div className="relative">
              <CalendarClock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="pending-ticket-until"
                type="datetime-local"
                value={pendingUntil}
                onChange={(event) => setPendingUntil(event.target.value)}
                disabled={submitting}
                className="flex h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </FormField>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Memproses...
                </>
              ) : (
                <>
                  <Pause className="size-4" />
                  Pending Ticket
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
