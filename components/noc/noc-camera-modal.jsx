"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Loader2, MapPin, RotateCcw, SwitchCamera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getCurrentCoordinates,
  watermarkPhotoFile,
} from "@/lib/photo-watermark";

export function NocCameraModal({ open, onOpenChange, label = "NOC", onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [facingMode, setFacingMode] = useState("environment");
  const [starting, setStarting] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");
  const [coords, setCoords] = useState(null);
  const [locating, setLocating] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode) => {
      stopStream();
      setError("");
      setStarting(true);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setError(
          "Browser tidak mendukung akses kamera langsung. Gunakan tombol Galeri untuk memilih foto."
        );
        setStarting(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setError(
          "Gagal mengakses kamera. Pastikan izin kamera diizinkan di browser."
        );
      } finally {
        setStarting(false);
      }
    },
    [stopStream]
  );

  const locate = useCallback(async () => {
    setLocating(true);
    const result = await getCurrentCoordinates();
    setCoords(result);
    setLocating(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    const timer = setTimeout(() => {
      startCamera(facingMode);
      locate();
    }, 0);

    return () => {
      clearTimeout(timer);
      stopStream();
    };
  }, [open, facingMode, startCamera, stopStream, locate]);

  async function handleCapture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    setCapturing(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const rawBlob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.92)
      );
      if (!rawBlob) return;

      const rawFile = new File([rawBlob], `noc-foto-${Date.now()}.jpg`, {
        type: "image/jpeg",
        lastModified: Date.now(),
      });

      const stampedFile = await watermarkPhotoFile(rawFile, { coords, label });
      onCapture?.(stampedFile);
      onOpenChange(false);
    } catch {
      setError("Gagal mengambil foto. Silakan coba lagi.");
    } finally {
      setCapturing(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-4 sm:p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Camera className="size-4 text-primary" />
            Ambil Foto Dokumentasi
          </DialogTitle>
          <DialogDescription className="text-xs">
            Foto otomatis diberi watermark logo Permata, waktu WIB, dan
            koordinat GPS.
          </DialogDescription>
        </DialogHeader>

        <div className="relative overflow-hidden rounded-xl border border-border bg-black aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />

          {starting ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white text-xs">
              <Loader2 className="size-6 animate-spin" />
              Menyalakan kamera...
            </div>
          ) : null}

          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 text-center text-white text-xs">
              <p>{error}</p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => startCamera(facingMode)}
              >
                <RotateCcw className="size-3.5" />
                Coba Lagi
              </Button>
            </div>
          ) : null}

          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              <MapPin className="size-3 text-emerald-400" />
              {locating
                ? "Mencari GPS..."
                : coords
                  ? `${coords.lat}, ${coords.lng}`
                  : "GPS tidak tersedia"}
            </span>
            <span className="inline-flex items-center justify-center rounded-lg bg-white/95 p-1 shadow-md">
              <img
                src="/permatadata.png"
                alt="Permata Logo"
                className="h-6 w-auto object-contain"
              />
            </span>
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setFacingMode((prev) =>
                prev === "environment" ? "user" : "environment"
              )
            }
            disabled={starting || capturing}
          >
            <SwitchCamera className="size-3.5" />
            Ganti Kamera
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={capturing}
            >
              <X className="size-3.5" />
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleCapture}
              disabled={starting || capturing || Boolean(error)}
            >
              {capturing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Camera className="size-3.5" />
              )}
              Ambil Foto
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
