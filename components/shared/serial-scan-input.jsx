"use client";

import { useState } from "react";
import { ScanBarcode } from "lucide-react";
import { BarcodeScannerDialog } from "@/components/shared/barcode-scanner-dialog";
import { cn } from "@/lib/utils";

export function SerialScanInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  disabled = false,
  className,
  scannerTitle,
  scannerDescription,
}) {
  const [scannerOpen, setScannerOpen] = useState(false);

  return (
    <>
      <div className="flex items-stretch gap-1.5">
        <input
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(className, "min-w-0 flex-1")}
        />
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          disabled={disabled}
          title="Scan barcode modem dengan kamera"
          aria-label={`Scan barcode ${ariaLabel || "SN Modem"}`}
          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-input bg-card text-muted-foreground transition hover:border-primary/40 hover:bg-muted hover:text-primary focus-visible:border-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ScanBarcode className="size-4" />
        </button>
      </div>

      <BarcodeScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDetected={(serial) => onChange(serial)}
        title={scannerTitle}
        description={scannerDescription}
      />
    </>
  );
}
