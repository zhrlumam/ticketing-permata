"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  ClipboardList,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Settings,
  Ticket,
  Trash2,
  Wifi,
  Wrench,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { TicketCreateForm } from "@/components/tickets/ticket-create-form";
import {
  EntriesSelector,
  FilterDropdown,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  TICKET_STATUS_OPTIONS,
  TICKET_TYPE_FORM_ORDER,
  TICKET_TYPE_LABELS,
  TICKET_TYPE_OPTIONS,
} from "@/lib/ticket-constants";
import { cn } from "@/lib/utils";

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const EMPTY_SUMMARY = {
  total: 0,
  baru: 0,
  proses: 0,
  pending: 0,
  menungguVerifikasi: 0,
  ditolak: 0,
  done: 0,
  dibatalkan: 0,
};

const TYPE_CARD_META = {
  INSTALASI: {
    icon: Wifi,
    description: "Pemasangan layanan baru",
  },
  MAINTENANCE: {
    icon: Wrench,
    description: "Perbaikan dan pengecekan",
  },
  PEMELIHARAAN: {
    icon: Settings,
    description: "Perawatan & pemeriksaan infrastruktur",
  },
  LAPORAN_KHUSUS: {
    icon: ClipboardList,
    description: "Laporan pekerjaan khusus",
  },
  TERMINASI: {
    icon: Power,
    description: "Pembukaan jalur / pekerjaan ODP",
  },
};

function normalizeSummary(summary) {
  const total = Number(summary?.total);
  const baru = Number(summary?.baru);
  const proses = Number(summary?.proses);
  const pending = Number(summary?.pending);
  const menungguVerifikasi = Number(summary?.menungguVerifikasi);
  const done = Number(summary?.done);
  const ditolak = Number(summary?.ditolak);
  const dibatalkan = Number(summary?.dibatalkan);

  return {
    total: Number.isFinite(total) ? total : 0,
    baru: Number.isFinite(baru) ? baru : 0,
    proses: Number.isFinite(proses) ? proses : 0,
    pending: Number.isFinite(pending) ? pending : 0,
    menungguVerifikasi: Number.isFinite(menungguVerifikasi)
      ? menungguVerifikasi
      : 0,
    ditolak: Number.isFinite(ditolak) ? ditolak : 0,
    done: Number.isFinite(done) ? done : 0,
    dibatalkan: Number.isFinite(dibatalkan) ? dibatalkan : 0,
  };
}

function normalizeTypeSummary(typeSummary) {
  const result = {};
  for (const ticketType of TICKET_TYPE_FORM_ORDER) {
    result[ticketType] = normalizeSummary(typeSummary?.[ticketType]);
  }
  return result;
}

function formatDate(value) {
  if (!value) return "-";
  return DATE_FORMATTER.format(new Date(value));
}

function SummaryCell({ label, value, tone }) {
  const numericValue = Number(value);
  const displayValue = Number.isFinite(numericValue) ? numericValue : 0;

  return (
    <div className="p-3.5 sm:p-4">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          "font-stat mt-0.5 text-xl font-semibold tracking-tight",
          tone
        )}
      >
        {displayValue}
      </p>
    </div>
  );
}

export function TicketsClient({
  initialData,
  initialScope,
  initialStatus = "all",
  periodOptions = [],
  formOptions = null,
  materialOptions = null,
  canUseMaterial = false,
  canViewAll,
  canCreate,
  creatableTypes = [],
  canTake,
  canEdit,
  canCorrectClosed = false,
  currentUserId,
  currentUserName = "",
  isTechnician,
}) {
  const toast = useToast();
  const [tickets, setTickets] = useState(initialData.items);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [summary, setSummary] = useState(() =>
    normalizeSummary(initialData.summary ?? EMPTY_SUMMARY)
  );
  const [typeSummary, setTypeSummary] = useState(() =>
    normalizeTypeSummary(initialData.typeSummary)
  );

  const [scope, setScope] = useState(initialScope);
  const [type, setType] = useState("all");
  const [status, setStatus] = useState(initialStatus);
  const [period, setPeriod] = useState("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialData.pagination?.limit ?? 10);
  const [sortBy, setSortBy] = useState("ticketDate");
  const [sortOrder, setSortOrder] = useState("desc");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [createType, setCreateType] = useState(null);

  // Sinkronkan data dari server (mis. setelah revalidatePath) agar
  // perubahan status tiket (mis. PROSES -> DITOLAK) langsung tampil.
  // Pola React "adjust state when a prop changes": setState hanya
  // dipanggil saat initialData berubah, tanpa useEffect.
  const [lastInitialData, setLastInitialData] = useState(initialData);
  if (lastInitialData !== initialData) {
    setLastInitialData(initialData);
    setTickets(initialData.items);
    setPagination(initialData.pagination);
    setSummary(() => normalizeSummary(initialData.summary ?? EMPTY_SUMMARY));
    setTypeSummary(() => normalizeTypeSummary(initialData.typeSummary));
  }

  const isFirstRender = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage((prev) => (prev === 1 ? prev : 1));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchTickets = useCallback(
    async ({
      targetPage,
      targetSearch,
      targetType,
      targetStatus,
      targetScope,
      targetPeriod,
      targetSortBy,
      targetSortOrder,
      targetLimit = limit,
      signal,
    } = {}) => {
      const requestId = ++requestIdRef.current;
      setLoading(true);
      setErrorMessage("");

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit),
          type: targetType,
          status: targetStatus,
          scope: targetScope,
          period: targetPeriod,
          sortBy: targetSortBy || "ticketDate",
          sortOrder: targetSortOrder || "desc",
        });
        if (targetSearch) {
          params.set("search", targetSearch);
        }

        const response = await fetch(`/api/tickets?${params.toString()}`, {
          signal,
          cache: "no-store",
        });
        const payload = await response.json();

        if (requestId !== requestIdRef.current) return;

        if (!response.ok || !payload.success) {
          setErrorMessage(payload.message || "Gagal memuat daftar tiket.");
          return;
        }

        setTickets(payload.items);
        setPagination(payload.pagination);
        setSummary(normalizeSummary(payload.summary ?? EMPTY_SUMMARY));
        setTypeSummary(normalizeTypeSummary(payload.typeSummary));
      } catch (err) {
        if (err.name === "AbortError") return;
        if (requestId !== requestIdRef.current) return;
        setErrorMessage("Terjadi kesalahan saat mengambil data tiket.");
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [limit]
  );

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    fetchTickets({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetType: type,
      targetStatus: status,
      targetScope: scope,
      targetPeriod: period,
      targetSortBy: sortBy,
      targetSortOrder: sortOrder,
      targetLimit: limit,
      signal: controller.signal,
    });

    return () => controller.abort();
  }, [page, debouncedSearch, type, status, scope, period, sortBy, sortOrder, limit, fetchTickets]);

  function handleSort(column) {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder(column === "ticketDate" ? "desc" : "asc");
    }
    setPage(1);
  }

  function handleResetFilters() {
    setSearch("");
    setDebouncedSearch("");
    setType("all");
    setStatus("all");
    setPeriod("all");
    setScope(initialScope);
    setPage(1);
  }

  const typeOptions = [
    { value: "all", label: "Semua Jenis" },
    ...TICKET_TYPE_OPTIONS,
  ];
  const statusOptions = [
    { value: "all", label: "Semua Status" },
    ...TICKET_STATUS_OPTIONS,
  ];
  const scopeOptions = canViewAll
    ? [
        { value: "all", label: "Semua Tiket" },
        ...(canTake ? [{ value: "mine", label: "Tiket Saya" }] : []),
      ]
    : [{ value: "mine", label: "Tiket Saya" }];
  const periodSelectOptions = [
    { value: "all", label: "Semua Periode" },
    ...periodOptions,
  ];

  function canEditRow(ticket) {
    if (isTechnician) return false;
    if (!canEdit) return false;
    if (ticket.status === "MENUNGGU_VERIFIKASI") return false;
    if (ticket.status === "PENDING") return false;
    if (ticket.status === "DIBATALKAN") return false;
    if (ticket.status === "DONE") return canCorrectClosed;
    return canViewAll;
  }

  function canDeleteRow(ticket) {
    return (
      canEdit &&
      canViewAll &&
      ticket.status !== "DONE" &&
      ticket.status !== "MENUNGGU_VERIFIKASI" &&
      ticket.status !== "DIBATALKAN"
    );
  }

  function canCreateType(ticketType) {
    if (!canCreate) return false;
    return creatableTypes.includes(ticketType);
  }

  const visibleTypeCards = isTechnician
    ? TICKET_TYPE_FORM_ORDER.filter((ticketType) =>
        creatableTypes.includes(ticketType)
      )
    : TICKET_TYPE_FORM_ORDER;

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    type !== "all" ||
    status !== "all" ||
    period !== "all" ||
    scope !== initialScope;

  const paginationNode = (
    <Pagination
      page={pagination.page}
      totalPages={pagination.totalPages}
      totalItems={pagination.total}
      currentCount={tickets.length}
      limit={pagination.limit ?? limit}
      itemLabel="tiket"
      loading={loading}
      onPageChange={setPage}
    />
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Operasional"
        title="Manajemen Tiket"
        description={
          canViewAll
            ? "Pantau seluruh tiket operasional, petugas pelaksana, dan progres pekerjaan."
            : "Pantau dan lanjutkan tiket yang ditugaskan kepada Anda."
        }
      />

      <section
        aria-label="Ringkasan tiket"
        className="surface-card grid grid-cols-2 divide-x divide-y divide-border overflow-hidden sm:grid-cols-4 lg:grid-cols-8 lg:divide-y-0"
      >
        <SummaryCell label="Total" value={summary.total} tone="text-foreground" />
        <SummaryCell label="Baru" value={summary.baru} tone="text-info" />
        <SummaryCell label="Proses" value={summary.proses} tone="text-warning" />
        <SummaryCell label="Pending" value={summary.pending} tone="text-purple" />
        <SummaryCell
          label="Menunggu Verifikasi"
          value={summary.menungguVerifikasi}
          tone="text-purple"
        />
        <SummaryCell
          label="Verifikasi Ditolak"
          value={summary.ditolak}
          tone="text-danger"
        />
        <SummaryCell label="Selesai" value={summary.done} tone="text-success" />
        <SummaryCell
          label="Dibatalkan"
          value={summary.dibatalkan}
          tone="text-danger"
        />
      </section>

      {visibleTypeCards.length > 0 ? (
      <section
        aria-label="Jenis tiket"
        className={cn(
          "grid gap-3 sm:grid-cols-2",
          visibleTypeCards.length === 3
            ? "lg:grid-cols-3"
            : visibleTypeCards.length === 5
              ? "lg:grid-cols-3 xl:grid-cols-5"
              : "xl:grid-cols-4"
        )}
      >
        {visibleTypeCards.map((ticketType) => {
          const meta = TYPE_CARD_META[ticketType];
          const Icon = meta.icon;
          const counts = typeSummary[ticketType] || EMPTY_SUMMARY;

          return (
            <div
              key={ticketType}
              className="surface-card relative flex h-full flex-col overflow-hidden p-3.5"
            >
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-primary/70 via-purple/50 to-transparent"
              />
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
                    <Icon className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {TICKET_TYPE_LABELS[ticketType]}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {meta.description}
                    </p>
                  </div>
                </div>

                {canCreateType(ticketType) ? (
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => setCreateType(ticketType)}
                    aria-label={`Tambah tiket ${TICKET_TYPE_LABELS[ticketType]}`}
                    className="bg-linear-to-r from-primary to-purple text-primary-foreground shadow-sm hover:from-brand-hover hover:to-purple"
                  >
                    <Plus className="size-3.5" />
                    Tambah
                  </Button>
                ) : null}
              </div>

              <div className="mt-auto pt-3">
                <div className="grid grid-cols-3 gap-x-2 gap-y-2.5 rounded-lg bg-muted/40 px-2.5 py-2.5">
                {[
                  ["Total", counts.total, "text-foreground"],
                  ["Pending", counts.pending, "text-purple"],
                  ["Proses", counts.proses, "text-warning"],
                  ["Selesai", counts.done, "text-success"],
                  ["Ditolak", counts.ditolak, "text-danger"],
                  ["Dibatalkan", counts.dibatalkan, "text-danger"],
                ].map(([label, value, tone]) => (
                  <div key={label} className="min-w-0 text-center">
                    <p
                      className={cn(
                        "font-stat text-base font-semibold leading-tight",
                        tone
                      )}
                    >
                      {value}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      {label}
                    </p>
                  </div>
                ))}
                </div>
              </div>
            </div>
          );
        })}
      </section>
      ) : null}

      <div className="surface-card p-3 sm:p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <EntriesSelector
            value={limit}
            disabled={loading}
            options={[
              { value: "10", label: "10" },
              { value: "20", label: "20" },
              { value: "40", label: "40" },
              { value: "50", label: "50" },
            ]}
            onChange={(value) => {
              setLimit(value);
              setPage(1);
            }}
          />
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <SearchInput
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
            onClear={() => {
              setSearch("");
            }}
            placeholder="Cari nomor tiket, pelanggan, objek, atau lokasi..."
            className="sm:col-span-2 lg:col-span-1"
          />

          {scopeOptions.length > 1 ? (
            <FilterDropdown
              value={scope}
              onChange={(event) => {
                setScope(event.target.value);
                setPage(1);
              }}
              options={scopeOptions}
              ariaLabel="Filter cakupan tiket"
            />
          ) : null}

          <FilterDropdown
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
            options={typeOptions}
            ariaLabel="Filter jenis tiket"
          />

          <FilterDropdown
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            options={statusOptions}
            ariaLabel="Filter status tiket"
          />

          <FilterDropdown
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value);
              setPage(1);
            }}
            options={periodSelectOptions}
            ariaLabel="Filter periode tiket"
          />
        </div>

        {hasActiveFilters ? (
          <div className="mt-2.5 flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
            >
              <RefreshCw className="size-3.5" />
              Reset Filter
            </Button>
          </div>
        ) : null}
      </div>

      {errorMessage ? (
        <Card>
          <ErrorState
            message={errorMessage}
            onRetry={() =>
              fetchTickets({
                targetPage: page,
                targetSearch: debouncedSearch,
                targetType: type,
                targetStatus: status,
                targetScope: scope,
                targetPeriod: period,
                targetSortBy: sortBy,
                targetSortOrder: sortOrder,
                targetLimit: limit,
              })
            }
          />
        </Card>
      ) : loading && tickets.length === 0 ? (
        <Card>
          <LoadingState message="Memuat tiket..." />
        </Card>
      ) : tickets.length === 0 ? (
        <Card>
          <EmptyState
            icon={Ticket}
            title={
              canViewAll
                ? "Belum ada tiket"
                : "Belum ada tiket ditugaskan"
            }
            description={
              canViewAll
                ? "Tiket yang diterbitkan akan tampil di sini."
                : "Tiket yang ditugaskan kepada Anda akan tampil di sini."
            }
          />
        </Card>
      ) : (
        <div
          className={cn("space-y-3 transition-opacity", loading && "opacity-60")}
          aria-busy={loading}
        >
          <div className="space-y-2.5 md:hidden">
            {tickets.map((ticket) => (
              <Card key={ticket.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-stat text-xs font-semibold text-primary">
                      {ticket.ticketNumber}
                    </p>
                    <p className="text-[10px] font-medium text-muted-foreground">
                      {ticket.periodLabel}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                      {ticket.customerName}
                    </p>
                  </div>
                  <StatusBadge status={ticket.status} />
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <Badge variant="secondary">{ticket.typeLabel}</Badge>
                  {ticket.hasHandover ? (
                    <Badge variant="warning" className="text-[10px]">
                      HANDOVER
                    </Badge>
                  ) : null}
                  {ticket.serviceSummary ? (
                    <span className="truncate font-medium text-foreground">
                      {ticket.serviceSummary}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="size-3" />
                    {formatDate(ticket.ticketDate)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wrench className="size-3" />
                    {ticket.primaryTechnician || "Belum ditugaskan"}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <Link
                    href={`/dashboard/tickets/${ticket.id}`}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "flex-1 justify-center"
                    )}
                  >
                    Detail
                  </Link>
                  {canEditRow(ticket) ? (
                    <Link
                      href={`/dashboard/tickets/${ticket.id}/edit`}
                      aria-label={`Edit tiket ${ticket.ticketNumber}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "icon-sm",
                      })}
                    >
                      <Pencil className="size-3.5" />
                    </Link>
                  ) : null}
                  {canDeleteRow(ticket) ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Hapus paksa tiket ${ticket.ticketNumber}`}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => {
                        setDeleteError("");
                        setDeleteTarget(ticket);
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>

          <Card className="hidden overflow-hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => handleSort("ticketNumber")}
                      className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-foreground transition-colors hover:text-primary"
                    >
                      <span>Tiket</span>
                      {sortBy === "ticketNumber" ? (
                        sortOrder === "asc" ? (
                          <ArrowUp className="size-3.5 text-primary" />
                        ) : (
                          <ArrowDown className="size-3.5 text-primary" />
                        )
                      ) : (
                        <ArrowUpDown className="size-3.5 text-muted-foreground" />
                      )}
                    </button>
                  </TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Pelanggan</TableHead>
                  <TableHead>Petugas</TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => handleSort("ticketDate")}
                      className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-foreground transition-colors hover:text-primary"
                    >
                      <span>Tanggal</span>
                      {sortBy === "ticketDate" ? (
                        sortOrder === "asc" ? (
                          <ArrowUp className="size-3.5 text-primary" />
                        ) : (
                          <ArrowDown className="size-3.5 text-primary" />
                        )
                      ) : (
                        <ArrowUpDown className="size-3.5 text-muted-foreground" />
                      )}
                    </button>
                  </TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tickets.map((ticket) => (
                  <TableRow key={ticket.id}>
                    <TableCell className="text-primary">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-stat text-xs font-semibold">
                          {ticket.ticketNumber}
                        </p>
                        {ticket.hasHandover ? (
                          <Badge variant="warning" className="text-[9px]">
                            HANDOVER
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-[10px] font-normal text-muted-foreground">
                        {ticket.periodLabel}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{ticket.typeLabel}</Badge>
                      {ticket.serviceSummary ? (
                        <p className="mt-1 max-w-[200px] truncate text-xs text-muted-foreground">
                          {ticket.serviceSummary}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-foreground">
                        {ticket.customerName}
                      </p>
                      {ticket.customerPhone ? (
                        <p className="text-[11px] text-muted-foreground">
                          {ticket.customerPhone}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {ticket.primaryTechnician || "Belum ditugaskan"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(ticket.ticketDate)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={ticket.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/dashboard/tickets/${ticket.id}`}
                          className={buttonVariants({
                            variant: "outline",
                            size: "sm",
                          })}
                        >
                          Detail
                        </Link>
                        {canEditRow(ticket) ? (
                          <Link
                            href={`/dashboard/tickets/${ticket.id}/edit`}
                            aria-label={`Edit tiket ${ticket.ticketNumber}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "icon-sm",
                            })}
                          >
                            <Pencil className="size-3.5" />
                          </Link>
                        ) : null}
                        {canDeleteRow(ticket) ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            aria-label={`Hapus paksa tiket ${ticket.ticketNumber}`}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => {
                              setDeleteError("");
                              setDeleteTarget(ticket);
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {paginationNode}
          </Card>

          <div className="md:hidden">{paginationNode}</div>
        </div>
      )}

      {createType && formOptions ? (
        <Dialog
          open={Boolean(createType)}
          onOpenChange={(open) => {
            if (!open) setCreateType(null);
          }}
        >
          <DialogContent
            maxWidth="max-w-5xl"
            className="max-h-[90vh] overflow-y-auto"
          >
            <DialogHeader>
              <DialogTitle>
                Tambah Tiket {TICKET_TYPE_LABELS[createType]}
              </DialogTitle>
              <DialogDescription>
                Isi data tiket {TICKET_TYPE_LABELS[createType]}. Setelah
                tersimpan, daftar tiket akan diperbarui otomatis.
              </DialogDescription>
            </DialogHeader>

            <TicketCreateForm
              key={createType}
              allowedTypes={[createType]}
              partners={formOptions.partners || []}
              initialCustomers={formOptions.initialCustomers || []}
              packages={formOptions.packages || []}
              serviceItems={formOptions.serviceItems || []}
              odpTypes={formOptions.odpTypes || []}
              areas={formOptions.areas || []}
              resellers={formOptions.resellers || []}
              assignees={formOptions.assignees || []}
              salesNames={formOptions.salesNames || []}
              canAssignAssignee={!isTechnician && canCreate}
              creatorName={currentUserName}
              canUseMaterial={canUseMaterial}
              materialOptions={materialOptions}
              onCancel={() => setCreateType(null)}
              onSuccess={() => {
                setCreateType(null);
                if (page !== 1) {
                  setPage(1);
                } else {
                  fetchTickets({
                    targetPage: 1,
                    targetSearch: debouncedSearch,
                    targetType: type,
                    targetStatus: status,
                    targetScope: scope,
                    targetPeriod: period,
                    targetSortBy: sortBy,
                    targetSortOrder: sortOrder,
                    targetLimit: limit,
                  });
                }
              }}
            />
          </DialogContent>
        </Dialog>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Hapus Paksa Tiket?"
        description={
          deleteTarget
            ? `${deleteTarget.ticketNumber} · ${deleteTarget.customerName}. Tiket akan dihapus permanen dan semua material yang sudah terpakai akan otomatis dikembalikan ke stok.`
            : ""
        }
        confirmLabel="Hapus Paksa"
        variant="destructive"
        loading={deleteLoading}
        errorMessage={deleteError}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleteLoading(true);
          setDeleteError("");
          try {
            const res = await fetch(`/api/tickets/${deleteTarget.id}`, {
              method: "DELETE",
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
              throw new Error(json.message || "Gagal menghapus paksa tiket.");
            }
            const deletedId = deleteTarget.id;
            setTickets((prev) => prev.filter((item) => item.id !== deletedId));
            setDeleteTarget(null);
            await fetchTickets({
              targetPage: page,
              targetSearch: debouncedSearch,
              targetType: type,
              targetStatus: status,
              targetScope: scope,
              targetPeriod: period,
              targetSortBy: sortBy,
              targetSortOrder: sortOrder,
              targetLimit: limit,
            });
          } catch (err) {
            setDeleteError(err.message || "Gagal menghapus paksa tiket.");
          } finally {
            setDeleteLoading(false);
          }
        }}
      />
    </div>
  );
}
