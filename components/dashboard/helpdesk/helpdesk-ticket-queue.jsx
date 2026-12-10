"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Inbox, RefreshCw } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import {
  TICKET_TYPE_FORM_ORDER,
  TICKET_TYPE_LABELS,
} from "@/lib/ticket-constants";
import { cn } from "@/lib/utils";

const SORT_OPTIONS = [
  { value: "oldest", label: "Paling Lama" },
  { value: "newest", label: "Paling Baru" },
  { value: "type", label: "Jenis Tiket" },
];

function AgingBadge({ ticket }) {
  if (ticket.agingLevel === "critical") {
    return (
      <Badge variant="destructive">
        Kritis · {ticket.waitingLabel}
      </Badge>
    );
  }
  if (ticket.agingLevel === "warning") {
    return (
      <Badge variant="warning">
        Perlu perhatian · {ticket.waitingLabel}
      </Badge>
    );
  }
  return <Badge variant="muted">Menunggu {ticket.waitingLabel}</Badge>;
}

export function HelpdeskTicketQueue({ tickets, queueByType = {}, summary }) {
  const router = useRouter();
  const toast = useToast();
  const [typeFilter, setTypeFilter] = useState("all");
  const [sort, setSort] = useState("oldest");
  const [takeTarget, setTakeTarget] = useState(null);
  const [takeLoading, setTakeLoading] = useState(false);
  const [takeError, setTakeError] = useState("");
  const [isRefreshing, startRefresh] = useTransition();

  const totalQueue = Object.values(queueByType).reduce(
    (total, value) => total + Number(value || 0),
    0
  );

  const filteredTickets = useMemo(() => {
    const list = tickets.filter(
      (ticket) => typeFilter === "all" || ticket.type === typeFilter
    );

    return [...list].sort((a, b) => {
      if (sort === "newest") {
        return new Date(b.createdAt) - new Date(a.createdAt);
      }
      if (sort === "type") {
        const typeCompare = a.typeLabel.localeCompare(b.typeLabel);
        if (typeCompare !== 0) return typeCompare;
      }
      return new Date(a.createdAt) - new Date(b.createdAt);
    });
  }, [tickets, typeFilter, sort]);

  const visibleTickets = filteredTickets.slice(0, 10);

  async function handleTake() {
    if (!takeTarget) return;

    setTakeLoading(true);
    setTakeError("");

    try {
      const response = await fetch(`/api/tickets/${takeTarget.id}/take`, {
        method: "POST",
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setTakeError(payload.message || "Gagal mengambil tiket.");
        if (response.status === 409) {
          startRefresh(() => router.refresh());
        }
        return;
      }

      toast.success(`Tiket ${takeTarget.ticketNumber} berhasil diambil.`);
      setTakeTarget(null);
      router.push(`/dashboard/tickets/${takeTarget.id}`);
    } catch {
      setTakeError("Terjadi kesalahan saat mengambil tiket.");
    } finally {
      setTakeLoading(false);
    }
  }

  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <CardTitle>Antrian Tiket Baru</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Tiket BARU yang belum diambil teknisi.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 sm:hidden">
                <Badge variant="info">{summary.queue} antrian</Badge>
                <Badge variant="warning">
                  {summary.attention} perlu perhatian
                </Badge>
                <Badge variant="secondary">
                  {summary.active} diproses
                </Badge>
                <Badge variant="success">
                  {summary.doneToday} selesai hari ini
                </Badge>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="info" className="hidden sm:inline-flex">
                {totalQueue} antrian
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => startRefresh(() => router.refresh())}
                disabled={isRefreshing}
                title="Muat ulang antrian"
                aria-label="Muat ulang antrian"
              >
                <RefreshCw
                  className={cn("size-3.5", isRefreshing && "animate-spin")}
                />
              </Button>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex w-full min-w-0 gap-1.5 overflow-x-auto pb-1 sm:w-auto sm:flex-1">
              <button
                type="button"
                onClick={() => setTypeFilter("all")}
                className={cn(
                  "shrink-0 cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
                  typeFilter === "all"
                    ? "border-primary bg-brand-soft text-primary"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40"
                )}
              >
                Semua ({totalQueue})
              </button>
              {TICKET_TYPE_FORM_ORDER.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  className={cn(
                    "shrink-0 cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
                    typeFilter === type
                      ? "border-primary bg-brand-soft text-primary"
                      : "border-border bg-card text-muted-foreground hover:border-primary/40"
                  )}
                >
                  {TICKET_TYPE_LABELS[type]} ({queueByType[type] || 0})
                </button>
              ))}
            </div>

            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Urutkan antrian tiket"
              className="h-8 shrink-0 cursor-pointer rounded-lg border border-input bg-card px-2.5 text-[11px] font-medium text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0 sm:p-0">
          {tickets.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="Antrian kosong"
              description="Semua tiket BARU sudah diambil teknisi."
              className="py-10"
            />
          ) : visibleTickets.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="Tidak ada tiket jenis ini"
              description="Ubah filter jenis tiket untuk melihat antrian lain."
              className="py-10"
            />
          ) : (
            <ul className="divide-y divide-border">
              {visibleTickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex min-w-0 flex-wrap items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/dashboard/tickets/${ticket.id}`}
                        className="font-stat text-xs font-semibold text-primary hover:underline"
                      >
                        {ticket.ticketNumber}
                      </Link>
                      <Badge variant="secondary">{ticket.typeLabel}</Badge>
                      {ticket.isTechnicianTermination ? (
                        <Badge variant="warm">Terminasi Teknisi</Badge>
                      ) : null}
                    </div>

                    <p className="mt-1 truncate text-sm font-medium text-foreground">
                      {ticket.customerName}
                    </p>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <AgingBadge ticket={ticket} />
                      {ticket.areaLabel ? (
                        <span className="min-w-0 max-w-full truncate">
                          {ticket.areaLabel}
                        </span>
                      ) : null}
                      {ticket.isTechnicianTermination &&
                      ticket.createdByName ? (
                        <span className="min-w-0 max-w-full truncate">
                          Dibuat oleh {ticket.createdByName}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      href={`/dashboard/tickets/${ticket.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" })
                      )}
                    >
                      Detail
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setTakeError("");
                        setTakeTarget(ticket);
                      }}
                    >
                      Ambil Tiket
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {filteredTickets.length > visibleTickets.length ? (
            <div className="border-t border-border px-4 py-2.5 text-center sm:px-5">
              <Link
                href="/dashboard/tickets"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Lihat semua antrian tiket
              </Link>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(takeTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setTakeTarget(null);
            setTakeError("");
          }
        }}
        title="Ambil Tiket Ini?"
        description={
          takeTarget
            ? `${takeTarget.ticketNumber} · ${takeTarget.customerName}. Tiket akan berstatus PROSES dan tercatat atas nama Anda.`
            : ""
        }
        confirmLabel="Ya, Ambil Tiket"
        variant="warning"
        loading={takeLoading}
        errorMessage={takeError}
        onConfirm={handleTake}
      />
    </>
  );
}
