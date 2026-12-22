"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  Upload,
} from "lucide-react";
import { FormField } from "@/components/shared/data-controls";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const STATUS_VARIANTS = {
  VALID: "success",
  SKIP: "warning",
  ERROR: "destructive",
};

function SummaryBox({ label, value, tone = "default" }) {
  return (
    <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "font-stat mt-0.5 text-lg font-semibold",
          tone === "success" && "text-success",
          tone === "warning" && "text-warning",
          tone === "danger" && "text-danger",
          tone === "default" && "text-foreground"
        )}
      >
        {value}
      </p>
    </div>
  );
}

function ImportPreviewTable({ rows }) {
  const visibleRows = rows.slice(0, 100);

  return (
    <div className="space-y-2">
      <div className="max-h-60 overflow-auto rounded-xl border border-border">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-muted/90 backdrop-blur">
            <tr className="border-b border-border">
              <th className="px-3 py-2 font-semibold text-foreground">Baris</th>
              <th className="px-3 py-2 font-semibold text-foreground">Kode Material</th>
              <th className="px-3 py-2 font-semibold text-foreground">Kategori</th>
              <th className="px-3 py-2 font-semibold text-foreground">Nama Material</th>
              <th className="px-3 py-2 font-semibold text-foreground">Satuan</th>
              <th className="px-3 py-2 font-semibold text-foreground">Saldo Awal</th>
              <th className="px-3 py-2 font-semibold text-foreground">Status</th>
              <th className="px-3 py-2 font-semibold text-foreground">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr
                key={row.rowNumber}
                className="border-b border-border/70 align-top last:border-0"
              >
                <td className="px-3 py-2 font-stat text-muted-foreground">
                  {row.rowNumber}
                </td>
                <td className="whitespace-nowrap px-3 py-2 font-stat text-foreground">
                  {row.code || "-"}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-foreground">
                  {row.categoryCode
                    ? `${row.categoryCode}${row.categoryName ? ` - ${row.categoryName}` : ""}`
                    : "-"}
                </td>
                <td className="max-w-[240px] px-3 py-2 font-medium text-foreground">
                  {row.name || "-"}
                </td>
                <td className="px-3 py-2 text-foreground">{row.unit || "-"}</td>
                <td className="px-3 py-2 font-stat text-foreground">
                  {row.openingStock ?? "-"}
                </td>
                <td className="px-3 py-2">
                  <Badge variant={STATUS_VARIANTS[row.status] || "outline"}>
                    {row.status}
                  </Badge>
                </td>
                <td className="max-w-[300px] px-3 py-2 text-muted-foreground">
                  {row.messages.length > 0 ? row.messages.join(" ") : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > visibleRows.length ? (
        <p className="text-[11px] text-muted-foreground">
          Menampilkan {visibleRows.length} dari {rows.length} baris. Ringkasan
          di atas mencakup seluruh baris.
        </p>
      ) : null}
    </div>
  );
}

function ImportSummary({ summary, isCommit = false }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <SummaryBox
          label={isCommit ? "Berhasil" : "Total Baris"}
          value={isCommit ? summary.imported : summary.totalRows}
          tone={isCommit ? "success" : "default"}
        />
        <SummaryBox label="Valid" value={summary.valid} tone="success" />
        <SummaryBox
          label="Duplikat"
          value={summary.duplicates ?? summary.skipped}
          tone="warning"
        />
        <SummaryBox
          label="Satuan Baru"
          value={summary.newUnits?.length ?? 0}
          tone="default"
        />
        <SummaryBox label="Error" value={summary.errors} tone="danger" />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Gudang Stok Awal
          </p>
          <p className="mt-1 text-xs font-medium text-foreground">
            {summary.location
              ? `${summary.location.name}${summary.location.code ? ` (${summary.location.code})` : ""}`
              : "-"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Total Saldo Awal
          </p>
          <p className="mt-1 text-xs font-medium text-foreground">
            {summary.openingStockTotal ?? "0"}
          </p>
        </div>
      </div>

      {summary.newUnits?.length ? (
        <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Satuan Baru yang Akan Dibuat
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {summary.newUnits.map((name) => (
              <Badge key={name} variant="outline">
                {name}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function InventoryImportDialogInner({
  locations,
  onOpenChange,
  onSuccess,
}) {
  const [locationId, setLocationId] = useState(locations[0]?.id || "");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setErrorMessage("");
  }

  async function requestImport(mode, fileToUse = file, targetLocationId = locationId) {
    if (!fileToUse) {
      setErrorMessage("Pilih file Excel terlebih dahulu.");
      return null;
    }
    if (!targetLocationId) {
      setErrorMessage("Pilih gudang stock tujuan terlebih dahulu.");
      return null;
    }

    const formData = new FormData();
    formData.append("file", fileToUse);
    formData.append("locationId", targetLocationId);

    const response = await fetch(`/api/inventory/import?mode=${mode}`, {
      method: "POST",
      body: formData,
    });
    const payload = await response.json();

    if (!response.ok || !payload.success) {
      throw new Error(payload.message || "Gagal memproses file import.");
    }

    return payload;
  }

  async function runPreview(fileToUse, targetLocationId = locationId) {
    setLoading(true);
    setErrorMessage("");
    setPreview(null);

    try {
      const payload = await requestImport("preview", fileToUse, targetLocationId);
      if (payload) setPreview(payload.data);
    } catch (err) {
      setErrorMessage(err.message || "Gagal memvalidasi file import.");
    } finally {
      setLoading(false);
    }
  }

  function handleFileChange(event) {
    const nextFile = event.target.files?.[0] || null;
    setFile(nextFile);
    setPreview(null);
    setResult(null);
    setErrorMessage("");

    if (nextFile) {
      void runPreview(nextFile);
    }
  }

  function handleLocationChange(event) {
    const nextLocationId = event.target.value;
    setLocationId(nextLocationId);
    setResult(null);
    setPreview(null);
    setErrorMessage("");
    if (file) {
      void runPreview(file, nextLocationId);
    }
  }

  async function handlePreview() {
    await runPreview(file);
  }

  function handleChooseAnotherFile() {
    setFile(null);
    setPreview(null);
    setErrorMessage("");
  }

  async function handleCommit() {
    setCommitting(true);
    setErrorMessage("");
    try {
      const payload = await requestImport("commit", file);
      if (payload) {
        setResult(payload.data);
        onSuccess(payload.message);
      }
    } catch (err) {
      setErrorMessage(err.message || "Gagal mengimport data material.");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <DialogContent maxWidth="max-w-5xl">
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
            <FileSpreadsheet className="size-5" />
          </div>
          <div>
            <DialogTitle>Import Data Material</DialogTitle>
            <DialogDescription>
              Pilih file Excel dan preview akan tampil otomatis. Kode material
              dibuat otomatis oleh sistem berdasarkan kategori, dan saldo awal
              dicatat sebagai stok awal di gudang yang dipilih.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="space-y-4">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {!result ? (
          <>
            <FormField
              htmlFor="inventory-import-location"
              label="Gudang Stok Awal"
              required
              hint="Saldo awal pada file akan dicatat sebagai stok awal di gudang kantor ini."
            >
              <select
                id="inventory-import-location"
                value={locationId}
                onChange={handleLocationChange}
                disabled={loading || committing || locations.length === 0}
                required
                className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
              >
                {locations.length === 0 ? (
                  <option value="">Belum ada gudang kantor aktif</option>
                ) : null}
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                    {location.code ? ` (${location.code})` : ""}
                  </option>
                ))}
              </select>
            </FormField>

            {preview ? (
              <>
                <p className="text-[11px] text-muted-foreground">
                  File:{" "}
                  <span className="font-medium text-foreground">
                    {file?.name}
                  </span>
                </p>
                <ImportSummary summary={preview.summary} />
                <ImportPreviewTable rows={preview.rows} />
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleChooseAnotherFile}
                    disabled={committing}
                  >
                    <FolderOpen className="size-4" />
                    Pilih File Lagi
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onOpenChange(false)}
                    disabled={committing}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    onClick={handleCommit}
                    disabled={committing || preview.summary.valid === 0}
                  >
                    {committing ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Mengimport...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-4" />
                        Import {preview.summary.valid} Material
                      </>
                    )}
                  </Button>
                </DialogFooter>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/20 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Template Import Material
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Gunakan format kolom: Kategori, Nama Material, Satuan,
                      Saldo Awal. Kolom Kategori berisi kode atau nama kategori
                      (contoh: AP / Access Point, BOX, FO, FOC, INS, JNT, LAN,
                      ONU, PWR, SFP, SPL, SUP). Kode material dibuat otomatis
                      oleh sistem.
                    </p>
                  </div>
                  <a
                    href="/templates/template-import-material.xlsx"
                    download
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "justify-center"
                    )}
                  >
                    <Download className="size-3.5" />
                    Download Template
                  </a>
                </div>

                <FormField
                  htmlFor="inventory-import-file"
                  label="File Excel"
                  required
                  hint="Hanya file .xlsx, maksimal 5 MB dan 2.000 baris. Duplikat dicek berdasarkan nama material dan satuan; kode material dibuat otomatis oleh sistem. Satuan yang belum ada di master akan dibuat otomatis."
                >
                  <input
                    id="inventory-import-file"
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={handleFileChange}
                    disabled={loading || committing}
                    className="block w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 py-2.5 text-xs text-foreground file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary"
                  />
                </FormField>

                {file ? (
                  <p className="text-[11px] text-muted-foreground">
                    File dipilih:{" "}
                    <span className="font-medium text-foreground">
                      {file.name}
                    </span>
                  </p>
                ) : null}

                {loading ? (
                  <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    Memvalidasi file...
                  </div>
                ) : file ? (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      onClick={handlePreview}
                      disabled={committing}
                    >
                      <Upload className="size-4" />
                      Validasi &amp; Preview
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </>
        ) : (
          <>
            <ImportSummary summary={result.summary} isCommit />
            <ImportPreviewTable rows={result.rows} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={reset}>
                Import File Lain
              </Button>
              <Button type="button" onClick={() => onOpenChange(false)}>
                Tutup
              </Button>
            </DialogFooter>
          </>
        )}
      </div>
    </DialogContent>
  );
}

export function InventoryImportDialog({
  open,
  onOpenChange,
  onSuccess,
  locations = [],
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <InventoryImportDialogInner
          locations={locations}
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
