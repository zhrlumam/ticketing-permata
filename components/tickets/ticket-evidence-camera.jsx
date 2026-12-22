"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Clock,
  Loader2,
  MapPin,
  RotateCcw,
  SwitchCamera,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  TICKET_EVIDENCE_CATEGORIES,
  TICKET_EVIDENCE_CATEGORY_LABELS,
} from "@/lib/ticket-constants";

const STAMP_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function formatStampDate(date) {
  return `${STAMP_DATE_FORMATTER.format(date)} WIB`;
}

function formatCoords(coords) {
  if (!coords?.lat || !coords?.lng) return null;
  return `${coords.lat}, ${coords.lng}`;
}

let permataLogoPromise = null;

function loadPermataLogo() {
  if (!permataLogoPromise) {
    permataLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "/permatadata.png";
    });
  }
  return permataLogoPromise;
}

function applyStamp(ctx, width, height, { date, coords, ticketNumber, logo }) {
  const padding = Math.min(Math.max(width * 0.025, 16), 44);
  const titleSize = Math.min(Math.max(Math.round(width * 0.034), 22), 64);
  const lineSize = Math.min(Math.max(Math.round(width * 0.027), 18), 48);
  const ticketSize = ticketNumber
    ? Math.min(Math.max(Math.round(lineSize * 0.85), 16), 40)
    : 0;
  const gap = padding * 0.45;

  // Tinggi bar dihitung dari kebutuhan nyata tiap baris teks supaya
  // tidak ada baris yang terpotong di bagian bawah foto.
  const titleBox = Math.ceil(titleSize * 1.3);
  const lineBox = Math.ceil(lineSize * 1.35);
  const ticketBox = ticketNumber ? Math.ceil(ticketSize * 1.35) : 0;
  const contentHeight =
    titleBox + gap + lineBox + (ticketNumber ? gap + ticketBox : 0);
  const barHeight = Math.min(
    Math.max(Math.ceil(contentHeight + padding * 1.1), height * 0.12),
    height * 0.45
  );

  ctx.save();

  // Frame tipis di sekeliling foto
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = Math.max(4, Math.round(width * 0.006));
  const inset = Math.max(10, width * 0.012);
  ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);

  // Bar stempel bawah: jam + koordinat + nomor tiket + logo Permata
  ctx.fillStyle = "rgba(0,0,0,0.62)";
  ctx.fillRect(0, height - barHeight, width, barHeight);

  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "top";

  let y = height - barHeight + padding * 0.55;

  ctx.font = `700 ${titleSize}px system-ui, sans-serif`;
  ctx.fillText(formatStampDate(date), padding, y);
  y += titleBox + gap;

  ctx.font = `500 ${lineSize}px system-ui, sans-serif`;
  ctx.fillText(coords ? `Koordinat: ${coords}` : "Koordinat: tidak tersedia", padding, y);
  y += lineBox;

  if (ticketNumber) {
    ctx.font = `500 ${ticketSize}px system-ui, sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillText(`Tiket ${ticketNumber}`, padding, y + gap);
  }

  if (logo && logo.width && logo.height) {
    let logoHeight = barHeight * 0.62;
    let logoWidth = logoHeight * (logo.width / logo.height);
    const maxLogoWidth = width * 0.3;
    if (logoWidth > maxLogoWidth) {
      logoWidth = maxLogoWidth;
      logoHeight = logoWidth * (logo.height / logo.width);
    }
    ctx.drawImage(
      logo,
      width - padding - logoWidth,
      height - barHeight + (barHeight - logoHeight) / 2,
      logoWidth,
      logoHeight
    );
  }

  ctx.restore();
}

export function TicketEvidenceCamera({
  open,
  onOpenChange,
  ticketId,
  ticketNumber,
  initialCoords = null,
  category = TICKET_EVIDENCE_CATEGORIES.BUKTI,
  title,
  description,
  onCapture,
  onSaved,
}) {
  const toast = useToast();
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [starting, setStarting] = useState(false);
  const [streamReady, setStreamReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [capturedUrl, setCapturedUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [photoCoords, setPhotoCoords] = useState(initialCoords);
  const [previewRatio, setPreviewRatio] = useState(4 / 3);
  const [facingMode, setFacingMode] = useState("environment");
  const facingModeRef = useRef("environment");

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamReady(false);
  }, []);

  function clearCapture() {
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
    }
    setCapturedBlob(null);
    setCapturedUrl("");
  }

  const startCamera = useCallback(
    async (mode) => {
      const targetMode = mode || facingModeRef.current;
      facingModeRef.current = targetMode;
      setFacingMode(targetMode);
      setCameraError("");
      setStarting(true);
      stopCamera();

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          "Browser tidak mendukung akses kamera langsung. Gunakan perangkat/browser dengan dukungan kamera."
        );
        setStarting(false);
        return;
      }

      let stream = null;
      try {
        // Bertahap: utamakan resolusi HD (minimal 1280x720), lalu ideal
        // 1920x1080, terakhir resolusi bawaan kamera perangkat.
        const constraintAttempts = [
          {
            video: {
              facingMode: { ideal: targetMode },
              width: { min: 1280, ideal: 1920 },
              height: { min: 720, ideal: 1080 },
            },
            audio: false,
          },
          {
            video: {
              facingMode: { ideal: targetMode },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          },
          {
            video: { facingMode: { ideal: targetMode } },
            audio: false,
          },
        ];

        let lastError = null;
        for (const constraints of constraintAttempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            if (stream) break;
          } catch (error) {
            lastError = error;
          }
        }
        if (!stream) throw lastError || new Error("Kamera tidak tersedia.");
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setStreamReady(true);
        }
      } catch {
        setCameraError(
          "Izin kamera ditolak atau kamera tidak tersedia. Izinkan akses kamera di pengaturan browser lalu coba lagi."
        );
      } finally {
        setStarting(false);
      }
    },
    [stopCamera]
  );

  function handleSwitchCamera() {
    if (starting || capturedUrl) return;
    const nextMode = facingMode === "environment" ? "user" : "environment";
    void startCamera(nextMode);
  }

  useEffect(() => {
    if (!open) return undefined;

    const tick = () => setNow(new Date());
    const tickTimer = setTimeout(tick, 0);
    const clockTimer = setInterval(tick, 1000);

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setPhotoCoords({
            lat: position.coords.latitude.toFixed(6),
            lng: position.coords.longitude.toFixed(6),
          });
        },
        () => {
          // Koordinat bersifat opsional: bila GPS gagal, capture tetap
          // berjalan memakai koordinat yang sudah ada bila tersedia.
        },
        { timeout: 8000, maximumAge: 30000 }
      );
    }

    const startTimer = setTimeout(() => {
      void startCamera();
    }, 0);

    return () => {
      clearTimeout(tickTimer);
      clearTimeout(startTimer);
      clearInterval(clockTimer);
      stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleOpenChange(nextOpen) {
    if (nextOpen) {
      setNow(new Date());
      setPhotoCoords(null);
      setPreviewRatio(4 / 3);
      setCameraError("");
      setStarting(true);
      setStreamReady(false);
      facingModeRef.current = "environment";
      setFacingMode("environment");
      clearCapture();
    } else {
      setStarting(false);
    }
    onOpenChange(nextOpen);
  }

  const effectiveCoords = photoCoords ?? initialCoords;

  async function captureFromVideo() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      toast.error("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const logo = await loadPermataLogo();
    applyStamp(ctx, canvas.width, canvas.height, {
      date: new Date(),
      coords: formatCoords(effectiveCoords),
      ticketNumber,
      logo,
    });

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          toast.error("Gagal mengambil foto. Coba lagi.");
          return;
        }
        setCapturedBlob(blob);
        setCapturedUrl(URL.createObjectURL(blob));
      },
      "image/jpeg",
      0.88
    );
  }

  const categoryLabel =
    TICKET_EVIDENCE_CATEGORY_LABELS[category] ||
    TICKET_EVIDENCE_CATEGORY_LABELS[TICKET_EVIDENCE_CATEGORIES.BUKTI];
  const isHousePhoto =
    category === TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER;

  async function handleSave() {
    if (!capturedBlob) return;

    if (typeof onCapture === "function") {
      onCapture(capturedBlob);
      clearCapture();
      onOpenChange(false);
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append(
        "file",
        capturedBlob,
        `foto-bukti-${Date.now()}.jpg`
      );
      formData.append("category", category);
      const latValue = Number(effectiveCoords?.lat);
      const lngValue = Number(effectiveCoords?.lng);
      if (
        effectiveCoords?.lat &&
        effectiveCoords?.lng &&
        Number.isFinite(latValue) &&
        Number.isFinite(lngValue)
      ) {
        formData.append("latitude", String(latValue));
        formData.append("longitude", String(lngValue));
        formData.append(
          "mapUrl",
          `https://www.google.com/maps?q=${latValue},${lngValue}`
        );
      }

      const response = await fetch(`/api/tickets/${ticketId}/evidence`, {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menyimpan foto tiket.");
        return;
      }

      toast.success(`${categoryLabel} berhasil disimpan.`);
      clearCapture();
      onSaved?.();
      onOpenChange(false);
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan foto tiket.");
    } finally {
      setUploading(false);
    }
  }

  const coordsLabel = formatCoords(effectiveCoords);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent maxWidth="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title || `Ambil ${categoryLabel}`}</DialogTitle>
          <DialogDescription>
            {description || (
              <>
                Foto harus diambil langsung dari kamera dan akan diberi frame,
                logo Permata, jam, dan koordinat lokasi. Maksimal 3 foto per
                tiket.
                {isHousePhoto
                  ? " Koordinat foto (long/lat/maps) ikut tersimpan ke data pelanggan."
                  : ""}
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div
            className="relative mx-auto overflow-hidden rounded-xl bg-black"
            style={{
              aspectRatio: `${previewRatio}`,
              width: `min(100%, calc((100dvh - 280px) * ${previewRatio}))`,
            }}
          >
            {capturedUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={capturedUrl}
                alt="Pratinjau foto bukti"
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  onLoadedMetadata={(event) => {
                    const { videoWidth, videoHeight } = event.currentTarget;
                    if (videoWidth && videoHeight) {
                      setPreviewRatio(videoWidth / videoHeight);
                    }
                  }}
                  className={`h-full w-full object-cover ${
                    facingMode === "user" ? "-scale-x-100" : ""
                  }`}
                />
                {/* Frame sudut */}
                <span className="pointer-events-none absolute left-3 top-3 h-8 w-8 border-l-4 border-t-4 border-white/90" />
                <span className="pointer-events-none absolute right-3 top-3 h-8 w-8 border-r-4 border-t-4 border-white/90" />
                <span className="pointer-events-none absolute bottom-3 left-3 h-8 w-8 border-b-4 border-l-4 border-white/90" />
                <span className="pointer-events-none absolute bottom-3 right-3 h-8 w-8 border-b-4 border-r-4 border-white/90" />

                <span className="pointer-events-none absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-semibold text-white">
                  <Clock className="size-3.5" />
                  {formatStampDate(now)}
                </span>

                {!cameraError && !starting ? (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    title={
                      facingMode === "environment"
                        ? "Ganti ke kamera depan"
                        : "Ganti ke kamera belakang"
                    }
                    aria-label={
                      facingMode === "environment"
                        ? "Ganti ke kamera depan"
                        : "Ganti ke kamera belakang"
                    }
                    className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition hover:bg-black/80"
                  >
                    <SwitchCamera className="size-4" />
                    <span className="hidden sm:inline">
                      {facingMode === "environment" ? "Kamera Depan" : "Kamera Belakang"}
                    </span>
                  </button>
                ) : null}

                <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-black/55 px-3.5 py-2 text-[11px] font-medium text-white">
                  <MapPin className="size-3.5 shrink-0" />
                  {coordsLabel
                    ? `Koordinat: ${coordsLabel}`
                    : "Koordinat tidak tersedia (GPS opsional)"}
                  <span className="ml-auto hidden shrink-0 text-white/75 sm:inline">
                    {ticketNumber || ""}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/permatadata.png"
                    alt="Permata"
                    className="ml-auto h-6 w-auto shrink-0 rounded-sm bg-white px-1 py-0.5 object-contain sm:ml-2"
                  />
                </span>
              </>
            )}

            {starting ? (
              <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs font-medium text-white">
                <Loader2 className="size-4 animate-spin" />
                Menyalakan kamera...
              </div>
            ) : null}

            {!capturedUrl && cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 px-6 text-center">
                <p className="text-xs leading-relaxed text-white">
                  {cameraError}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void startCamera()}
                >
                  Coba Lagi
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          {capturedUrl ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="flex-1 justify-center sm:flex-none"
                onClick={clearCapture}
                disabled={uploading}
              >
                <RotateCcw className="size-4" />
                Ambil Ulang
              </Button>
              <Button
                type="button"
                className="flex-1 justify-center sm:flex-none"
                onClick={handleSave}
                disabled={uploading || !capturedBlob}
              >
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check className="size-4" />
                )}
                {uploading ? "Menyimpan..." : "Simpan Foto"}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                className="flex-1 justify-center sm:flex-none"
                onClick={() => handleOpenChange(false)}
                disabled={starting}
              >
                <X className="size-4" />
                Batal
              </Button>
              <Button
                type="button"
                className="flex-1 justify-center sm:flex-none"
                onClick={captureFromVideo}
                disabled={!streamReady || starting}
              >
                <Camera className="size-4" />
                Ambil Foto
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
