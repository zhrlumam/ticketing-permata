"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarRange,
  ClipboardList,
  ExternalLink,
  History,
  Trash2,
  Users,
} from "lucide-react";
import { Pagination } from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "Asia/Jakarta",
});

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

// ::1 / 127.0.0.1 berarti request berasal dari perangkat yang sama
// dengan server (localhost saat development), bukan IP publik.
function formatIpAddress(value) {
  if (!value) return "-";
  const ip = String(value).trim();
  if (ip === "::1" || ip === "127.0.0.1" || ip === "::ffff:127.0.0.1") {
    return "Lokal (perangkat ini)";
  }
  return ip;
}

function actionBadgeVariant(action) {
  const normalized = String(action || "").toUpperCase();
  if (
    normalized.includes("DELETED") ||
    normalized.includes("SUSPICIOUS") ||
    normalized.includes("FAILED") ||
    normalized.includes("DENIED") ||
    normalized.includes("ERROR")
  ) {
    return "destructive";
  }
  if (
    normalized.includes("CREATED") ||
    normalized.includes("ADDED") ||
    normalized.includes("SUCCEEDED")
  ) {
    return "success";
  }
  if (
    normalized.includes("UPDATED") ||
    normalized.includes("CORRECTED") ||
    normalized.includes("MUTATED")
  ) {
    return "warning";
  }
  return "secondary";
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function formatDiffValue(value) {
  if (value === undefined) return "-";
  if (value === null) return "(kosong)";
  if (typeof value === "object") {
    const text = JSON.stringify(value, null, 2);
    return text.length > 400 ? `${text.slice(0, 400)}…` : text;
  }
  return String(value);
}

function shortEntityId(entityId) {
  if (!entityId) return "-";
  return entityId.length > 12 ? `${entityId.slice(0, 8)}…` : entityId;
}

const selectClass =
  "h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15";
const inputClass =
  "h-10 w-full rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15";

export function AuditLogsClient({ data, filterOptions, canDeleteAuditLogs = false }) {
  const router = useRouter();
  const { items, pagination, summary, filters } = data;
  const [selectedLog, setSelectedLog] = useState(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteFrom, setDeleteFrom] = useState(filters.from || "");
  const [deleteTo, setDeleteTo] = useState(filters.to || "");
  const [countState, setCountState] = useState({ key: "", count: null });
  const [counting, setCounting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [notice, setNotice] = useState(null);

  const deleteRangeValid =
    Boolean(deleteFrom && deleteTo) && deleteFrom <= deleteTo;
  const deleteRangeKey = `${deleteFrom}|${deleteTo}`;
  const deleteCount = countState.key === deleteRangeKey ? countState.count : null;

  useEffect(() => {
    if (!deleteOpen) return;
    if (!deleteRangeValid) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCounting(true);
      try {
        const params = new URLSearchParams({
          from: deleteFrom,
          to: deleteTo,
          page: "1",
          limit: "1",
        });
        const response = await fetch(`/api/audit-logs?${params.toString()}`, {
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (response.ok && payload.success) {
          setCountState({ key: deleteRangeKey, count: payload.pagination?.total ?? 0 });
        }
      } catch {
        // Gagal menghitung: tombol hapus tetap nonaktif.
      } finally {
        setCounting(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [deleteOpen, deleteFrom, deleteTo, deleteRangeValid, deleteRangeKey]);

  async function handleDeleteByRange() {
    if (!deleteRangeValid) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const params = new URLSearchParams({ from: deleteFrom, to: deleteTo });
      const response = await fetch(`/api/audit-logs?${params.toString()}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.success === false) {
        setDeleteError(payload.message || "Gagal menghapus audit log.");
        return;
      }
      setDeleteOpen(false);
      setNotice({
        ok: true,
        text: payload.message || "Audit log berhasil dihapus.",
      });
      router.refresh();
    } catch {
      setDeleteError("Terjadi kesalahan jaringan saat menghapus audit log.");
    } finally {
      setDeleting(false);
    }
  }

  function buildPageHref(page) {
    const params = new URLSearchParams();
    if (pagination.limit) params.set("limit", String(pagination.limit));
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    if (filters.userId) params.set("userId", filters.userId);
    if (filters.entity) params.set("entity", filters.entity);
    if (filters.action) params.set("action", filters.action);
    if (filters.search) params.set("search", filters.search);
    params.set("page", String(page));
    return `/dashboard/audit-log?${params.toString()}`;
  }

  const diffKeys =
    isPlainObject(selectedLog?.oldData) ||
    isPlainObject(selectedLog?.newData)
      ? [
          ...new Set([
            ...Object.keys(isPlainObject(selectedLog.oldData) ? selectedLog.oldData : {}),
            ...Object.keys(isPlainObject(selectedLog.newData) ? selectedLog.newData : {}),
          ]),
        ].sort()
      : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Sistem"
        title="Audit Log Sistem"
        description="Riwayat aktivitas administratif sistem: siapa melakukan apa, kapan, dan perubahan apa yang terjadi."
        actions={
          canDeleteAuditLogs ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setDeleteError("");
                setDeleteOpen(true);
              }}
            >
              <CalendarRange className="size-4" />
              Hapus per Tanggal
            </Button>
          ) : null
        }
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

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Log"
          value={summary.total}
          subtitle="Sesuai filter aktif"
          icon={ClipboardList}
          tone="primary"
        />
        <StatCard
          title="Hari Ini"
          value={summary.today}
          subtitle="Aktivitas hari ini (WIB)"
          icon={History}
          tone="sky"
        />
        <StatCard
          title="Penghapusan"
          value={summary.deleted}
          subtitle="Aksi penghapusan data"
          icon={Trash2}
          tone="purple"
        />
        <StatCard
          title="Pelaku Terlibat"
          value={summary.actors}
          subtitle="Pengguna unik pada filter"
          icon={Users}
          tone="warning"
        />
      </section>

      <Card className="overflow-hidden">
        <form
          method="get"
          action="/dashboard/audit-log"
          className="flex flex-col gap-3 border-b border-border bg-muted/20 p-4 sm:p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="audit-from" className="block text-[11px] font-semibold text-foreground">
                Dari Tanggal
              </label>
              <input
                id="audit-from"
                type="date"
                name="from"
                defaultValue={filters.from || ""}
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="audit-to" className="block text-[11px] font-semibold text-foreground">
                Sampai Tanggal
              </label>
              <input
                id="audit-to"
                type="date"
                name="to"
                defaultValue={filters.to || ""}
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="audit-user" className="block text-[11px] font-semibold text-foreground">
                Pelaku
              </label>
              <select
                id="audit-user"
                name="userId"
                defaultValue={filters.userId || ""}
                className={selectClass}
              >
                <option value="">Semua Pelaku</option>
                {filterOptions.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                    {user.roleName ? ` (${user.roleName})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="audit-entity" className="block text-[11px] font-semibold text-foreground">
                Jenis Objek
              </label>
              <select
                id="audit-entity"
                name="entity"
                defaultValue={filters.entity || ""}
                className={selectClass}
              >
                <option value="">Semua Objek</option>
                {filterOptions.entities.map((entity) => (
                  <option key={entity.value} value={entity.value}>
                    {entity.label} ({entity.count})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="audit-action" className="block text-[11px] font-semibold text-foreground">
                Aksi
              </label>
              <select
                id="audit-action"
                name="action"
                defaultValue={filters.action || ""}
                className={selectClass}
              >
                <option value="">Semua Aksi</option>
                {filterOptions.actions.map((action) => (
                  <option key={action.value} value={action.value}>
                    {action.label} ({action.count})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="audit-limit" className="block text-[11px] font-semibold text-foreground">
                Show entries
              </label>
              <select
                id="audit-limit"
                name="limit"
                defaultValue={String(pagination.limit || 15)}
                aria-label="Jumlah data per halaman"
                className={selectClass}
              >
                {[10, 15, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size} entries
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="audit-search" className="block text-[11px] font-semibold text-foreground">
                Pencarian
              </label>
              <input
                id="audit-search"
                type="text"
                name="search"
                defaultValue={filters.search || ""}
                placeholder="Kode aksi, ID objek, nama/email pelaku..."
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" className="flex-1 justify-center sm:flex-none">
              Terapkan Filter
            </Button>
            <Link
              href="/dashboard/audit-log"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "flex-1 justify-center sm:flex-none"
              )}
            >
              Reset
            </Link>
          </div>
        </form>

        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b border-border">
          <CardTitle>Daftar Aktivitas</CardTitle>
          <Badge variant="outline">{pagination.total} log</Badge>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {items.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="Tidak ada audit log"
              description="Tidak ada aktivitas yang sesuai dengan filter yang dipilih."
              className="py-12"
            />
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Waktu (WIB)</TableHead>
                      <TableHead>Pelaku</TableHead>
                      <TableHead>Aksi</TableHead>
                      <TableHead>Objek</TableHead>
                      <TableHead>IP</TableHead>
                      <TableHead className="text-right">Detail</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatDateTime(log.createdAt)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-medium text-foreground">
                            {log.actor?.name || "Sistem"}
                          </p>
                          {log.actor?.roleName ? (
                            <p className="text-muted-foreground">
                              {log.actor.roleName}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge variant={actionBadgeVariant(log.action)}>
                            {log.actionLabel}
                          </Badge>
                          <p className="mt-1 font-stat text-[10px] text-muted-foreground">
                            {log.action}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-medium text-foreground">{log.entity}</p>
                          {log.entityUrl ? (
                            <Link
                              href={log.entityUrl}
                              className="inline-flex items-center gap-1 font-stat text-[11px] text-primary hover:underline"
                            >
                              {shortEntityId(log.entityId)}
                              <ExternalLink className="size-3" />
                            </Link>
                          ) : (
                            <p className="font-stat text-[11px] text-muted-foreground">
                              {shortEntityId(log.entityId)}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="font-stat text-xs text-muted-foreground">
                          {formatIpAddress(log.ipAddress)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setSelectedLog(log)}
                          >
                            Perubahan
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y divide-border md:hidden">
                {items.map((log) => (
                  <div key={log.id} className="space-y-2 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={actionBadgeVariant(log.action)}>
                        {log.actionLabel}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-foreground">
                      <span className="font-medium">
                        {log.actor?.name || "Sistem"}
                      </span>{" "}
                      · {log.entity}
                      {log.entityUrl ? (
                        <>
                          {" · "}
                          <Link
                            href={log.entityUrl}
                            className="font-stat font-semibold text-primary hover:underline"
                          >
                            {shortEntityId(log.entityId)}
                          </Link>
                        </>
                      ) : log.entityId ? (
                        <span className="font-stat text-muted-foreground">
                          {" · "}
                          {shortEntityId(log.entityId)}
                        </span>
                      ) : null}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-stat text-[11px] text-muted-foreground">
                        {formatIpAddress(log.ipAddress)}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setSelectedLog(log)}
                      >
                        Perubahan
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="border-t border-border px-4 py-3 sm:px-5">
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              currentCount={items.length}
              itemLabel="log"
              onPageChange={(page) => {
                router.push(buildPageHref(page));
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent maxWidth="max-w-2xl">
          {selectedLog ? (
            <>
              <DialogHeader>
                <DialogTitle>{selectedLog.actionLabel}</DialogTitle>
                <DialogDescription>
                  <span className="font-stat">{selectedLog.action}</span> ·{" "}
                  {formatDateTime(selectedLog.createdAt)} WIB
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-xs">
                <dl className="grid gap-3 rounded-xl border border-border bg-muted/20 p-3.5 sm:grid-cols-2">
                  <div>
                    <dt className="font-medium uppercase tracking-wide text-muted-foreground">Pelaku</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {selectedLog.actor?.name || "Sistem"}
                      {selectedLog.actor?.roleName
                        ? ` (${selectedLog.actor.roleName})`
                        : ""}
                    </dd>
                    {selectedLog.actor?.email ? (
                      <dd className="text-muted-foreground">{selectedLog.actor.email}</dd>
                    ) : null}
                  </div>
                  <div>
                    <dt className="font-medium uppercase tracking-wide text-muted-foreground">Objek</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {selectedLog.entity}
                      {selectedLog.entityId ? (
                        selectedLog.entityUrl ? (
                          <>
                            {" · "}
                            <Link
                              href={selectedLog.entityUrl}
                              className="font-stat text-primary hover:underline"
                            >
                              {selectedLog.entityId}
                            </Link>
                          </>
                        ) : (
                          <span className="font-stat"> · {selectedLog.entityId}</span>
                        )
                      ) : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium uppercase tracking-wide text-muted-foreground">Alamat IP</dt>
                    <dd className="mt-0.5 font-stat text-foreground">
                      {formatIpAddress(selectedLog.ipAddress)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-medium uppercase tracking-wide text-muted-foreground">User Agent</dt>
                    <dd className="mt-0.5 break-all text-foreground">
                      {selectedLog.userAgent || "-"}
                    </dd>
                  </div>
                </dl>

                {diffKeys.length > 0 ? (
                  <div className="max-w-full overflow-x-auto rounded-xl border border-border">
                    <table className="w-full min-w-[420px] text-left">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
                          <th className="px-3 py-2 font-semibold">Field</th>
                          <th className="px-3 py-2 font-semibold">Sebelum</th>
                          <th className="px-3 py-2 font-semibold">Sesudah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {diffKeys.map((key) => {
                          const before = isPlainObject(selectedLog.oldData)
                            ? selectedLog.oldData[key]
                            : undefined;
                          const after = isPlainObject(selectedLog.newData)
                            ? selectedLog.newData[key]
                            : undefined;
                          const changed =
                            JSON.stringify(before) !== JSON.stringify(after);
                          return (
                            <tr
                              key={key}
                              className={cn(
                                "border-b border-border/60 last:border-b-0",
                                changed && "bg-warning-soft/50"
                              )}
                            >
                              <td className="break-all px-3 py-2 align-top font-stat font-medium text-foreground">
                                {key}
                              </td>
                              <td className="break-words px-3 py-2 align-top text-muted-foreground">
                                {formatDiffValue(before)}
                              </td>
                              <td className="break-words px-3 py-2 align-top font-medium text-foreground">
                                {formatDiffValue(after)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border p-3">
                      <p className="mb-1.5 font-semibold text-foreground">
                        Sebelum{" "}
                        {!selectedLog.oldData ? (
                          <Badge variant="outline" className="ml-1 text-[10px]">Data baru</Badge>
                        ) : null}
                      </p>
                      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-stat text-[11px] text-muted-foreground">
                        {selectedLog.oldData
                          ? formatDiffValue(selectedLog.oldData)
                          : "-"}
                      </pre>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <p className="mb-1.5 font-semibold text-foreground">
                        Sesudah{" "}
                        {!selectedLog.newData ? (
                          <Badge variant="destructive" className="ml-1 text-[10px]">Dihapus</Badge>
                        ) : null}
                      </p>
                      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-stat text-[11px] text-foreground">
                        {selectedLog.newData
                          ? formatDiffValue(selectedLog.newData)
                          : "-"}
                      </pre>
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 justify-center sm:flex-none"
                  onClick={() => setSelectedLog(null)}
                >
                  Tutup
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteOpen(false);
            setDeleteError("");
          }
        }}
      >
        <DialogContent maxWidth="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="size-5 text-danger" />
              Hapus Audit Log per Tanggal
            </DialogTitle>
            <DialogDescription>
              Semua audit log pada rentang tanggal berikut akan dihapus
              permanen agar log tidak menumpuk.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="audit-delete-from" className="block text-[11px] font-semibold">
                Dari Tanggal
              </label>
              <input
                id="audit-delete-from"
                type="date"
                value={deleteFrom}
                onChange={(e) => setDeleteFrom(e.target.value)}
                disabled={deleting}
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="audit-delete-to" className="block text-[11px] font-semibold">
                Sampai Tanggal
              </label>
              <input
                id="audit-delete-to"
                type="date"
                value={deleteTo}
                onChange={(e) => setDeleteTo(e.target.value)}
                disabled={deleting}
                className={inputClass}
              />
            </div>
          </div>

          {deleteFrom && deleteTo && deleteFrom > deleteTo ? (
            <p role="alert" className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs text-danger">
              Tanggal mulai tidak boleh setelah tanggal akhir.
            </p>
          ) : null}

          <p className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
            {counting
              ? "Menghitung audit log pada rentang tersebut..."
              : deleteCount === null
                ? "Pilih rentang tanggal untuk melihat jumlah audit log yang akan dihapus."
                : deleteCount === 0
                  ? "Tidak ada audit log pada rentang tanggal tersebut."
                  : `Akan menghapus ${deleteCount.toLocaleString("id-ID")} audit log pada rentang ini. Tindakan ini permanen dan tidak dapat dibatalkan.`}
          </p>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Penghapusan ini sendiri akan tercatat sebagai satu baris baru di
            audit log agar pembersihan tetap dapat ditelusuri.
          </p>

          {deleteError ? (
            <p role="alert" className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs text-danger">
              {deleteError}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteOpen(false);
                setDeleteError("");
              }}
              disabled={deleting}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteByRange}
              disabled={
                deleting || counting || !deleteRangeValid || !deleteCount
              }
            >
              <Trash2 className="size-4" />
              {deleting ? "Menghapus..." : "Ya, Hapus Log"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
