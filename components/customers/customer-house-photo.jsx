"use client";

import { useState } from "react";
import { X, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function CustomerHousePhoto({ photoUrl, customerName }) {
  const [open, setOpen] = useState(false);

  if (!photoUrl) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Lihat foto rumah customer"
        aria-label={`Lihat foto rumah customer ${customerName}`}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border bg-muted/20 outline-none transition focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photoUrl}
          alt={`Foto rumah customer ${customerName}`}
          loading="lazy"
          className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/25 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/70 px-3 py-1.5 text-[11px] font-medium text-white">
            <ZoomIn className="size-3.5" />
            Lihat Foto
          </span>
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent maxWidth="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Foto Rumah Customer</DialogTitle>
            <DialogDescription>{customerName}</DialogDescription>
          </DialogHeader>

          <div className="overflow-hidden rounded-xl border border-border bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl}
              alt={`Foto rumah customer ${customerName}`}
              className="mx-auto max-h-[70dvh] w-auto max-w-full object-contain"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="flex-1 justify-center sm:flex-none"
              onClick={() => setOpen(false)}
            >
              <X className="size-4" />
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
