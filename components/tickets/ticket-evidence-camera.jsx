"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  Clock,
  FolderOpen,
  Images,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  SwitchCamera,
  Trash2,
  Upload,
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
  IMAGE_ACCEPT_ATTR,
  MAX_IMAGE_UPLOAD_SIZE,
  formatFileSize,
  normalizeImageMimeType,
  validateImageUploadFile,
} from "@/lib/image-upload";
import {
  MAX_TICKET_EVIDENCE_COUNT,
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

const MAX_OPTIMIZED_DIMENSION = 2560;
const OPTIMIZE_SIZE_THRESHOLD = 1.5 * 1024 * 1024;
const PNG_TO_JPEG_THRESHOLD = 8 * 1024 * 1024;

const SOURCE_LABELS = {
  camera: "Kamera",
  gallery: "Galeri",
  file: "File",
};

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
  ctx.fillText(
    coords ? `Koordinat: ${coords}` : "Koordinat: tidak tersedia",
    padding,
    y
  );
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

function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal membaca gambar."));
    img.src = url;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== "function") {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

/**
 * Kompresi dan resize gambar di browser sebelum upload. Bila hasil optimasi
 * tidak lebih kecil atau gagal, file asli tetap dipakai.
 */
async function optimizeImageFile(file) {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return { blob: file, name: file.name };
  }

  const sourceType = normalizeImageMimeType(file.type);
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) return { blob: file, name: file.name };

    const scale = Math.min(
      1,
      MAX_OPTIMIZED_DIMENSION / Math.max(width, height)
    );
    const needsResize = scale < 1;
    const needsCompress = needsResize || file.size > OPTIMIZE_SIZE_THRESHOLD;
    if (!needsCompress) return { blob: file, name: file.name };

    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    let outputType = sourceType;
    let outputExtension = null;
    if (
      sourceType === "image/png" &&
      file.size > PNG_TO_JPEG_THRESHOLD
    ) {
      outputType = "image/jpeg";
      outputExtension = "jpg";
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { blob: file, name: file.name };
    if (outputType === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const quality = outputType === "image/png" ? undefined : 0.85;
    const optimizedBlob = await canvasToBlob(canvas, outputType, quality);
    if (!optimizedBlob || optimizedBlob.size >= file.size) {
      return { blob: file, name: file.name };
    }

    const fileName =
      outputExtension === null
        ? file.name
        : `${file.name.replace(/\.[^.]+$/, "")}.${outputExtension}`;
    return { blob: optimizedBlob, name: fileName };
  } catch {
    return { blob: file, name: file.name };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
  remainingSlots,
  onCapture,
  onSaved,
}) {
  const toast = useToast();
  const isCallbackMode = typeof onCapture === "function";
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const galleryInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const nativeCameraInputRef = useRef(null);
  const uploadingRef = useRef(false);
  const pendingRef = useRef([]);
  const capturedUrlRef = useRef("");
  const cameraActiveRef = useRef(false);

  const [cameraActive, setCameraActive] = useState(false);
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
  const [pending, setPending] = useState([]);
  const [formErrors, setFormErrors] = useState([]);
  const [optimizing, setOptimizing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({
    current: 0,
    total: 0,
  });

  const maxSlots = Math.max(
    0,
    Number.isFinite(remainingSlots)
      ? Math.floor(remainingSlots)
      : MAX_TICKET_EVIDENCE_COUNT
  );



  function commitPending(next) {
    pendingRef.current = next;
    setPending(next);
  }

  function clearPending() {
    for (const item of pendingRef.current) {
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    commitPending([]);
  }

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
    if (capturedUrlRef.current) {
      URL.revokeObjectURL(capturedUrlRef.current);
    }
    capturedUrlRef.current = "";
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
          "Browser tidak mendukung akses kamera langsung. Gunakan tombol Buka Kamera Perangkat atau pilih dari Galeri/File."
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
          "Izin kamera ditolak atau kamera tidak tersedia. Izinkan akses kamera di pengaturan browser lalu coba lagi, atau gunakan tombol Buka Kamera Perangkat."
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

    return () => {
      clearTimeout(tickTimer);
      clearInterval(clockTimer);
    };
  }, [open]);

  // Reset pilihan setiap dialog dibuka dari tombol kategori. Ini penting
  // karena parent mengubah prop `open` secara langsung (controlled dialog).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!open) return;
    setNow(new Date());
    setPhotoCoords(initialCoords);
    setPreviewRatio(4 / 3);
    setCameraError("");
    setStarting(false);
    setStreamReady(false);
    setFormErrors([]);
    setUploadProgress({ current: 0, total: 0 });
    facingModeRef.current = "environment";
    setFacingMode("environment");
    clearCapture();
    clearPending();
    const shouldOpenCamera = typeof onCapture === "function";
    setCameraActive(shouldOpenCamera);
    cameraActiveRef.current = shouldOpenCamera;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    cameraActiveRef.current = cameraActive;
    if (!open || !cameraActive) return undefined;

    const startTimer = setTimeout(() => {
      void startCamera();
    }, 0);

    return () => {
      clearTimeout(startTimer);
      stopCamera();
    };
  }, [open, cameraActive, startCamera, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      if (capturedUrlRef.current) URL.revokeObjectURL(capturedUrlRef.current);
      for (const item of pendingRef.current) {
        if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [stopCamera]);

  function handleOpenChange(nextOpen) {
    if (!nextOpen) {
      if (uploadingRef.current || optimizing) return;
      setStarting(false);
      stopCamera();
      clearCapture();
      clearPending();
      setFormErrors([]);
      setUploadProgress({ current: 0, total: 0 });
      setCameraActive(false);
      cameraActiveRef.current = false;
      onOpenChange(false);
      return;
    }

    setNow(new Date());
    setPhotoCoords(initialCoords);
    setPreviewRatio(4 / 3);
    setCameraError("");
    setStarting(false);
    setStreamReady(false);
    setFormErrors([]);
    setUploadProgress({ current: 0, total: 0 });
    facingModeRef.current = "environment";
    setFacingMode("environment");
    clearCapture();
    clearPending();
    // Mode foto aktivitas (onCapture) tetap langsung membuka kamera.
    const shouldOpenCamera = isCallbackMode;
    setCameraActive(shouldOpenCamera);
    cameraActiveRef.current = shouldOpenCamera;
    onOpenChange(true);
  }

  const effectiveCoords = photoCoords ?? initialCoords;
  const coordsLabel = formatCoords(effectiveCoords);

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
    if (!ctx) {
      toast.error("Gagal mengambil foto. Coba lagi.");
      return;
    }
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
        if (capturedUrlRef.current) {
          URL.revokeObjectURL(capturedUrlRef.current);
        }
        const nextUrl = URL.createObjectURL(blob);
        capturedUrlRef.current = nextUrl;
        setCapturedBlob(blob);
        setCapturedUrl(nextUrl);
      },
      "image/jpeg",
      0.88
    );
  }

  async function addFiles(fileList, source) {
    if (uploadingRef.current) return;
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const errors = [];
    const slotsLeft = Math.max(0, maxSlots - pendingRef.current.length);
    const candidates = [];

    for (const file of files) {
      const validation = validateImageUploadFile({
        name: file.name,
        type: file.type,
        size: file.size,
      });
      if (!validation.valid) {
        errors.push(`${file.name || "File"}: ${validation.message}`);
        continue;
      }
      if (candidates.length >= slotsLeft) {
        errors.push(
          `${file.name}: Batas maksimal ${maxSlots} foto pending. Hapus foto lain atau selesaikan upload terlebih dahulu.`
        );
        continue;
      }
      candidates.push(file);
    }

    if (errors.length > 0) {
      setFormErrors(errors);
      for (const message of errors) toast.error(message);
    } else {
      setFormErrors([]);
    }

    if (candidates.length === 0) return;

    setOptimizing(true);
    try {
      const items = [];
      for (const file of candidates) {
        const optimized = await optimizeImageFile(file);
        const blob = optimized?.blob || file;
        const uploadName = optimized?.name || file.name;
        const finalValidation = validateImageUploadFile(
          {
            name: uploadName,
            type: blob.type || file.type,
            size: blob.size,
          },
          { maxSize: MAX_IMAGE_UPLOAD_SIZE }
        );
        if (!finalValidation.valid) {
          errors.push(`${file.name}: ${finalValidation.message}`);
          continue;
        }
        items.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          blob,
          previewUrl: URL.createObjectURL(blob),
          name: file.name,
          uploadName,
          size: blob.size,
          originalSize: file.size,
          mimeType: finalValidation.mimeType,
          source,
          status: "ready",
          error: "",
        });
      }

      const updatedErrors = [...new Set(errors)];
      if (updatedErrors.length > 0) {
        setFormErrors(updatedErrors);
        for (const message of updatedErrors) toast.error(message);
      }

      if (items.length > 0) {
        const nextPending = [...pendingRef.current, ...items].slice(
          0,
          maxSlots
        );
        commitPending(nextPending);
      }
    } finally {
      setOptimizing(false);
    }
  }

  function handleFileInputChange(event, source) {
    const input = event.target;
    const files = input.files;
    void addFiles(files, source).finally(() => {
      input.value = "";
    });
  }

  async function handleNativeCameraChange(event) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    if (!isCallbackMode) {
      await addFiles([file], "camera");
      return;
    }

    const validation = validateImageUploadFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!validation.valid) {
      toast.error(validation.message);
      return;
    }
    setOptimizing(true);
    try {
      const optimized = await optimizeImageFile(file);
      const blob = optimized?.blob || file;
      if (capturedUrlRef.current) {
        URL.revokeObjectURL(capturedUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(blob);
      capturedUrlRef.current = nextUrl;
      setCapturedBlob(blob);
      setCapturedUrl(nextUrl);
      setCameraError("");
    } finally {
      setOptimizing(false);
    }
  }

  function removePendingItem(id) {
    if (uploadingRef.current) return;
    const target = pendingRef.current.find((item) => item.id === id);
    if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
    commitPending(pendingRef.current.filter((item) => item.id !== id));
  }

  function handleUseCameraPhoto() {
    if (!capturedBlob) return;

    if (isCallbackMode) {
      onCapture(capturedBlob);
      clearCapture();
      stopCamera();
      setCameraActive(false);
      cameraActiveRef.current = false;
      onOpenChange(false);
      return;
    }

    if (pendingRef.current.length >= maxSlots) {
      toast.error(
        `Batas maksimal ${maxSlots} foto. Hapus foto pending atau selesaikan upload terlebih dahulu.`
      );
      return;
    }

    const fileName = `foto-kamera-${Date.now()}.jpg`;
    const previewUrl = URL.createObjectURL(capturedBlob);
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      file: capturedBlob,
      blob: capturedBlob,
      previewUrl,
      name: fileName,
      uploadName: fileName,
      size: capturedBlob.size,
      originalSize: capturedBlob.size,
      mimeType: "image/jpeg",
      source: "camera",
      status: "ready",
      error: "",
    };
    clearCapture();
    commitPending([...pendingRef.current, item]);
    stopCamera();
    setCameraActive(false);
    cameraActiveRef.current = false;
  }

  async function handleUpload() {
    if (uploadingRef.current) return;
    if (pendingRef.current.length === 0) return;

    const snapshot = [...pendingRef.current];
    uploadingRef.current = true;
    setUploading(true);
    setFormErrors([]);
    setUploadProgress({ current: 0, total: snapshot.length });

    const uploadCoords = effectiveCoords;
    const failedMessages = [];
    let successCount = 0;

    try {
      for (let index = 0; index < snapshot.length; index += 1) {
        const item = snapshot[index];
        setUploadProgress({ current: index + 1, total: snapshot.length });

        commitPending(
          pendingRef.current.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: "uploading", error: "" }
              : entry
          )
        );

        try {
          const formData = new FormData();
          formData.append("file", item.blob || item.file, item.uploadName);
          formData.append("category", category);
          const latValue = Number(uploadCoords?.lat);
          const lngValue = Number(uploadCoords?.lng);
          if (
            uploadCoords?.lat &&
            uploadCoords?.lng &&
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
          const payload = await response.json().catch(() => ({}));

          if (!response.ok || !payload.success) {
            throw new Error(
              payload.message || "Gagal menyimpan foto tiket."
            );
          }

          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
          commitPending(
            pendingRef.current.filter((entry) => entry.id !== item.id)
          );
          successCount += 1;
        } catch (error) {
          const message =
            error instanceof Error && error.message
              ? error.message
              : "Gagal menyimpan foto tiket.";
          failedMessages.push(`${item.name}: ${message}`);
          commitPending(
            pendingRef.current.map((entry) =>
              entry.id === item.id
                ? { ...entry, status: "error", error: message }
                : entry
            )
          );
        }
      }

      if (successCount > 0) {
        toast.success(
          `${successCount} ${categoryLabel} berhasil disimpan.`
        );
        onSaved?.();
      }
      if (failedMessages.length > 0) {
        setFormErrors(failedMessages);
        toast.error(
          failedMessages.length === 1
            ? failedMessages[0]
            : `${failedMessages.length} foto gagal diunggah. Periksa pesan kesalahan.`
        );
      }
    } finally {
      uploadingRef.current = false;
      setUploading(false);
      setUploadProgress({ current: 0, total: 0 });
      if (failedMessages.length === 0 && successCount > 0) {
        // Semua foto berhasil: tutup dialog tanpa menghapus data yang sudah
        // tersimpan di server.
        setStarting(false);
        stopCamera();
        clearCapture();
        clearPending();
        setFormErrors([]);
        setCameraActive(false);
        cameraActiveRef.current = false;
        onOpenChange(false);
      }
    }
  }

  const categoryLabel =
    TICKET_EVIDENCE_CATEGORY_LABELS[category] ||
    TICKET_EVIDENCE_CATEGORY_LABELS[TICKET_EVIDENCE_CATEGORIES.BUKTI];
  const isHousePhoto =
    category === TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER;

  const defaultDescription = isCallbackMode ? (
    <>
      Foto harus diambil langsung dari kamera dan akan diberi frame, logo
      Permata, jam, dan koordinat lokasi. Foto aktivitas bersifat opsional dan
      terpisah dari kuota Foto Tiket.
    </>
  ) : (
    <>
      Pilih sumber foto: ambil langsung dari kamera HP, pilih dari galeri, atau
      pilih file gambar. Format JPG, JPEG, PNG, atau WEBP maksimal 10 MB per
      foto. Foto dari kamera akan diberi frame, logo Permata, jam, dan koordinat
      lokasi. Maksimal {MAX_TICKET_EVIDENCE_COUNT} foto per tiket.
      {isHousePhoto
        ? " Koordinat foto (long/lat/maps) ikut tersimpan ke data pelanggan."
        : ""}
    </>
  );

  const sourceDisabled =
    uploading || optimizing || pending.length >= maxSlots;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent maxWidth="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {title ||
              `${isCallbackMode ? "Ambil" : "Tambah"} ${categoryLabel}`}
          </DialogTitle>
          <DialogDescription>
            {description || defaultDescription}
          </DialogDescription>
        </DialogHeader>

        <input
          ref={galleryInputRef}
          type="file"
          accept={IMAGE_ACCEPT_ATTR}
          multiple
          className="hidden"
          onChange={(event) => handleFileInputChange(event, "gallery")}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept={IMAGE_ACCEPT_ATTR}
          multiple
          className="hidden"
          onChange={(event) => handleFileInputChange(event, "file")}
        />
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(event) => void handleNativeCameraChange(event)}
        />

        {cameraActive ? (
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
                        {facingMode === "environment"
                          ? "Kamera Depan"
                          : "Kamera Belakang"}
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
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void startCamera()}
                    >
                      Coba Lagi
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => nativeCameraInputRef.current?.click()}
                    >
                      <Camera className="size-4" />
                      Buka Kamera Perangkat
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            {capturedUrl ? (
              <p className="text-center text-[11px] text-muted-foreground">
                foto-kamera.jpg · {formatFileSize(capturedBlob?.size || 0)}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <div
              className={`grid grid-cols-1 gap-2 sm:grid-cols-3 ${
                pending.length === 0 ? "sm:gap-3" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setFormErrors([]);
                  setCameraActive(true);
                  cameraActiveRef.current = true;
                }}
                disabled={sourceDisabled || maxSlots === 0}
                className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition hover:border-primary/50 hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-col sm:items-center sm:justify-center sm:gap-2 sm:py-3 sm:text-center"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Camera className="size-4.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-foreground">
                    Ambil Foto
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    Buka kamera HP
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFormErrors([]);
                  galleryInputRef.current?.click();
                }}
                disabled={sourceDisabled || maxSlots === 0}
                className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition hover:border-primary/50 hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-col sm:items-center sm:justify-center sm:gap-2 sm:py-3 sm:text-center"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Images className="size-4.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-foreground">
                    Pilih dari Galeri
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    Foto tersimpan di HP
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFormErrors([]);
                  fileInputRef.current?.click();
                }}
                disabled={sourceDisabled || maxSlots === 0}
                className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition hover:border-primary/50 hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-col sm:items-center sm:justify-center sm:gap-2 sm:py-3 sm:text-center"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <FolderOpen className="size-4.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-foreground">
                    Pilih File
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    Download / Documents
                  </span>
                </span>
              </button>
            </div>

            {maxSlots === 0 ? (
              <p className="rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] text-muted-foreground">
                Batas maksimal Foto Tiket tercapai. Hapus salah satu foto
                tersimpan bila ingin menambahkan foto lain.
              </p>
            ) : null}

            {pending.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground">
                    Foto dipilih ({pending.length}/{maxSlots})
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1.5 px-2 text-[11px]"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={sourceDisabled}
                  >
                    <Plus className="size-3.5" />
                    Tambah Foto
                  </Button>
                </div>
                <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {pending.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border border-border bg-muted/15 p-2"
                    >
                      <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-black sm:size-20">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.previewUrl}
                          alt={`Pratinjau ${item.name}`}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatFileSize(item.size)}
                          {item.originalSize > item.size
                            ? ` (dioptimalkan dari ${formatFileSize(item.originalSize)})`
                            : ""}{" "}
                          · {SOURCE_LABELS[item.source] || "Foto"}
                        </p>
                        {item.status === "uploading" ? (
                          <p className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-primary">
                            <Loader2 className="size-3 animate-spin" />
                            Mengunggah...
                          </p>
                        ) : null}
                        {item.status === "error" && item.error ? (
                          <p className="mt-1 text-[11px] leading-snug text-danger">
                            {item.error}
                          </p>
                        ) : null}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Hapus ${item.name} dari daftar`}
                        title="Hapus foto dari daftar"
                        className="shrink-0 text-muted-foreground hover:text-danger"
                        onClick={() => removePendingItem(item.id)}
                        disabled={uploading}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-muted/20 px-3.5 py-3 text-center text-[11px] leading-relaxed text-muted-foreground">
                Belum ada foto dipilih. Ambil foto lewat kamera, pilih dari
                galeri, atau pilih file gambar. Anda dapat memilih beberapa foto
                sekaligus.
              </p>
            )}

            {optimizing ? (
              <p className="flex items-center gap-2 rounded-xl border border-border bg-muted/25 px-3.5 py-2.5 text-[11px] font-medium text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Memproses dan mengoptimalkan foto...
              </p>
            ) : null}

            {formErrors.length > 0 ? (
              <div
                role="alert"
                className="rounded-xl border border-danger/30 bg-danger-soft/30 px-3.5 py-2.5 text-[11px] text-danger"
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="size-3.5 shrink-0" />
                  Periksa file berikut:
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {formErrors.map((message, index) => (
                    <li key={`${message}-${index}`}>{message}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}

        <DialogFooter>
          {cameraActive ? (
            capturedUrl ? (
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
                  onClick={handleUseCameraPhoto}
                  disabled={uploading || optimizing || !capturedBlob}
                >
                  {isCallbackMode ? (
                    <Check className="size-4" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                  {isCallbackMode ? "Simpan Foto" : "Gunakan Foto"}
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 justify-center sm:flex-none"
                  onClick={() => {
                    clearCapture();
                    if (isCallbackMode) {
                      handleOpenChange(false);
                    } else {
                      stopCamera();
                      setCameraActive(false);
                      cameraActiveRef.current = false;
                    }
                  }}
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
            )
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                className="flex-1 justify-center sm:flex-none"
                onClick={() => handleOpenChange(false)}
                disabled={uploading || optimizing}
              >
                <X className="size-4" />
                Batal
              </Button>
              <Button
                type="button"
                className="flex-1 justify-center sm:flex-none"
                onClick={() => void handleUpload()}
                disabled={
                  pending.length === 0 || uploading || optimizing
                }
              >
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                {uploading
                  ? `Mengunggah ${uploadProgress.current}/${uploadProgress.total}...`
                  : pending.length > 1
                    ? `Unggah ${pending.length} Foto`
                    : "Unggah Foto"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
