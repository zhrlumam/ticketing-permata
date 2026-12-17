"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Crosshair,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Pencil,
  Route as RouteIcon,
  Search,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  buildDocumentKml,
  buildRouteKml,
  formatDistance,
  parseLatLngTexts,
  routeDistanceMeters,
} from "@/lib/network-map/geo";

function downloadFile(filename, content, type = "application/vnd.google-earth.kml+xml") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Area Lamongan — hanya sebagai tampilan awal peta sebelum ada file
// upload / jalur tersimpan (upload-only, tidak ada jalur bawaan).
const DEFAULT_MAP_BOUNDS = [
  [-7.136886057006386, 112.3703287402357],
  [-7.102869403872425, 112.4279292522667],
];

const POINT_TYPE_OPTIONS = [
  { value: "ODP", label: "ODP", color: "#2563eb" },
  { value: "ODC", label: "ODC", color: "#7c3aed" },
  { value: "FAT", label: "FAT", color: "#059669" },
  { value: "TITIK", label: "Titik umum", color: "#dc2626" },
];

export function NetworkMapClient({ initialRoutes, initialFiles = [], initialPoints = [], canManage = false, routesUnavailable }) {
  const toast = useToast();
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const mapWrapRef = useRef(null);
  const leafletRef = useRef(null);
  const layersRef = useRef({ saved: null, savedPoints: null, uploads: null, draft: null, pointDraft: null });

  const [mapReady, setMapReady] = useState(false);
  const [search, setSearch] = useState("");
  const [showSaved, setShowSaved] = useState(true);
  const [savedRoutes, setSavedRoutes] = useState(initialRoutes);
  const [activeId, setActiveId] = useState(null);

  const [uploadedFiles, setUploadedFiles] = useState(initialFiles);
  const [visibleFileIds, setVisibleFileIds] = useState(
    () => new Set(initialFiles.filter((f) => f.isActive !== false).map((f) => f.id))
  );
  const [showUploads, setShowUploads] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const [drawing, setDrawing] = useState(false);
  const [draftPoints, setDraftPoints] = useState([]);
  const [draftName, setDraftName] = useState("");
  const [draftColor, setDraftColor] = useState("#dc2626");
  const [draftDescription, setDraftDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [pendingDeleteRoute, setPendingDeleteRoute] = useState(null);
  const [pendingDeleteFile, setPendingDeleteFile] = useState(null);

  const [savedPoints, setSavedPoints] = useState(initialPoints);
  const [showSavedPoints, setShowSavedPoints] = useState(true);
  const [activePointId, setActivePointId] = useState(null);
  const [addingPoint, setAddingPoint] = useState(false);
  const [pointDraft, setPointDraft] = useState(null);
  const [pointName, setPointName] = useState("");
  const [pointType, setPointType] = useState("ODP");
  const [pointColor, setPointColor] = useState(POINT_TYPE_OPTIONS[0].color);
  const [pointDescription, setPointDescription] = useState("");
  const [pointLatText, setPointLatText] = useState("");
  const [pointLngText, setPointLngText] = useState("");
  const [savingPoint, setSavingPoint] = useState(false);
  const [deletingPointId, setDeletingPointId] = useState(null);
  const [pendingDeletePoint, setPendingDeletePoint] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const draftDistance = useMemo(
    () => routeDistanceMeters(draftPoints),
    [draftPoints]
  );

  // --- Mode fokus peta (fullscreen browser) ---
  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      window.setTimeout(() => mapRef.current?.invalidateSize(), 250);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const filteredSaved = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return savedRoutes;
    return savedRoutes.filter((r) => r.name.toLowerCase().includes(q));
  }, [savedRoutes, search]);

  const filteredSavedPoints = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return savedPoints;
    return savedPoints.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.type || "").toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
    );
  }, [savedPoints, search]);

  const visibleFiles = useMemo(
    () =>
      uploadedFiles.filter(
        (f) => showUploads && visibleFileIds.has(f.id) && f.isActive !== false
      ),
    [uploadedFiles, showUploads, visibleFileIds]
  );

  // Pencarian ikut menembus isi file upload (nama jalur/titik di dalamnya).
  const filteredUploadLines = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = [];
    for (const file of visibleFiles) {
      for (const line of file.lines || []) {
        if (
          !q ||
          line.name.toLowerCase().includes(q) ||
          file.label.toLowerCase().includes(q)
        ) {
          result.push({ ...line, fileId: file.id, fileLabel: file.label });
        }
      }
    }
    return result;
  }, [visibleFiles, search]);

  const filteredUploadPoints = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const result = [];
    for (const file of visibleFiles) {
      for (const pt of file.points || []) {
        if (pt.name.toLowerCase().includes(q)) {
          result.push({ ...pt, fileId: file.id, fileLabel: file.label });
        }
      }
    }
    return result;
  }, [visibleFiles, search]);

  const filteredFilesForList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return uploadedFiles;
    return uploadedFiles.filter(
      (f) =>
        f.label.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        (f.lines || []).some((l) => l.name.toLowerCase().includes(q)) ||
        (f.points || []).some((p) => p.name.toLowerCase().includes(q))
    );
  }, [uploadedFiles, search]);

  const uploadTotals = useMemo(
    () => ({
      lines: uploadedFiles.reduce((sum, f) => sum + (f.lines?.length || 0), 0),
      points: uploadedFiles.reduce((sum, f) => sum + (f.points?.length || 0), 0),
    }),
    [uploadedFiles]
  );

  // --- Inisialisasi peta (Leaflet hanya di browser) ---
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !mapEl.current || mapRef.current) return;
      leafletRef.current = L;

      const map = L.map(mapEl.current, { scrollWheelZoom: true });
      mapRef.current = map;

      const street = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }
      );
      const satellite = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, attribution: "Esri World Imagery" }
      );
      street.addTo(map);
      L.control
        .layers(
          { "Peta jalan": street, Satelit: satellite },
          {},
          { position: "topright" }
        )
        .addTo(map);
      L.control.scale({ imperial: false }).addTo(map);

      map.fitBounds(DEFAULT_MAP_BOUNDS, { padding: [24, 24] });
      setMapReady(true);
    })();
    return () => {
      cancelled = true;
    };
     
  }, []);

  // --- Klik peta saat mode gambar / mode tambah titik ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const onClick = (e) => {
      if (addingPoint) {
        setPointDraft([e.latlng.lat, e.latlng.lng]);
        setPointLatText(e.latlng.lat.toFixed(6));
        setPointLngText(e.latlng.lng.toFixed(6));
        return;
      }
      if (!drawing) return;
      setDraftPoints((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
    };
    map.on("click", onClick);
    return () => map.off("click", onClick);
  }, [mapReady, drawing, addingPoint]);

  // --- Render lapisan sesuai filter ---
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || !mapReady) return;
    const layers = layersRef.current;

    const rebuild = (key, build) => {
      if (layers[key]) {
        map.removeLayer(layers[key]);
        layers[key] = null;
      }
      const layer = build();
      if (layer) {
        layer.addTo(map);
        layers[key] = layer;
      }
    };

    rebuild("saved", () =>
      showSaved
        ? L.layerGroup(
            filteredSaved.map((route) =>
              L.polyline(route.points, {
                color: route.color,
                weight: 4,
                opacity: 0.95,
              }).bindPopup(
                mapPopupHtml({
                  title: route.name,
                  description: route.description,
                  meta: [
                    `${route.points.length} titik &middot; ${formatDistance(routeDistanceMeters(route.points))}`,
                    route.createdByName ? `Oleh: ${escapeHtml(route.createdByName)}` : "",
                  ],
                }),
                MAP_POPUP_OPTIONS
              )
            )
          )
        : null
    );

    rebuild("savedPoints", () =>
      showSavedPoints && filteredSavedPoints.length > 0
        ? L.layerGroup(
            filteredSavedPoints.map((point) =>
              L.circleMarker(point.coordinates, {
                radius: 7,
                color: "#1e3a5f",
                weight: 1.5,
                fillColor: point.color || "#2563eb",
                fillOpacity: 0.95,
              })
                .bindPopup(
                  mapPopupHtml({
                    title: point.name,
                    description: point.description,
                    meta: [
                      `Tipe: ${escapeHtml(point.type || "TITIK")}`,
                      `${point.coordinates[0].toFixed(6)}, ${point.coordinates[1].toFixed(6)}`,
                      point.createdByName ? `Oleh: ${escapeHtml(point.createdByName)}` : "",
                    ],
                  }),
                  MAP_POPUP_OPTIONS
                )
                .on("click", () => {
                  if (drawing) setDraftPoints((prev) => [...prev, point.coordinates]);
                })
            )
          )
        : null
    );

    rebuild("pointDraft", () => {
      if (!addingPoint || !pointDraft) return null;
      return L.layerGroup([
        L.circleMarker(pointDraft, {
          radius: 9,
          color: "#7f1d1d",
          weight: 2,
          dashArray: "4 3",
          fillColor: pointColor,
          fillOpacity: 0.9,
        }).bindPopup(
          mapPopupHtml({
            title: pointName.trim() || "Titik baru",
            meta: [
              `Tipe: ${escapeHtml(pointType)}`,
              `${pointDraft[0].toFixed(6)}, ${pointDraft[1].toFixed(6)}`,
            ],
          }),
          MAP_POPUP_OPTIONS
        ),
      ]);
    });

    rebuild("uploads", () => {
      if (visibleFiles.length === 0) return null;
      const group = L.layerGroup();
      const linesToRender = search.trim()
        ? filteredUploadLines
        : visibleFiles.flatMap((f) =>
            (f.lines || []).map((line) => ({ ...line, fileId: f.id, fileLabel: f.label }))
          );
      const pointsToRender = search.trim()
        ? filteredUploadPoints
        : visibleFiles.flatMap((f) =>
            (f.points || []).map((pt) => ({ ...pt, fileId: f.id, fileLabel: f.label }))
          );

      linesToRender.forEach((line, idx) => {
        L.polyline(line.coordinates, {
          color: line.color || "#db2777",
          weight: 3,
          opacity: 0.95,
        })
          .bindPopup(
            mapPopupHtml({
              title: line.name,
              meta: [
                `File: ${escapeHtml(line.fileLabel)}`,
                `${line.coordinates.length} titik &middot; ${formatDistance(routeDistanceMeters(line.coordinates))}`,
              ],
              actionLabel: drawing ? "+ Tambah ke jalur digambar" : "",
              actionAttr: `data-add-upload-line="${line.fileId}:${idx}"`,
            }),
            MAP_POPUP_OPTIONS
          )
          .addTo(group);
      });

      pointsToRender.forEach((pt) => {
        if (!pt.coordinates) return;
        L.circleMarker(pt.coordinates, {
          radius: 4,
          color: "#831843",
          weight: 1,
          fillColor: "#f472b6",
          fillOpacity: 0.95,
        })
          .bindPopup(
            mapPopupHtml({
              title: pt.name,
              meta: [
                `File: ${escapeHtml(pt.fileLabel)}`,
                `${pt.coordinates[0].toFixed(6)}, ${pt.coordinates[1].toFixed(6)}`,
              ],
            }),
            MAP_POPUP_OPTIONS
          )
          .on("click", () => {
            if (drawing) setDraftPoints((prev) => [...prev, pt.coordinates]);
          })
          .addTo(group);
      });

      return group;
    });

    rebuild("draft", () => {
      if (draftPoints.length === 0) return null;
      const group = L.layerGroup();
      L.polyline(draftPoints, { color: draftColor, weight: 4, dashArray: "6 4" }).addTo(group);
      draftPoints.forEach(([lat, lng], i) => {
        L.circleMarker([lat, lng], {
          radius: 6,
          color: "#7f1d1d",
          fillColor: draftColor,
          fillOpacity: 1,
        })
          .bindPopup(
            mapPopupHtml({
              title: `Titik ${i + 1}`,
              meta: [`${lat.toFixed(6)}, ${lng.toFixed(6)}`],
            }),
            MAP_POPUP_OPTIONS
          )
          .addTo(group);
      });
      return group;
    });

    // Klik tombol di popup: pakai seluruh jalur upload sebagai awal jalur baru.
    const container = mapEl.current;
    const onPopupButton = (event) => {
      const uploadLineBtn = event.target.closest?.("[data-add-upload-line]");
      if (uploadLineBtn) {
        const pool = search.trim()
          ? filteredUploadLines
          : visibleFiles.flatMap((f) =>
              (f.lines || []).map((line) => ({ ...line, fileId: f.id, fileLabel: f.label }))
            );
        const idx = Number(uploadLineBtn.dataset.addUploadLine.split(":")[1]);
        const line = pool[idx];
        if (line) setDraftPoints((prev) => [...prev, ...line.coordinates]);
      }
    };
    container?.addEventListener("click", onPopupButton);
    return () => container?.removeEventListener("click", onPopupButton);
     
  }, [mapReady, showSaved, filteredSaved, showSavedPoints, filteredSavedPoints, visibleFiles, filteredUploadLines, filteredUploadPoints, search, draftPoints, draftColor, drawing, addingPoint, pointDraft, pointName, pointType, pointColor]);

  function flyToBounds(coords) {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || !coords?.length) return;
    if (coords.length === 1) map.flyTo(coords[0], 16);
    else map.flyToBounds(L.latLngBounds(coords), { padding: [40, 40] });
  }

  function locateMe() {
    const map = mapRef.current;
    if (!map) return;
    map.locate({ setView: true, maxZoom: 16 });
  }

  async function toggleMapFocus() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await mapWrapRef.current?.requestFullscreen();
      }
    } catch {
      toast.error("Mode fokus peta tidak tersedia di browser ini.");
    }
  }

  function toggleAddingPoint() {
    setAddingPoint((v) => {
      if (!v) setDrawing(false);
      return !v;
    });
  }

  function applyManualPointCoords() {
    if (!pointLatText.trim() || !pointLngText.trim()) {
      toast.error("Latitude dan longitude wajib diisi dulu (atau klik langsung di peta).");
      return;
    }
    const coords = parseLatLngTexts(pointLatText, pointLngText);
    if (!coords) {
      toast.error("Koordinat tidak valid. Lat -90 s.d. 90, Lng -180 s.d. 180, dan bukan 0, 0.");
      return;
    }
    setPointDraft(coords);
    flyToBounds([coords]);
  }

  // Ketikan koordinat langsung menggerakkan marker draft bila sudah valid.
  function handlePointTextChange(kind, value) {
    if (kind === "lat") setPointLatText(value);
    else setPointLngText(value);
    const coords = parseLatLngTexts(
      kind === "lat" ? value : pointLatText,
      kind === "lng" ? value : pointLngText
    );
    if (coords) setPointDraft(coords);
  }

  async function savePointDraft() {
    if (!canManage) return;
    if (!pointName.trim()) {
      toast.error("Nama titik wajib diisi dulu.");
      return;
    }
    if (!pointDraft || (pointDraft[0] === 0 && pointDraft[1] === 0)) {
      toast.error("Klik peta untuk menentukan posisi titik, atau isi koordinat manual yang valid.");
      return;
    }
    setSavingPoint(true);
    try {
      const res = await fetch("/api/network-points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: pointName.trim(),
          type: pointType,
          description: pointDescription.trim() || undefined,
          color: pointColor,
          coordinates: pointDraft,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) {
        toast.error(payload.message || "Gagal menyimpan titik.");
        return;
      }
      setSavedPoints((prev) =>
        [...prev, payload.data].sort((a, b) => a.name.localeCompare(b.name))
      );
      setPointName("");
      setPointDescription("");
      setPointDraft(null);
      setAddingPoint(false);
      toast.success("Titik berhasil disimpan.");
      flyToBounds([payload.data.coordinates]);
    } catch {
      toast.error("Gagal menyimpan titik. Periksa koneksi lalu coba lagi.");
    } finally {
      setSavingPoint(false);
    }
  }

  async function deletePoint(point) {
    if (!canManage) return;
    setDeletingPointId(point.id);
    try {
      const res = await fetch(`/api/network-points/${point.id}`, { method: "DELETE" });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus titik.");
        return;
      }
      setSavedPoints((prev) => prev.filter((p) => p.id !== point.id));
      setPendingDeletePoint(null);
      toast.success("Titik berhasil dihapus.");
    } catch {
      toast.error("Gagal menghapus titik.");
    } finally {
      setDeletingPointId(null);
    }
  }

  function downloadPointKml(point) {
    const fileName = `${point.name.replace(/[/\\?%*:|"<>]/g, "-")}.kml`;
    downloadFile(
      fileName,
      buildDocumentKml({
        name: point.name,
        lines: [],
        points: [
          {
            name: point.name,
            description: point.description || "",
            coordinates: point.coordinates,
          },
        ],
      })
    );
  }

  async function saveDraft() {
    if (!canManage) return;
    if (!draftName.trim()) {
      toast.error("Nama jalur wajib diisi dulu.");
      return;
    }
    if (draftPoints.length < 2) {
      toast.error("Klik minimal 2 titik di peta untuk membuat jalur.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/network-routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draftName.trim(),
          description: draftDescription.trim() || undefined,
          color: draftColor,
          points: draftPoints,
        }),
      });
      const payload = await res.json();
      if (!res.ok || !payload.success) {
        toast.error(payload.message || "Gagal menyimpan jalur.");
        return;
      }
      setSavedRoutes((prev) => [...prev, payload.data].sort((a, b) => a.name.localeCompare(b.name)));
      setDraftPoints([]);
      setDraftName("");
      setDraftDescription("");
      setDrawing(false);
      toast.success("Jalur baru berhasil disimpan.");
    } catch {
      toast.error("Gagal menyimpan jalur. Periksa koneksi lalu coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRoute(route) {
    if (!canManage) return;
    setDeletingId(route.id);
    try {
      const res = await fetch(`/api/network-routes/${route.id}`, { method: "DELETE" });
      const payload = await res.json();
      if (!res.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus jalur.");
        return;
      }
      setSavedRoutes((prev) => prev.filter((r) => r.id !== route.id));
      setPendingDeleteRoute(null);
      toast.success("Jalur berhasil dihapus.");
    } catch {
      toast.error("Gagal menghapus jalur.");
    } finally {
      setDeletingId(null);
    }
  }

  async function uploadFiles(fileList) {
    if (!canManage) return;
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append("files", f));
      const res = await fetch("/api/network-files", { method: "POST", body: formData });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) {
        toast.error(payload.message || "Gagal mengupload file jalur.");
        return;
      }
      const created = payload.data || [];
      setUploadedFiles((prev) => [...created, ...prev]);
      setVisibleFileIds((prev) => {
        const next = new Set(prev);
        created.forEach((f) => next.add(f.id));
        return next;
      });
      if (created[0]) flyToBounds(created[0].bounds || created[0].lines?.[0]?.coordinates);
      const failedCount = payload.errors?.length || 0;
      toast.success(
        failedCount > 0
          ? `${created.length} file berhasil diupload, ${failedCount} file gagal: ${payload.errors.map((e) => e.fileName).join(", ")}`
          : payload.message || "File jalur berhasil diupload."
      );
    } catch {
      toast.error("Gagal mengupload file. Periksa koneksi lalu coba lagi.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function deleteFile(file) {
    if (!canManage) return;
    setDeletingFileId(file.id);
    try {
      const res = await fetch(`/api/network-files/${file.id}`, { method: "DELETE" });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus file jalur.");
        return;
      }
      setPendingDeleteFile(null);
      setUploadedFiles((prev) => prev.filter((f) => f.id !== file.id));
      setVisibleFileIds((prev) => {
        const next = new Set(prev);
        next.delete(file.id);
        return next;
      });
      toast.success("File jalur berhasil dihapus dari peta.");
    } catch {
      toast.error("Gagal menghapus file jalur.");
    } finally {
      setDeletingFileId(null);
    }
  }

  function toggleFileVisible(fileId) {
    setVisibleFileIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Peta Jaringan Permata</h1>
          <p className="text-sm text-muted-foreground">
            Peta mulai kosong — upload file KML/KMZ jalur untuk menampilkannya, gambar jalur baru, atau tambah titik / ODP.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={locateMe}>
            <Crosshair className="size-4" /> Posisi saya
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={toggleMapFocus}>
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            {isFullscreen ? "Keluar fokus" : "Fokus peta"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-muted px-3 py-1 font-medium">{savedRoutes.length} jalur tersimpan</span>
        <span className="rounded-full bg-muted px-3 py-1 font-medium">{savedPoints.length} titik / ODP tersimpan</span>
        <span className="rounded-full bg-muted px-3 py-1 font-medium">
          {uploadedFiles.length} file upload &middot; {uploadTotals.lines} jalur &middot; {uploadTotals.points} titik
        </span>
      </div>

      {routesUnavailable ? (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Tabel jalur baru / file upload belum tersedia (migrasi database belum dijalankan).
          Jalankan migrasi terbaru lalu muat ulang halaman untuk menyimpan jalur baru
          dan mengupload file KML/KMZ.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* Panel kiri */}
        <div className="flex max-h-[78vh] flex-col gap-4 overflow-y-auto pr-1">
          <div className="rounded-xl border p-3">
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Cari jalur / titik
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="mis. LMG-AA1, LINE …"
                className="pl-9"
              />
            </div>
            <div className="mt-3 space-y-1.5 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={showSaved} onChange={(e) => setShowSaved(e.target.checked)} />
                Jalur tersimpan ({filteredSaved.length} tampil)
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={showSavedPoints} onChange={(e) => setShowSavedPoints(e.target.checked)} />
                Titik / ODP tersimpan ({filteredSavedPoints.length} tampil)
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={showUploads} onChange={(e) => setShowUploads(e.target.checked)} />
                File upload ({filteredUploadLines.length} jalur dari {visibleFiles.length} file tampil)
              </label>
            </div>
          </div>

          <div
            className={cn("rounded-xl border p-3 transition-colors", dragOver && "border-primary bg-brand-soft/40")}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!routesUnavailable && canManage) uploadFiles(e.dataTransfer.files);
            }}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                <Upload className="size-4" /> Upload file jalur
              </h2>
              <span className="text-xs text-muted-foreground">maks. 20 file &middot; 10 MB/file</span>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              Pilih banyak file <span className="font-medium text-foreground">.kml / .kmz</span> sekaligus
              (atau seret file ke kotak ini). Setiap file menjadi satu layer jalur di peta — periksa centang
              per file untuk menampilkan/menyembunyikan saat mengecek jalur instalasi baru.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz"
              multiple
              className="hidden"
              onChange={(e) => uploadFiles(e.target.files)}
            />
            <Button
              type="button"
              size="sm"
              className="w-full"
              disabled={uploading || routesUnavailable || !canManage}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              {uploading ? "Mengupload & membaca file…" : "Pilih file KML / KMZ"}
            </Button>

            <ul className="mt-3 space-y-1">
              {filteredFilesForList.map((file) => {
                const visible = visibleFileIds.has(file.id);
                return (
                  <li key={file.id} className="rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={() => toggleFileVisible(file.id)}
                        title={visible ? "Sembunyikan layer ini" : "Tampilkan layer ini"}
                      />
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => flyToBounds(file.bounds || file.lines?.flatMap((l) => l.coordinates))}
                      >
                        <span className="block truncate font-medium">{file.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {file.lineCount ?? file.lines?.length ?? 0} jalur &middot;{" "}
                          {file.pointCount ?? file.points?.length ?? 0} titik &middot;{" "}
                          {formatBytes(file.fileSize)}
                          {file.uploadedByName ? ` &middot; ${file.uploadedByName}` : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        title={visible ? "Sembunyikan" : "Tampilkan"}
                        className="rounded p-1.5 hover:bg-background"
                        onClick={() => toggleFileVisible(file.id)}
                      >
                        {visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                      </button>
                      <a
                        href={`/api/network-files/${file.id}`}
                        title="Unduh kembali sebagai KML"
                        className="rounded p-1.5 hover:bg-background"
                      >
                        <Download className="size-4" />
                      </a>
                      {canManage ? (
                        <button
                          type="button"
                          title="Hapus file dari peta"
                          disabled={deletingFileId === file.id}
                          className="rounded p-1.5 text-destructive hover:bg-background disabled:opacity-50"
                          onClick={() => setPendingDeleteFile(file)}
                        >
                          {deletingFileId === file.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Trash2 className="size-4" />
                          )}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
              {filteredFilesForList.length === 0 ? (
                <li className="px-2 py-1 text-sm text-muted-foreground">
                  {uploadedFiles.length === 0
                    ? "Belum ada file yang diupload."
                    : "Tidak ada file yang cocok dengan pencarian."}
                </li>
              ) : null}
            </ul>
          </div>

          {canManage ? (
            <>
          <div className="rounded-xl border p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                <Pencil className="size-4" /> Gambar jalur baru
              </h2>
              <Button
                type="button"
                size="sm"
                variant={drawing ? "default" : "outline"}
                onClick={() =>
                  setDrawing((v) => {
                    if (!v) setAddingPoint(false);
                    return !v;
                  })
                }
              >
                {drawing ? "Mode gambar: ON" : "Mulai menggambar"}
              </Button>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              {drawing
                ? "Klik di peta untuk menambah titik. Klik titik dari file upload / tombol pada popup jalur upload untuk memakai titik yang sudah ada."
                : "Aktifkan mode gambar, lalu klik titik-titik di peta sesuai jalur yang mau dibuat."}
            </p>
            <div className="space-y-2">
              <Input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Nama jalur, mis. LINE BARU KE DUSUN X"
              />
              <textarea
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                placeholder="Keterangan (opsional)"
                rows={2}
                className="w-full rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <div className="flex items-center gap-2">
                <label className="text-sm text-muted-foreground" htmlFor="draft-color">Warna</label>
                <input
                  id="draft-color"
                  type="color"
                  value={draftColor}
                  onChange={(e) => setDraftColor(e.target.value)}
                  className="h-8 w-14 cursor-pointer rounded border bg-transparent"
                />
                <span className="text-xs text-muted-foreground">
                  {draftPoints.length} titik &middot; {formatDistance(draftDistance)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={draftPoints.length === 0}
                  onClick={() => setDraftPoints((p) => p.slice(0, -1))}
                >
                  <Undo2 className="size-4" /> Urungkan titik
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={draftPoints.length === 0}
                  onClick={() => setDraftPoints([])}
                >
                  <Eraser className="size-4" /> Bersihkan
                </Button>
                <Button type="button" size="sm" disabled={saving || routesUnavailable} onClick={saveDraft}>
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <RouteIcon className="size-4" />}
                  Simpan jalur
                </Button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                <MapPin className="size-4" /> Tambah titik / ODP
              </h2>
              <Button
                type="button"
                size="sm"
                variant={addingPoint ? "default" : "outline"}
                onClick={toggleAddingPoint}
              >
                {addingPoint ? "Mode titik: ON" : "Mulai tambah titik"}
              </Button>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              {addingPoint
                ? "Klik di peta untuk menentukan posisi titik, lalu isi nama & simpan. Koordinat juga bisa diketik manual di bawah."
                : "Aktifkan mode ini, lalu klik lokasi di peta untuk menaruh titik / ODP baru."}
            </p>
            <div className="space-y-2">
              <Input
                value={pointName}
                onChange={(e) => setPointName(e.target.value)}
                placeholder="Nama titik, mis. LMG-AA12 / ODP BARU 1"
              />
              <div className="flex items-center gap-2">
                <select
                  value={pointType}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPointType(next);
                    const opt = POINT_TYPE_OPTIONS.find((o) => o.value === next);
                    if (opt) setPointColor(opt.color);
                  }}
                  className="w-full flex-1 rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Tipe titik"
                >
                  {POINT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <input
                  type="color"
                  value={pointColor}
                  onChange={(e) => setPointColor(e.target.value)}
                  className="h-9 w-14 shrink-0 cursor-pointer rounded border bg-transparent"
                  aria-label="Warna titik"
                  title="Warna titik"
                />
              </div>
              <textarea
                value={pointDescription}
                onChange={(e) => setPointDescription(e.target.value)}
                placeholder="Keterangan (opsional)"
                rows={2}
                className="w-full rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <div className="flex items-center gap-2">
                <Input
                  value={pointLatText}
                  onChange={(e) => handlePointTextChange("lat", e.target.value)}
                  placeholder="Latitude, mis. -7.120000"
                  inputMode="decimal"
                  aria-label="Latitude"
                />
                <Input
                  value={pointLngText}
                  onChange={(e) => handlePointTextChange("lng", e.target.value)}
                  placeholder="Longitude, mis. 112.400000"
                  inputMode="decimal"
                  aria-label="Longitude"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {pointDraft
                  ? `Posisi terpilih: ${pointDraft[0].toFixed(6)}, ${pointDraft[1].toFixed(6)}`
                  : "Belum ada posisi — klik peta atau ketik koordinat lalu terapkan."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={applyManualPointCoords}
                >
                  Terapkan koordinat
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!pointDraft}
                  onClick={() => {
                    setPointDraft(null);
                    setPointLatText("");
                    setPointLngText("");
                  }}
                >
                  <Eraser className="size-4" /> Bersihkan
                </Button>
                <Button type="button" size="sm" disabled={savingPoint || routesUnavailable} onClick={savePointDraft}>
                  {savingPoint ? <Loader2 className="size-4 animate-spin" /> : <MapPin className="size-4" />}
                  Simpan titik
                </Button>
              </div>
            </div>
          </div>
            </>
          ) : null}

          <div className="rounded-xl border p-3">
            <h2 className="mb-2 text-sm font-semibold">Titik / ODP tersimpan</h2>
            {filteredSavedPoints.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada titik tersimpan yang cocok.</p>
            ) : (
              <ul className="space-y-1">
                {filteredSavedPoints.map((point) => (
                  <li
                    key={point.id}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted",
                      activePointId === point.id && "bg-muted"
                    )}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: point.color }} />
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        setActivePointId(point.id);
                        flyToBounds([point.coordinates]);
                      }}
                    >
                      <span className="block truncate font-medium">{point.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {(point.type || "TITIK")} &middot; {point.coordinates[0].toFixed(6)},{" "}
                        {point.coordinates[1].toFixed(6)}
                      </span>
                    </button>
                    <button
                      type="button"
                      title="Unduh KML titik ini"
                      className="rounded p-1.5 hover:bg-background"
                      onClick={() => downloadPointKml(point)}
                    >
                      <Download className="size-4" />
                    </button>
                    {canManage ? (
                      <button
                        type="button"
                        title="Hapus titik"
                        disabled={deletingPointId === point.id}
                        className="rounded p-1.5 text-destructive hover:bg-background disabled:opacity-50"
                        onClick={() => setPendingDeletePoint(point)}
                      >
                        {deletingPointId === point.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4" />
                        )}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border p-3">
            <h2 className="mb-2 text-sm font-semibold">Jalur tersimpan</h2>
            {filteredSaved.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada jalur tersimpan yang cocok.</p>
            ) : (
              <ul className="space-y-1">
                {filteredSaved.map((route) => (
                  <li
                    key={route.id}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted",
                      activeId === route.id && "bg-muted"
                    )}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: route.color }} />
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        setActiveId(route.id);
                        flyToBounds(route.points);
                      }}
                    >
                      <span className="block truncate font-medium">{route.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {route.points.length} titik &middot; {formatDistance(routeDistanceMeters(route.points))}
                      </span>
                    </button>
                    <button
                      type="button"
                      title="Unduh KML jalur ini"
                      className="rounded p-1.5 hover:bg-background"
                      onClick={() => downloadFile(`${route.name}.kml`, buildRouteKml(route))}
                    >
                      <Download className="size-4" />
                    </button>
                    {canManage ? (
                      <button
                        type="button"
                        title="Hapus jalur"
                        disabled={deletingId === route.id}
                        className="rounded p-1.5 text-destructive hover:bg-background disabled:opacity-50"
                        onClick={() => setPendingDeleteRoute(route)}
                      >
                        {deletingId === route.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {filteredUploadLines.length > 0 ? (
            <div className="rounded-xl border p-3">
              <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                <RouteIcon className="size-4" /> Jalur dari file upload
              </h2>
              <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
                {filteredUploadLines.map((line, i) => (
                  <li key={`${line.fileId}-${line.name}-${i}`}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
                      onClick={() => flyToBounds(line.coordinates)}
                    >
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ background: line.color || "#db2777" }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{line.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{line.fileLabel}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDistance(routeDistanceMeters(line.coordinates))}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {filteredUploadPoints.length > 0 ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="size-3.5" /> {filteredUploadPoints.length} titik dari file upload cocok
                  dengan pencarian — klik titik pink di peta untuk detailnya.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Peta */}
        <div
          ref={mapWrapRef}
          className="relative min-h-[55vh] overflow-hidden rounded-xl border bg-background lg:min-h-0 [&:fullscreen]:h-full [&:fullscreen]:min-h-full [&:fullscreen]:rounded-none [&:fullscreen]:border-0"
        >
          {!mapReady ? (
            <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-muted/60 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" /> Memuat peta…
            </div>
          ) : null}
          <div ref={mapEl} className="absolute inset-0 z-0" />
          <button
            type="button"
            onClick={toggleMapFocus}
            title={isFullscreen ? "Keluar dari fokus peta (Esc)" : "Fokus ke peta (layar penuh)"}
            className="absolute right-3 top-16 z-[1000] inline-flex size-9 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-sm transition hover:bg-muted"
          >
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
          {drawing ? (
            <div className="pointer-events-none absolute left-3 top-3 z-[1000] rounded-lg bg-background/90 px-3 py-1.5 text-xs font-medium shadow">
              Mode gambar aktif — klik peta untuk menambah titik ({draftPoints.length} titik)
            </div>
          ) : null}
          {addingPoint ? (
            <div className="pointer-events-none absolute left-3 top-3 z-[1000] rounded-lg bg-background/90 px-3 py-1.5 text-xs font-medium shadow">
              Mode tambah titik aktif — klik peta untuk menaruh titik
              {pointDraft ? ` (${pointDraft[0].toFixed(6)}, ${pointDraft[1].toFixed(6)})` : ""}
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteRoute)}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteRoute(null);
        }}
        title="Hapus Jalur?"
        description={
          pendingDeleteRoute
            ? `Jalur "${pendingDeleteRoute.name}" akan dihapus permanen dari peta.`
            : ""
        }
        confirmLabel="Hapus"
        variant="destructive"
        loading={deletingId !== null}
        onConfirm={() => pendingDeleteRoute && deleteRoute(pendingDeleteRoute)}
      />
      <ConfirmDialog
        open={Boolean(pendingDeleteFile)}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteFile(null);
        }}
        title="Hapus File Upload?"
        description={
          pendingDeleteFile
            ? `File "${pendingDeleteFile.label}" akan dihapus dari peta. Jalur di dalamnya ikut hilang dari halaman ini.`
            : ""
        }
        confirmLabel="Hapus"
        variant="destructive"
        loading={deletingFileId !== null}
        onConfirm={() => pendingDeleteFile && deleteFile(pendingDeleteFile)}
      />
      <ConfirmDialog
        open={Boolean(pendingDeletePoint)}
        onOpenChange={(open) => {
          if (!open) setPendingDeletePoint(null);
        }}
        title="Hapus Titik?"
        description={
          pendingDeletePoint
            ? `Titik "${pendingDeletePoint.name}" (${pendingDeletePoint.type || "TITIK"}) akan dihapus permanen dari peta.`
            : ""
        }
        confirmLabel="Hapus"
        variant="destructive"
        loading={deletingPointId !== null}
        onConfirm={() => pendingDeletePoint && deletePoint(pendingDeletePoint)}
      />
    </div>
  );
}

function formatBytes(bytes = 0) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace(".", ",")} MB`;
}

// Popup Leaflet distyling mengikuti Dialog standar aplikasi
// (judul font-heading, deskripsi text-xs muted, tombol outline sm).
const MAP_POPUP_OPTIONS = { className: "network-map-popup", maxWidth: 300 };

function mapPopupHtml({ title, description, meta = [], actionLabel, actionAttr }) {
  const metaHtml = meta
    .filter(Boolean)
    .map(
      (line) =>
        `<div class="mt-1 text-xs leading-relaxed text-muted-foreground">${line}</div>`
    )
    .join("");
  const actionHtml = actionLabel
    ? `<button type="button" ${actionAttr || ""} class="${buttonVariants({ variant: "outline", size: "sm" })} mt-3 w-full">${actionLabel}</button>`
    : "";
  return (
    `<div class="min-w-[180px]">` +
    `<div class="pr-6 font-heading text-base font-semibold text-foreground">${escapeHtml(title)}</div>` +
    (description
      ? `<div class="mt-1 text-xs leading-relaxed text-muted-foreground">${escapeHtml(description)}</div>`
      : "") +
    metaHtml +
    actionHtml +
    `</div>`
  );
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
