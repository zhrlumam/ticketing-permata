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
        <table className="w-full min-w-[860px] border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-muted/90 backdrop-blur">
            <tr className="border-b border-border">
              <th className="px-3 py-2 font-semibold text-foreground">Baris</th>
              <th className="px-3 py-2 font-semibold text-foreground">Kode</th>
              <th className="px-3 py-2 font-semibold text-foreground">Nama</th>
              <th className="px-3 py-2 font-semibold text-foreground">Area</th>
              <th className="px-3 py-2 font-semibold text-foreground">Reseller</th>
              <th className="px-3 py-2 font-semibold text-foreground">Paket</th>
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
                  {row.customerCode || "-"}
                  {row.isAutoCode ? (
                    <span className="ml-1 text-[10px] font-sans font-medium text-primary">
                      otomatis
                    </span>
                  ) : null}
                </td>
                <td className="max-w-[220px] px-3 py-2 font-medium text-foreground">
                  {row.name || "-"}
                </td>
                <td className="px-3 py-2 text-foreground">
                  {row.areaCode || "-"}
                </td>
                <td className="px-3 py-2 text-foreground">
                  {row.resellerName || "-"}
                </td>
                <td className="px-3 py-2 text-foreground">
                  {row.packageName || row.profile || "-"}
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
          label="Kode Otomatis"
          value={summary.autoCodes ?? 0}
          tone="default"
        />
        <SummaryBox label="Error" value={summary.errors} tone="danger" />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Area Baru
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {summary.newAreas?.length ? (
              summary.newAreas.map((code) => (
                <Badge key={code} variant="outline">
                  {code}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">Tidak ada</span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Reseller Baru
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {summary.newResellers?.length ? (
              summary.newResellers.map((name) => (
                <Badge key={name} variant="outline">
                  {name}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">Tidak ada</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CustomerImportDialogInner({ onOpenChange, onSuccess }) {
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

  async function requestImport(mode, fileToUse = file, extra = {}) {
    if (!fileToUse) {
      setErrorMessage("Pilih file Excel terlebih dahulu.");
      return null;
    }

    const formData = new FormData();
    formData.append("file", fileToUse);
    if (mode === "commit" && extra.generatedCodeBase) {
      formData.append("generatedCodeBase", String(extra.generatedCodeBase));
    }

    const response = await fetch(`/api/customers/import?mode=${mode}`, {
      method: "POST",
      body: formData,
    });
    const payload = await response.json();

    if (!response.ok || !payload.success) {
      throw new Error(payload.message || "Gagal memproses file import.");
    }

    return payload;
  }

  async function runPreview(fileToUse) {
    setLoading(true);
    setErrorMessage("");
    setPreview(null);

    try {
      const payload = await requestImport("preview", fileToUse);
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
      const payload = await requestImport("commit", file, {
        generatedCodeBase: preview?.generatedCodeBase,
      });
      if (payload) {
        setResult(payload.data);
        onSuccess(payload.message);
      }
    } catch (err) {
      setErrorMessage(err.message || "Gagal mengimport data pelanggan.");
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
            <DialogTitle>Import Data Pelanggan</DialogTitle>
            <DialogDescription>
              Pilih file Excel dan preview akan tampil otomatis. Area dan
              reseller baru akan dibuat saat import dijalankan.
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
          preview ? (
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
                      Import {preview.summary.valid} Pelanggan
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
                    Template Import Pelanggan
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Gunakan format kolom: No, Kode, Name, Profile, Reseller,
                    Whatsapp, NIK, Area, Address. Kode boleh kosong dan akan
                    dibuat otomatis.
                  </p>
                </div>
                <a
                  href="/templates/template-import-pelanggan.xlsx"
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
                htmlFor="customer-import-file"
                label="File Excel"
                required
                hint="Hanya file .xlsx, maksimal 5 MB dan 2.000 baris. Reseller wajib diisi. Duplikat dicek berdasarkan kode pelanggan; kode kosong dibuat otomatis."
              >
                <input
                  id="customer-import-file"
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
                    Validasi & Preview
                  </Button>
                </div>
              ) : null}
            </>
          )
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

export function CustomerImportDialog({ open, onOpenChange, onSuccess }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <CustomerImportDialogInner
          onOpenChange={onOpenChange}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
