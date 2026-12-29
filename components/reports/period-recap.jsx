"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Send,
  Ticket,
  Trash2,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  CHART_PALETTE,
  CompositionDonutCard,
  SimpleBarCard,
} from "@/components/reports/operational-charts";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const RECAP_TYPES = {
  MAINTENANCE: "Maintenance",
  PEMELIHARAAN: "Pemeliharaan",
  INSTALASI: "Instalasi",
  LAPORAN_KHUSUS: "Laporan Khusus",
  TERMINASI: "Terminasi",
};

function formatQuantity(value) {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return "0";
  return Number.isInteger(number) ? String(number) : String(number).replace(".", ",");
}

function formatSubmittedAt(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
}

function formatTicketDate(value) {
  if (!value) return "-";
  const parts = String(value).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return value;
  const [year, month, day] = parts;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTicketRange(from, to) {
  return `${formatTicketDate(from)} s/d ${formatTicketDate(to)}`;
}

const TYPE_OPTIONS = [
  { value: "ALL", label: "Semua Jenis Tiket" },
  ...Object.entries(RECAP_TYPES).map(([value, label]) => ({ value, label })),
];

function typeLabel(type) {
  return type === "ALL" ? "semua jenis tiket" : RECAP_TYPES[type] || type;
}
const STATUS_OPTIONS = [
  "DONE",
  "MENUNGGU_VERIFIKASI",
  "DITOLAK",
  "PROSES",
  "PENDING",
  "BARU",
  "DIBATALKAN",
];

function buildExportHref(recap, resellerFilter = "ALL") {
  const params = new URLSearchParams();
  if (resellerFilter && resellerFilter !== "ALL") params.set("reseller", resellerFilter);
  if (recap.submittedAt) {
    params.set("submission", recap.id);
    return `/api/reports/recap/export?${params.toString()}`;
  }
  params.set("period", recap.periodKey);
  params.set("type", recap.type);
  params.set("from", recap.dateFrom);
  params.set("to", recap.dateTo);
  for (const s of recap.statuses) params.append("status", s);
  if (recap.search) params.set("search", recap.search);
  return `/api/reports/recap/export?${params.toString()}`;
}

const inputClass =
  "h-11 w-full min-w-0 cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10";

// Bilah geser horizontal pada tabel lebar disembunyikan; konten tetap
// bisa digeser dengan sentuhan/trackpad bila melebihi lebar layar.
const NO_SCROLLBAR = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

function SubmissionsSection({
  submissions,
  title,
  canExport = false,
  onDeleteRequest = null,
  canDeleteSubmission = null,
}) {
  if (!submissions?.length) {
    return (
      <Card>
        <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Belum ada rekap yang disubmit untuk periode dan jenis tiket ini.
          </p>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="overflow-hidden">
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="p-0">
        <div className={`hidden overflow-x-auto md:block ${NO_SCROLLBAR}`}>
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-muted-foreground">
                <th className="px-4 py-2.5 font-semibold">Jenis</th>
                <th className="px-4 py-2.5 font-semibold">Periode</th>
                <th className="px-4 py-2.5 font-semibold">Tanggal Tiket yang Disubmit</th>
                <th className="px-4 py-2.5 font-semibold">Disubmit oleh</th>
                <th className="px-4 py-2.5 font-semibold">Waktu Kirim</th>
                <th className="px-4 py-2.5 text-right font-semibold">Tiket</th>
                <th className="px-4 py-2.5 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((s) => (
                <tr key={s.id} className="border-b border-border/60 last:border-0 hover:bg-muted/20">
                  <td className="px-4 py-2.5 font-semibold">{RECAP_TYPES[s.type] || s.type}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{s.periodLabel}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap font-bold text-foreground">
                    {formatTicketRange(s.dateFrom, s.dateTo)}
                  </td>
                  <td className="px-4 py-2.5">{s.submittedByName}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatSubmittedAt(s.submittedAt)}</td>
                  <td className="px-4 py-2.5 text-right font-stat">{s.total}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/dashboard/reports/recap?submission=${s.id}`}
                        className={cn(buttonVariants({ variant: "default", size: "sm" }))}
                      >
                        <Eye className="size-3.5" />
                        Lihat Rekap
                      </Link>
                      {canExport ? (
                        <a
                          href={`/api/reports/recap/export?submission=${s.id}`}
                          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                        >
                          <Download className="size-3.5" />
                          Excel
                        </a>
                      ) : null}
                      {onDeleteRequest && canDeleteSubmission?.(s) ? (
                        <button
                          type="button"
                          onClick={() => onDeleteRequest(s)}
                          className={cn(buttonVariants({ variant: "destructive", size: "sm" }))}
                        >
                          <Trash2 className="size-3.5" />
                          Hapus
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="divide-y divide-border md:hidden">
          {submissions.map((s) => (
            <div key={s.id} className="space-y-2.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {RECAP_TYPES[s.type] || s.type}
                  </p>
                  <p className="text-xs text-muted-foreground">{s.periodLabel}</p>
                </div>
                <span className="font-stat shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
                  {s.total} tiket
                </span>
              </div>
              <dl className="space-y-1 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">Tanggal Tiket</dt>
                  <dd className="text-right font-semibold text-foreground">
                    {formatTicketRange(s.dateFrom, s.dateTo)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">Disubmit oleh</dt>
                  <dd className="text-right text-foreground">{s.submittedByName}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">Waktu Kirim</dt>
                  <dd className="text-right text-foreground">
                    {formatSubmittedAt(s.submittedAt)}
                  </dd>
                </div>
              </dl>
              <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-2.5 sm:flex sm:flex-wrap sm:items-center">
                <Link
                  href={`/dashboard/reports/recap?submission=${s.id}`}
                  className={cn(
                    buttonVariants({ variant: "default", size: "sm" }),
                    "w-full justify-center sm:w-auto"
                  )}
                >
                  <Eye className="size-3.5" />
                  Lihat Rekap
                </Link>
                {canExport ? (
                  <a
                    href={`/api/reports/recap/export?submission=${s.id}`}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "w-full justify-center sm:w-auto"
                    )}
                  >
                    <Download className="size-3.5" />
                    Excel
                  </a>
                ) : null}
                {onDeleteRequest && canDeleteSubmission?.(s) ? (
                  <button
                    type="button"
                    onClick={() => onDeleteRequest(s)}
                    className={cn(
                      buttonVariants({ variant: "destructive", size: "sm" }),
                      "w-full justify-center sm:w-auto"
                    )}
                  >
                    <Trash2 className="size-3.5" />
                    Hapus
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function entryResellerLabel(entry) {
  if (!entry) return "Tanpa Reseller";
  if (entry.resellerLabel) return entry.resellerLabel;
  if (entry.resellerName) return entry.resellerName;
  for (const group of entry.materialGroups || []) {
    if (group.source !== "RESELLER") continue;
    const item = (group.items || []).find((i) => i.sourceName && i.sourceName !== "-");
    if (item) return item.sourceName;
  }
  return "Tanpa Reseller";
}

function toFiniteQty(value) {
  const n = Number(String(value ?? 0).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function deriveMaterialFinance(entries = []) {
  const rows = [];
  const pivot = new Map();
  const addPivot = (name, unit, bucket, qty) => {
    const key = `${name}|${unit}`;
    const row = pivot.get(key) || {
      materialName: name,
      unit,
      kantor: 0,
      reseller: 0,
      pengembalian: 0,
      totalTerpakai: 0,
    };
    row[bucket] += qty;
    if (bucket !== "pengembalian") row.totalTerpakai += qty;
    pivot.set(key, row);
  };
  for (const entry of entries) {
    for (const group of entry.materialGroups || []) {
      const isKantor = group.source === "GUDANG_KANTOR";
      for (const item of group.items || []) {
        const unit = (item.unit || "").toUpperCase();
        const qty = toFiniteQty(item.quantity);
        const isModem = /MODEM/i.test(item.name || "");
        rows.push({
          materialName: item.name,
          quantity: qty,
          quantityLabel: formatQuantity(qty),
          unit,
          source: group.source,
          sourceLabel: group.label,
          sourceName: item.sourceName || (isKantor ? "Gudang Kantor" : "-"),
          ticketNumber: entry.ticketNumber,
          ticketId: entry.id,
          customerName: entry.customerName || "-",
          recapDateLabel: entry.recapDateLabel || "",
          status: entry.status || "",
          notes: item.notes || (isModem ? entry.snModemBaru || "" : ""),
        });
        addPivot(item.name, unit, isKantor ? "kantor" : "reseller", qty);
      }
    }
    if (entry.dismantled) {
      const unit = (entry.dismantled.unit || "").toUpperCase();
      const qty = toFiniteQty(entry.dismantled.quantity);
      rows.push({
        materialName: entry.dismantled.name,
        quantity: qty,
        quantityLabel: formatQuantity(qty),
        unit,
        source: "PENGEMBALIAN",
        sourceLabel: "PENGEMBALIAN KE KANTOR",
        sourceName: entry.dismantled.locationName || "Gudang Kantor",
        ticketNumber: entry.ticketNumber,
        ticketId: entry.id,
        customerName: entry.customerName || "-",
        recapDateLabel: entry.recapDateLabel || "",
        status: entry.status || "",
        notes: entry.snModemLama ? `DISMANTLE - SN LAMA: ${entry.snModemLama}` : "DISMANTLE",
      });
      addPivot(entry.dismantled.name, unit, "pengembalian", qty);
    }
  }
  const summaryPivot = [...pivot.values()]
    .map((row) => ({
      ...row,
      kantorLabel: formatQuantity(row.kantor),
      resellerLabel: formatQuantity(row.reseller),
      pengembalianLabel: formatQuantity(row.pengembalian),
      totalLabel: formatQuantity(row.totalTerpakai),
    }))
    .sort((a, b) => a.materialName.localeCompare(b.materialName));
  return { summaryPivot, rows };
}

function summarizeChips(entries = []) {
  const map = new Map();
  for (const entry of entries) {
    for (const group of entry.materialGroups || []) {
      for (const item of group.items || []) {
        const unit = (item.unit || "").toUpperCase();
        const key = `${group.label}|${item.name}|${unit}`;
        const existing = map.get(key) || {
          sourceLabel: group.label,
          name: item.name,
          unit,
          quantity: 0,
        };
        existing.quantity += toFiniteQty(item.quantity);
        map.set(key, existing);
      }
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function PeriodRecap({
  mode = "draft",
  recap,
  materialFinance = null,
  submissions = [],
  periodOptions,
  canExport,
  canNotify,
  lastSent,
  listPeriodKey,
  listType,
  canDeleteSubmissions = false,
}) {
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  const [resellerFilter, setResellerFilter] = useState("ALL");
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [submitStep, setSubmitStep] = useState("confirm");
  const [overlapMessage, setOverlapMessage] = useState("");
  const router = useRouter();
  const [deletedSubmissionIds, setDeletedSubmissionIds] = useState(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingSubmission, setDeletingSubmission] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const submissionsState = useMemo(
    () => submissions.filter((s) => !deletedSubmissionIds.has(s.id)),
    [submissions, deletedSubmissionIds]
  );

  function canDeleteSubmission(s) {
    return Boolean(s) && canDeleteSubmissions;
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeletingSubmission(true);
    setDeleteError("");
    try {
      const res = await fetch(`/api/reports/recap/submissions/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || payload.success === false) {
        setDeleteError(payload.message || "Gagal menghapus rekap yang disubmit.");
        return;
      }
      if (mode === "submission" && recap?.id === deleteTarget.id) {
        router.push(`/dashboard/reports/recap?period=${recap.periodKey}&type=${recap.type}`);
        router.refresh();
        return;
      }
      setDeletedSubmissionIds((prev) => new Set(prev).add(deleteTarget.id));
      setDeleteTarget(null);
      setNotice({ ok: true, text: payload.message || "Rekap berhasil dihapus." });
    } catch {
      setDeleteError("Terjadi kesalahan saat menghapus rekap. Periksa koneksi lalu coba lagi.");
    } finally {
      setDeletingSubmission(false);
    }
  }

  const deleteDialog = (
    <Dialog
      open={Boolean(deleteTarget)}
      onOpenChange={(open) => {
        if (!open && !deletingSubmission) {
          setDeleteTarget(null);
          setDeleteError("");
        }
      }}
    >
      <DialogContent maxWidth="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trash2 className="size-5 text-danger" />
            Hapus Rekap yang Disubmit?
          </DialogTitle>
          <DialogDescription>
            Snapshot rekap berikut akan dihapus permanen dan tidak lagi dapat
            dilihat atau diexport oleh Direktur Keuangan.
          </DialogDescription>
        </DialogHeader>

        {deleteTarget ? (
          <dl className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Jenis Tiket</dt>
              <dd className="font-semibold">{RECAP_TYPES[deleteTarget.type] || deleteTarget.type}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Periode</dt>
              <dd className="font-semibold">{deleteTarget.periodLabel}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Tanggal Tiket</dt>
              <dd className="font-semibold">
                {formatTicketRange(deleteTarget.dateFrom, deleteTarget.dateTo)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Disubmit Oleh</dt>
              <dd className="font-semibold">{deleteTarget.submittedByName}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Jumlah Tiket</dt>
              <dd className="font-stat font-semibold">{deleteTarget.total}</dd>
            </div>
          </dl>
        ) : null}

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Penghapusan ini tercatat di audit log. Bila rekap ini masih dibutuhkan,
          Helpdesk dapat mensubmit ulang rentang tanggal yang sama.
        </p>

        {deleteError ? (
          <p role="alert" className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs text-danger">
            {deleteError}
          </p>
        ) : null}

        <DialogFooter>
          <button
            type="button"
            onClick={() => {
              setDeleteTarget(null);
              setDeleteError("");
            }}
            disabled={deletingSubmission}
            className={cn(buttonVariants({ variant: "outline", size: "default" }))}
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={deletingSubmission}
            className={cn(buttonVariants({ variant: "destructive", size: "default" }))}
          >
            <Trash2 className="size-4" />
            {deletingSubmission ? "Menghapus..." : "Ya, Hapus Rekap"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  const resellerOptions = useMemo(() => {
    if (!recap?.entries) return [];
    return [...new Set(recap.entries.map(entryResellerLabel))].sort((a, b) =>
      a.localeCompare(b)
    );
  }, [recap]);

  const filteredEntries = useMemo(() => {
    if (!recap?.entries) return [];
    if (!resellerFilter || resellerFilter === "ALL") return recap.entries;
    return recap.entries.filter((e) => entryResellerLabel(e) === resellerFilter);
  }, [recap, resellerFilter]);

  const filteredMaterialFinance = useMemo(() => {
    if ((!resellerFilter || resellerFilter === "ALL") && materialFinance) {
      return materialFinance;
    }
    return deriveMaterialFinance(filteredEntries);
  }, [filteredEntries, materialFinance, resellerFilter]);

  const filteredRecap = useMemo(() => {
    if (!recap) return recap;
    const filterActive = resellerFilter && resellerFilter !== "ALL";
    const counts = filterActive
      ? {
          BARU: filteredEntries.filter((e) => e.status === "BARU").length,
          PROSES: filteredEntries.filter((e) => e.status === "PROSES").length,
          PENDING: filteredEntries.filter((e) => e.status === "PENDING").length,
          MENUNGGU_VERIFIKASI: filteredEntries.filter(
            (e) => e.status === "MENUNGGU_VERIFIKASI"
          ).length,
          DITOLAK: filteredEntries.filter((e) => e.status === "DITOLAK").length,
          DONE: filteredEntries.filter((e) => e.status === "DONE").length,
          DIBATALKAN: filteredEntries.filter((e) => e.status === "DIBATALKAN").length,
        }
      : recap.counts;
    return {
      ...recap,
      entries: filteredEntries,
      total: filteredEntries.length,
      counts,
      materialSummary: summarizeChips(filteredEntries),
    };
  }, [recap, filteredEntries, resellerFilter]);

  const filteredText = useMemo(() => {
    if (!recap) return "";
    if (!resellerFilter || resellerFilter === "ALL") return recap.text || "";
    const header = String(recap.text || "").split("\n\n")[0];
    const blocks = filteredEntries.map((e) => e.text).filter(Boolean).join("\n\n");
    return [header, blocks].filter(Boolean).join("\n\n");
  }, [recap, filteredEntries, resellerFilter]);

  if (mode === "submission-list") {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Laporan"
          title="Rekap Periode"
          description="Rekap berikut adalah snapshot yang sudah disubmit oleh Helpdesk. Isinya tidak berubah meskipun data tiket kemudian diperbarui."
        />
        {notice ? (
          <p
            role="status"
            className={cn(
              "rounded-xl border px-4 py-3 text-xs",
              notice.ok
                ? "border-success/30 bg-success-soft text-success"
                : "border-danger/30 bg-danger-soft text-danger"
            )}
          >
            {notice.text}
          </p>
        ) : null}
        <Card className="overflow-hidden">
          <form
            method="get"
            action="/dashboard/reports/recap"
            className="grid grid-cols-1 gap-2.5 border-b border-border bg-muted/20 p-4 sm:flex sm:flex-row sm:flex-wrap sm:items-end sm:gap-3 sm:px-5"
          >
            <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-52">
              <label htmlFor="recap-list-period" className="block text-[11px] font-semibold">Periode</label>
              <select id="recap-list-period" name="period" defaultValue={listPeriodKey} className={inputClass}>
                <option value="all">Semua Periode</option>
                {periodOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-52">
              <label htmlFor="recap-list-type" className="block text-[11px] font-semibold">Jenis Tiket</label>
              <select id="recap-list-type" name="type" defaultValue={listType} className={inputClass}>
                {TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "col-span-1 w-full sm:w-auto"
              )}
            >
              Terapkan
            </button>
          </form>
          <CardContent className="p-4 sm:p-5">
            <SubmissionsSection
              submissions={submissionsState}
              title="Rekap yang Sudah Disubmit"
              canExport={canExport}
              onDeleteRequest={(s) => {
                setDeleteError("");
                setDeleteTarget(s);
              }}
              canDeleteSubmission={canDeleteSubmission}
            />
          </CardContent>
        </Card>
        {deleteDialog}
      </div>
    );
  }

  const isSubmission = mode === "submission";

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(filteredText);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = filteredText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function postSubmit(confirmOverlap) {
    const res = await fetch("/api/reports/recap/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        periodKey: recap.periodKey,
        type: recap.type,
        statuses: recap.statuses,
        dateFrom: recap.dateFrom,
        dateTo: recap.dateTo,
        search: recap.search || undefined,
        confirmOverlap: Boolean(confirmOverlap),
      }),
    });
    const payload = await res.json().catch(() => ({}));
    return { res, payload };
  }

  function openSubmitDialog() {
    setSubmitStep("confirm");
    setOverlapMessage("");
    setNotice(null);
    setSubmitDialogOpen(true);
  }

  function closeSubmitDialog() {
    if (sending) return;
    setSubmitDialogOpen(false);
    setSubmitStep("confirm");
    setOverlapMessage("");
  }

  async function executeSubmit(confirmOverlap) {
    setSending(true);
    setNotice(null);
    try {
      const { res, payload } = await postSubmit(confirmOverlap);
      if (res.status === 409 && payload.message) {
        setOverlapMessage(payload.message);
        setSubmitStep("overlap");
        return;
      }
      const ok = res.ok && payload.success !== false;
      setSubmitDialogOpen(false);
      setSubmitStep("confirm");
      setOverlapMessage("");
      setNotice({
        ok,
        text: ok
          ? `${payload.message || "Rekap berhasil disubmit."} Muat ulang halaman untuk melihatnya di riwayat.`
          : payload.message || "Gagal mengirim rekap.",
      });
    } catch {
      setSubmitDialogOpen(false);
      setNotice({ ok: false, text: "Gagal mengirim rekap. Periksa koneksi lalu coba lagi." });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Laporan"
        title="Rekap Periode"
        description={
          isSubmission
            ? `Snapshot rekap ${RECAP_TYPES[recap.type]} periode ${recap.periodLabel} yang sudah disubmit.`
            : `Detail tiket ${typeLabel(recap.type)} periode ${recap.periodLabel}. Tanggal yang dipakai adalah tanggal selesai tiket.`
        }
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={handleCopy}
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "h-auto min-h-10 w-full justify-center whitespace-normal py-2 text-center leading-snug sm:w-auto"
            )}
          >
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? "Tersalin" : "Salin Teks"}
          </button>
          {canExport ? (
            <a
              href={buildExportHref(recap, resellerFilter)}
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "h-auto min-h-10 w-full justify-center whitespace-normal py-2 text-center leading-snug sm:w-auto"
              )}
            >
              <Download className="size-4" />
              Export Excel
            </a>
          ) : null}
          {isSubmission && canDeleteSubmission(recap) ? (
            <button
              type="button"
              onClick={() => {
                setDeleteError("");
                setDeleteTarget(recap);
              }}
              className={cn(
                buttonVariants({ variant: "destructive", size: "default" }),
                "h-auto min-h-10 w-full justify-center whitespace-normal py-2 text-center leading-snug sm:w-auto"
              )}
            >
              <Trash2 className="size-4" />
              Hapus Rekap
            </button>
          ) : null}
          {canNotify && !isSubmission ? (
            <button
              type="button"
              onClick={openSubmitDialog}
              disabled={sending}
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "h-auto min-h-10 w-full justify-center whitespace-normal py-2 text-center leading-snug sm:w-auto"
              )}
            >
              <Send className="size-4" />
              {sending
                ? "Menyimpan..."
                : recap.type === "ALL"
                  ? "Submit Semua Jenis ke Direktur Keuangan"
                  : "Submit ke Direktur Keuangan"}
            </button>
          ) : null}
        </div>
        }
      />

      {isSubmission ? (
        <p className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Tanggal Tiket yang Disubmit:</span>{" "}
          <strong className="text-foreground">{formatTicketRange(recap.dateFrom, recap.dateTo)}</strong>
          <br />
          Snapshot disubmit oleh <strong>{recap.submittedByName}</strong> pada{" "}
          {formatSubmittedAt(recap.submittedAt)}. Perubahan pada tiket setelah waktu tersebut tidak
          mengubah rekap ini.{" "}
          <Link
            href={`/dashboard/reports/recap?period=${recap.periodKey}&type=${recap.type}`}
            className="font-semibold text-primary hover:underline"
          >
            Kembali ke daftar rekap
          </Link>
        </p>
      ) : lastSent ? (
        <p className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          Rekap {RECAP_TYPES[recap.type]} terakhir disubmit{" "}
          {new Date(lastSent.createdAt).toLocaleString("id-ID")} oleh {lastSent.submittedByName} untuk
          tiket tanggal {lastSent.dateFrom} s/d {lastSent.dateTo} ({lastSent.total ?? "-"} tiket).
          Rentang di bawah otomatis dimulai setelah tanggal tersebut.
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className={cn(
            "rounded-xl border px-4 py-3 text-xs",
            notice.ok
              ? "border-success/30 bg-success-soft text-success"
              : "border-danger/30 bg-danger-soft text-danger"
          )}
        >
          {notice.text}{" "}
          {notice.ok ? (
            <a href="/dashboard/reports/recap" className="font-semibold underline">
              Muat ulang
            </a>
          ) : null}
        </p>
      ) : null}

      {resellerOptions.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/20 p-3 sm:flex-row sm:items-center">
          <label htmlFor="recap-reseller-filter" className="text-xs font-semibold">
            Filter Reseller
          </label>
          <select
            id="recap-reseller-filter"
            value={resellerFilter}
            onChange={(e) => setResellerFilter(e.target.value)}
            className="h-9 w-full cursor-pointer rounded-lg border border-input bg-card px-3 text-xs outline-none hover:border-primary/40 focus-visible:border-primary sm:w-64"
          >
            <option value="ALL">Semua Reseller</option>
            {resellerOptions.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            Menampilkan {filteredEntries.length} dari {recap.entries.length} tiket
            {resellerFilter !== "ALL" ? ` untuk reseller ${resellerFilter}` : ""}.
          </p>
          {resellerFilter !== "ALL" ? (
            <button
              type="button"
              onClick={() => setResellerFilter("ALL")}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Tampilkan Semua
            </button>
          ) : null}
        </div>
      ) : null}

      {!isSubmission ? (
        <Card className="overflow-hidden">
          <form
            method="get"
            action="/dashboard/reports/recap"
            className="grid grid-cols-1 gap-2.5 border-b border-border bg-muted/20 p-4 sm:flex sm:flex-row sm:flex-wrap sm:items-end sm:gap-3 sm:px-5"
          >
            <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-44">
              <label htmlFor="recap-period" className="block text-[11px] font-semibold">Periode</label>
              <select id="recap-period" name="period" defaultValue={recap.periodKey} className={inputClass}>
                {periodOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-44">
              <label htmlFor="recap-type" className="block text-[11px] font-semibold">Jenis Tiket</label>
              <select id="recap-type" name="type" defaultValue={recap.type} className={inputClass}>
                {TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="col-span-1 min-w-0 space-y-1 sm:w-auto">
              <label htmlFor="recap-from" className="block text-[11px] font-semibold">Dari Tanggal</label>
              <input id="recap-from" name="from" type="date" defaultValue={recap.dateFrom} className={inputClass} />
            </div>
            <div className="col-span-1 min-w-0 space-y-1 sm:w-auto">
              <label htmlFor="recap-to" className="block text-[11px] font-semibold">Sampai Tanggal</label>
              <input id="recap-to" name="to" type="date" defaultValue={recap.dateTo} className={inputClass} />
            </div>
            <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-44">
              <span className="block text-[11px] font-semibold">Status</span>
              <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-input bg-card px-3 py-2 text-xs sm:h-10 sm:min-h-10 sm:flex-nowrap sm:py-0">
                {STATUS_OPTIONS.map((s) => (
                  <label key={s} className="flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" name="status" value={s} defaultChecked={recap.statuses.includes(s)} />
                    {s}
                  </label>
                ))}
              </div>
            </div>
            <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-44">
              <label htmlFor="recap-search" className="block text-[11px] font-semibold">Cari Nama/Nomor</label>
              <input id="recap-search" name="search" type="search" defaultValue={recap.search || ""} placeholder="Nama, HP, nomor tiket" className={inputClass} />
            </div>
            <button
              type="submit"
              className={cn(
                buttonVariants({ variant: "default", size: "default" }),
                "col-span-1 w-full sm:w-auto"
              )}
            >
              Terapkan
            </button>
            <Link
              href="/dashboard/reports/recap"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "col-span-1 w-full sm:w-auto"
              )}
            >
              Reset
            </Link>
          </form>
          <CardContent className="p-4 sm:p-5">
            <RecapBody recap={filteredRecap} isSubmission={isSubmission} materialFinance={filteredMaterialFinance} />
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="p-4 sm:p-5">
            <RecapBody recap={filteredRecap} isSubmission={isSubmission} materialFinance={filteredMaterialFinance} />
          </CardContent>
        </Card>
      )}

      {!isSubmission ? (
        <SubmissionsSection
          submissions={submissionsState}
          title="Riwayat Rekap yang Sudah Disubmit"
          canExport={canExport}
          onDeleteRequest={(s) => {
            setDeleteError("");
            setDeleteTarget(s);
          }}
          canDeleteSubmission={canDeleteSubmission}
        />
      ) : null}

      <Dialog
        open={submitDialogOpen}
        onOpenChange={(open) => {
          if (!open) closeSubmitDialog();
        }}
      >
        <DialogContent maxWidth="max-w-md">
          {submitStep === "overlap" ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="size-5 text-warning" />
                  Rentang Tanggal Tumpang Tindih
                </DialogTitle>
                <DialogDescription>
                  Rentang tanggal tiket ini sudah pernah disubmit sebelumnya.
                </DialogDescription>
              </DialogHeader>
              <p className="rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-xs leading-relaxed text-warning">
                {overlapMessage}
              </p>
              <DialogFooter>
                <button
                  type="button"
                  onClick={() => {
                    closeSubmitDialog();
                    setNotice({
                      ok: false,
                      text: "Pengiriman dibatalkan karena rentang tanggal tumpang tindih.",
                    });
                  }}
                  disabled={sending}
                  className={cn(buttonVariants({ variant: "outline", size: "default" }))}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => executeSubmit(true)}
                  disabled={sending}
                  className={cn(buttonVariants({ variant: "default", size: "default" }))}
                >
                  <Send className="size-4" />
                  {sending ? "Menyimpan..." : "Ya, Buat Snapshot Baru"}
                </button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Send className="size-5 text-primary" />
                  Submit Rekap ke Direktur Keuangan?
                </DialogTitle>
                <DialogDescription>
                  Rekap akan disimpan sebagai snapshot permanen dan hanya inilah yang
                  dapat dilihat Direktur Keuangan. Perubahan data tiket setelah ini
                  tidak mengubah isi rekap yang disubmit.
                </DialogDescription>
              </DialogHeader>

              <dl className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Jenis Tiket</dt>
                  <dd className="font-semibold">
                    {recap.type === "ALL" ? "Semua Jenis Tiket" : RECAP_TYPES[recap.type]}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Periode</dt>
                  <dd className="font-semibold">{recap.periodLabel}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-1.5 text-muted-foreground">
                    <CalendarRange className="size-3.5" /> Tanggal Tiket
                  </dt>
                  <dd className="font-semibold">{formatTicketRange(recap.dateFrom, recap.dateTo)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="font-semibold">{(recap.statuses || []).join(", ") || "-"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Jumlah Tiket</dt>
                  <dd className="font-stat font-semibold">{recap.total}</dd>
                </div>
              </dl>

              {recap.type === "ALL" ? (
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Mode Semua Jenis: sistem menyimpan satu snapshot terpisah untuk setiap
                  jenis tiket yang berisi tiket.
                </p>
              ) : null}

              <DialogFooter>
                <button
                  type="button"
                  onClick={closeSubmitDialog}
                  disabled={sending}
                  className={cn(buttonVariants({ variant: "outline", size: "default" }))}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => executeSubmit(false)}
                  disabled={sending}
                  className={cn(buttonVariants({ variant: "default", size: "default" }))}
                >
                  <Send className="size-4" />
                  {sending ? "Menyimpan..." : "Ya, Submit Rekap"}
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      {deleteDialog}
    </div>
  );
}

function MaterialFinanceSection({ materialFinance }) {
  if (!materialFinance || materialFinance.rows.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle>Material untuk Keuangan</CardTitle></CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Tidak ada material tercatat pada rekap yang disubmit ini.
          </p>
        </CardContent>
      </Card>
    );
  }

  const th = "px-4 py-2.5 font-semibold";
  const td = "break-words px-4 py-2.5";

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Ringkasan Material — Kantor vs Reseller/Mitra</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Total material terpakai pada snapshot ini, dipisah menurut asalnya.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className={`hidden overflow-x-auto md:block ${NO_SCROLLBAR}`}>
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-muted-foreground">
                  <th className={th}>Material</th>
                  <th className={`${th} text-right`}>Kantor</th>
                  <th className={`${th} text-right`}>Reseller/Mitra</th>
                  <th className={`${th} text-right`}>Total Terpakai</th>
                  <th className={`${th} text-right`}>Pengembalian</th>
                </tr>
              </thead>
              <tbody>
                {materialFinance.summaryPivot.map((row) => (
                  <tr key={`${row.materialName}|${row.unit}`} className="border-b border-border/60 last:border-0 hover:bg-muted/20">
                    <td className={`${td} font-semibold`}>
                      {row.materialName} {row.unit ? <span className="font-normal text-muted-foreground">({row.unit})</span> : null}
                    </td>
                    <td className={`${td} text-right font-stat`}>{row.kantor > 0 ? row.kantorLabel : "-"}</td>
                    <td className={`${td} text-right font-stat`}>{row.reseller > 0 ? row.resellerLabel : "-"}</td>
                    <td className={`${td} text-right font-stat font-semibold`}>{row.totalLabel}</td>
                    <td className={`${td} text-right font-stat`}>{row.pengembalian > 0 ? row.pengembalianLabel : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-border md:hidden">
            {materialFinance.summaryPivot.map((row) => (
              <div
                key={`${row.materialName}|${row.unit}`}
                className="space-y-2 p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold text-foreground">
                    {row.materialName}{" "}
                    {row.unit ? (
                      <span className="font-normal text-muted-foreground">
                        ({row.unit})
                      </span>
                    ) : null}
                  </p>
                  <span className="font-stat shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
                    Total {row.totalLabel}
                  </span>
                </div>
                <dl className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/20 p-2.5">
                  <div>
                    <dt className="text-[10px] text-muted-foreground">Kantor</dt>
                    <dd className="font-stat mt-0.5 font-semibold">
                      {row.kantor > 0 ? row.kantorLabel : "-"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-muted-foreground">
                      Reseller/Mitra
                    </dt>
                    <dd className="font-stat mt-0.5 font-semibold">
                      {row.reseller > 0 ? row.resellerLabel : "-"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-muted-foreground">
                      Pengembalian
                    </dt>
                    <dd className="font-stat mt-0.5 font-semibold">
                      {row.pengembalian > 0 ? row.pengembalianLabel : "-"}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Rincian Material per Tiket</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Setiap baris adalah satu pemakaian material dan tiket tujuannya.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className={`hidden overflow-x-auto md:block ${NO_SCROLLBAR}`}>
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-muted-foreground">
                  <th className={th}>Material</th>
                  <th className={th}>Sumber</th>
                  <th className={th}>Asal</th>
                  <th className={`${th} text-right`}>Jumlah</th>
                  <th className={th}>Tiket</th>
                  <th className={th}>Pelanggan / Target</th>
                  <th className={th}>Tanggal</th>
                  <th className={th}>Status</th>
                  <th className={th}>SN / Catatan</th>
                </tr>
              </thead>
              <tbody>
                {materialFinance.rows.map((row, index) => (
                  <tr key={`${row.ticketNumber}-${row.materialName}-${index}`} className="border-b border-border/60 last:border-0 hover:bg-muted/20">
                    <td className={`${td} font-semibold`}>{row.materialName}</td>
                    <td className={td}>
                      <span className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        row.source === "GUDANG_KANTOR"
                          ? "bg-brand-soft text-primary"
                          : row.source === "PENGEMBALIAN"
                            ? "bg-success-soft text-success"
                            : "bg-warning-soft text-warning"
                      )}>
                        {row.sourceLabel}
                      </span>
                    </td>
                    <td className={td}>{row.sourceName || "-"}</td>
                    <td className={`${td} text-right font-stat font-semibold`}>
                      {row.quantityLabel}{row.unit ? ` ${row.unit}` : ""}
                    </td>
                    <td className={td}>
                      <Link href={`/dashboard/tickets/${row.ticketId}`} className="font-bold text-primary hover:underline">
                        {row.ticketNumber}
                      </Link>
                    </td>
                    <td className={td}>{row.customerName}</td>
                    <td className={`${td} font-stat`}>{row.recapDateLabel}</td>
                    <td className={td}>{row.status}</td>
                    <td className={`${td} font-stat`}>{row.notes || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-border md:hidden">
            {materialFinance.rows.map((row, index) => (
              <div
                key={`${row.ticketNumber}-${row.materialName}-${index}`}
                className="space-y-2 p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold text-foreground">
                    {row.materialName}
                  </p>
                  <span className="font-stat shrink-0 font-semibold text-foreground">
                    {row.quantityLabel}
                    {row.unit ? ` ${row.unit}` : ""}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      row.source === "GUDANG_KANTOR"
                        ? "bg-brand-soft text-primary"
                        : row.source === "PENGEMBALIAN"
                          ? "bg-success-soft text-success"
                          : "bg-warning-soft text-warning"
                    )}
                  >
                    {row.sourceLabel}
                  </span>
                  <span className="text-muted-foreground">
                    {row.sourceName || "-"}
                  </span>
                </div>
                <dl className="space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-muted-foreground">Tiket</dt>
                    <dd className="text-right">
                      <Link
                        href={`/dashboard/tickets/${row.ticketId}`}
                        className="font-bold text-primary hover:underline"
                      >
                        {row.ticketNumber}
                      </Link>
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-muted-foreground">
                      Pelanggan / Target
                    </dt>
                    <dd className="text-right text-foreground">
                      {row.customerName}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-muted-foreground">Tanggal</dt>
                    <dd className="font-stat text-right text-foreground">
                      {row.recapDateLabel}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-muted-foreground">Status</dt>
                    <dd className="text-right text-foreground">{row.status}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-muted-foreground">
                      SN / Catatan
                    </dt>
                    <dd className="font-stat text-right text-foreground">
                      {row.notes || "-"}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

const RECAP_STATUS_ITEMS = [
  { key: "DONE", label: "DONE", color: "var(--chart-4)" },
  { key: "MENUNGGU_VERIFIKASI", label: "Menunggu Verifikasi", color: "var(--chart-1)" },
  { key: "PROSES", label: "Proses", color: "var(--chart-5)" },
  { key: "PENDING", label: "Pending", color: "#A78BFA" },
  { key: "BARU", label: "Baru", color: "var(--chart-2)" },
  { key: "DITOLAK", label: "Verifikasi Ditolak", color: "var(--chart-3)" },
  { key: "DIBATALKAN", label: "Dibatalkan", color: "#94A3B8" },
];

function buildRecapBreakdowns(entries = []) {
  const resellerMap = new Map();
  const technicianMap = new Map();
  let technicianTickets = 0;

  for (const entry of entries) {
    const reseller = entryResellerLabel(entry);
    resellerMap.set(reseller, (resellerMap.get(reseller) || 0) + 1);

    const technicians = Array.isArray(entry.technicians)
      ? entry.technicians.filter(Boolean)
      : [];
    if (technicians.length === 0) {
      technicianMap.set("Belum diambil", (technicianMap.get("Belum diambil") || 0) + 1);
      technicianTickets += 1;
    } else {
      for (const name of technicians) {
        technicianMap.set(name, (technicianMap.get(name) || 0) + 1);
        technicianTickets += 1;
      }
    }
  }

  const toRows = (map, prefix) =>
    [...map.entries()]
      .map(([name, count]) => ({ key: `${prefix}:${name}`, name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));

  return {
    resellers: toRows(resellerMap, "reseller"),
    technicians: toRows(technicianMap, "technician"),
    technicianTickets,
  };
}

function RecapBody({ recap, isSubmission, materialFinance }) {
  const breakdowns = useMemo(
    () => buildRecapBreakdowns(recap.entries || []),
    [recap.entries]
  );

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        <StatCard
          title="Tiket Ditampilkan"
          value={recap.total}
          subtitle={`Tanggal ${recap.dateFrom} s/d ${recap.dateTo}`}
          icon={Ticket}
          tone="primary"
        />
        <StatCard title="DONE" value={recap.counts.DONE || 0} subtitle="Selesai pada periode ini" icon={Check} tone="sky" />
        <StatCard
          title="MENUNGGU VERIFIKASI"
          value={recap.counts.MENUNGGU_VERIFIKASI || 0}
          subtitle="Diajukan ke Helpdesk"
          icon={FileText}
          tone="sky"
        />
        <StatCard
          title="VERIFIKASI DITOLAK"
          value={recap.counts.DITOLAK || 0}
          subtitle="Verifikasi ditolak oleh Helpdesk"
          icon={XCircle}
          tone="warning"
        />
        <StatCard title="PROSES" value={recap.counts.PROSES || 0} subtitle="Sedang dikerjakan" icon={FileText} tone="warning" />
        <StatCard title="PENDING" value={recap.counts.PENDING || 0} subtitle="Dijeda / menunggu jadwal ulang" icon={FileText} tone="purple" />
        <StatCard title="BARU" value={recap.counts.BARU || 0} subtitle="Belum diambil teknisi" icon={FileText} tone="purple" />
        <StatCard
          title="DIBATALKAN"
          value={recap.counts.DIBATALKAN || 0}
          subtitle="Tiket dibatalkan"
          icon={XCircle}
          tone="warning"
        />
      </section>

      <section className="grid items-start gap-4 lg:grid-cols-3">
        <CompositionDonutCard
          title="Status Tiket"
          description="Komposisi status tiket yang ditampilkan pada rekap ini."
          items={RECAP_STATUS_ITEMS.map((item) => ({
            key: item.key,
            label: item.label,
            value: recap.counts[item.key] || 0,
            color: item.color,
          }))}
          total={recap.total}
          unit="tiket"
          ariaLabel="Grafik donat status tiket rekap"
        />
        <SimpleBarCard
          title="Tiket per Reseller"
          description="Jumlah tiket pada rekap ini berdasarkan reseller."
          items={breakdowns.resellers.map((row, index) => ({
            key: row.key,
            label: row.name,
            value: row.count,
            color: CHART_PALETTE[index % CHART_PALETTE.length],
          }))}
          total={recap.total}
          unit="tiket"
          maxItems={8}
        />
        <SimpleBarCard
          title="Beban Tiket per Teknisi"
          description="Jumlah penugasan tiket per teknisi pada rekap ini."
          items={breakdowns.technicians.map((row, index) => ({
            key: row.key,
            label: row.name,
            value: row.count,
            color: CHART_PALETTE[index % CHART_PALETTE.length],
          }))}
          total={breakdowns.technicianTickets}
          unit="tiket"
          maxItems={8}
        />
      </section>

      {isSubmission ? <MaterialFinanceSection materialFinance={materialFinance} /> : null}

      {!isSubmission && recap.materialSummary.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Total Material Ditampilkan</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {recap.materialSummary.map((m) => (
              <span key={`${m.sourceLabel}-${m.name}-${m.unit}`} className="rounded-full border border-border bg-muted/40 px-3 py-1 text-xs">
                {m.sourceLabel}: <strong>{m.name}</strong> {formatQuantity(m.quantity)} {m.unit}
              </span>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {recap.entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Tidak ada tiket {typeLabel(recap.type)} dengan filter ini pada rentang tanggal tersebut.
        </div>
      ) : (
        <div className="space-y-3">
          {recap.entries.map((entry) => (
            <article key={entry.id} className="rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-2">
                <span className="flex items-center gap-2">
                  <span className="text-xs font-bold">{entry.ticketNumber}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                    {entry.resellerLabel || entryResellerLabel(entry)}
                  </span>
                </span>
                <Link
                  href={`/dashboard/tickets/${entry.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Detail tiket <ExternalLink className="size-3.5" />
                </Link>
              </div>
              <pre className="whitespace-pre-wrap break-all px-4 py-3 font-sans text-xs leading-5 text-foreground">
                {entry.text}
              </pre>
            </article>
          ))}
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">
        {isSubmission
          ? "Isi di atas adalah snapshot saat rekap disubmit. NIK pelanggan tidak pernah disertakan."
          : "Tombol “Salin Teks” menghasilkan format yang sama dengan rekap grup. NIK pelanggan tidak pernah disertakan."}
      </p>
    </div>
  );
}
