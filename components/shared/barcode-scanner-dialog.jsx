"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const BARCODE_FORMATS = [
  "code_128",
  "code_39",
  "code_93",
  "codabar",
  "ean_13",
  "ean_8",
  "itf",
  "upc_a",
  "upc_e",
  "qr_code",
];

function getBarcodeDetectorConstructor() {
  if (typeof globalThis === "undefined") return null;
  return typeof globalThis.BarcodeDetector === "function"
    ? globalThis.BarcodeDetector
    : null;
}

export function BarcodeScannerDialog({
  open,
  onOpenChange,
  onDetected,
  title = "Scan Barcode Modem",
  description = "Arahkan kamera ke barcode modem. Hasil scan otomatis mengisi kolom SN Modem; input manual tetap bisa dilakukan.",
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const detectorRef = useRef(null);
  const scannerControlsRef = useRef(null);
  const detectedRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  const onOpenChangeRef = useRef(onOpenChange);

  const [starting, setStarting] = useState(false);
  const [ready, setReady] = useState(false);
  const [cameraError, setCameraError] = useState("");

  useEffect(() => {
    onDetectedRef.current = onDetected;
    onOpenChangeRef.current = onOpenChange;
  }, [onDetected, onOpenChange]);

  const stopCamera = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (scannerControlsRef.current) {
      try {
        scannerControlsRef.current.stop();
      } catch {
        // Abaikan kegagalan penghentian scanner saat dialog ditutup.
      }
      scannerControlsRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    detectorRef.current = null;
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    detectedRef.current = false;

    function handleDetected(rawValue) {
      if (cancelled || detectedRef.current) return;
      detectedRef.current = true;
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(80);
      }
      onDetectedRef.current?.(rawValue);
      onOpenChangeRef.current?.(false);
    }

    async function startNativeScanner(Detector) {
      let formats = [];
      try {
        const supported = await Detector.getSupportedFormats?.();
        if (Array.isArray(supported)) {
          formats = BARCODE_FORMATS.filter((format) =>
            supported.includes(format)
          );
        }
      } catch {
        // Jika daftar format tidak tersedia, pakai format bawaan detector.
      }

      if (cancelled) return;
      const detector =
        formats.length > 0 ? new Detector({ formats }) : new Detector();
      detectorRef.current = detector;

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (cancelled) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        for (const track of stream.getTracks()) track.stop();
        streamRef.current = null;
        return;
      }

      video.srcObject = stream;
      await video.play().catch(() => {});
      if (cancelled) return;

      setStarting(false);
      setReady(true);

      async function scanFrame() {
        if (cancelled || detectedRef.current) return;
        const currentVideo = videoRef.current;
        const currentDetector = detectorRef.current;

        if (
          currentVideo &&
          currentDetector &&
          currentVideo.readyState >= 2 &&
          currentVideo.videoWidth > 0
        ) {
          try {
            const results = await currentDetector.detect(currentVideo);
            const rawValue = results
              ?.find((result) => String(result?.rawValue || "").trim())
              ?.rawValue?.trim();
            if (rawValue) {
              handleDetected(rawValue);
              return;
            }
          } catch {
            // Abaikan frame yang gagal dibaca dan lanjut ke frame berikutnya.
          }
        }

        if (!cancelled && !detectedRef.current) {
          timerRef.current = setTimeout(scanFrame, 250);
        }
      }

      timerRef.current = setTimeout(scanFrame, 100);
    }

    async function startFallbackScanner() {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      if (cancelled) return;

      const reader = new BrowserMultiFormatReader(undefined, {
        delayBetweenScanAttempts: 150,
        delayBetweenScanSuccess: 250,
        tryPlayVideoTimeout: 5000,
      });
      const video = videoRef.current;
      if (!video) return;

      const controls = await reader.decodeFromConstraints(
        {
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        video,
        (result, _error, callbackControls) => {
          const rawValue = result?.getText?.()?.trim();
          if (rawValue) {
            try {
              callbackControls?.stop?.();
            } catch {
              // Abaikan jika kontrol scanner sudah berhenti.
            }
            handleDetected(rawValue);
          }
        }
      );

      if (cancelled || detectedRef.current) {
        controls?.stop?.();
        return;
      }

      scannerControlsRef.current = controls;
      setStarting(false);
      setReady(true);
    }

    async function startScanner() {
      if (cancelled) return;
      setStarting(true);
      setReady(false);
      setCameraError("");

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (!cancelled) {
          setStarting(false);
          setCameraError(
            "Kamera tidak tersedia di browser ini. Silakan isi SN Modem secara manual."
          );
        }
        return;
      }

      try {
        const Detector = getBarcodeDetectorConstructor();
        if (Detector) {
          await startNativeScanner(Detector);
        } else {
          await startFallbackScanner();
        }
      } catch {
        if (!cancelled) {
          setStarting(false);
          setCameraError(
            "Izin kamera ditolak atau kamera tidak tersedia. Izinkan akses kamera lalu coba lagi, atau isi SN Modem secara manual."
          );
        }
      }
    }

    const startTimer = setTimeout(() => {
      void startScanner();
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      stopCamera();
    };
  }, [open, stopCamera]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-xl border border-border bg-black">
          {!cameraError ? (
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
          ) : null}

          {!cameraError && ready ? (
            <>
              <span className="pointer-events-none absolute left-3 top-3 h-7 w-7 border-l-2 border-t-2 border-white/90" />
              <span className="pointer-events-none absolute right-3 top-3 h-7 w-7 border-r-2 border-t-2 border-white/90" />
              <span className="pointer-events-none absolute bottom-3 left-3 h-7 w-7 border-b-2 border-l-2 border-white/90" />
              <span className="pointer-events-none absolute bottom-3 right-3 h-7 w-7 border-b-2 border-r-2 border-white/90" />
              <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-center text-[11px] font-medium text-white">
                Posisikan barcode di dalam kotak hingga terdeteksi
              </span>
            </>
          ) : null}

          {!cameraError && (starting || !ready) ? (
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs font-medium text-white">
              <Loader2 className="size-4 animate-spin" />
              Menyalakan kamera...
            </div>
          ) : null}

          {cameraError ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-6 text-center">
              <ScanBarcode className="size-8 text-white/80" />
              <p className="text-xs leading-relaxed text-white">
                {cameraError}
              </p>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="flex-1 justify-center sm:flex-none"
            onClick={() => onOpenChange?.(false)}
          >
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
