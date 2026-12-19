"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  SearchX,
  Users,
} from "lucide-react";
import { SearchInput } from "@/components/shared/data-controls";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatAttentionThreshold,
  formatPerformanceDuration,
} from "@/lib/performance-format";
import { cn } from "@/lib/utils";

const COLUMNS = [
  {
    key: "name",
    label: "Teknisi",
    sortable: true,
  },
  {
    key: "taken",
    label: "Ditangani",
    hint: "Jumlah penugasan yang diambil pada periode ini.",
    sortable: true,
    numeric: true,
  },
  {
    key: "completed",
    label: "Selesai",
    hint: "Jumlah penugasan yang selesai pada periode ini.",
    sortable: true,
    numeric: true,
  },
  {
    key: "completionRate",
    label: "Penyelesaian",
    hint: "Tiket yang diambil pada periode ini dan sudah selesai dibandingkan total tiket yang diambil pada periode ini.",
    sortable: true,
    numeric: true,
  },
  {
    key: "averageDurationMinutes",
    label: "Rata-rata Durasi",
    hint: "Rata-rata waktu dari tiket diambil hingga selesai pada periode ini.",
    sortable: true,
    numeric: true,
  },
  {
    key: "activeCount",
    label: "Beban Aktif",
    hint: "Jumlah tugas berstatus diambil yang sedang dikerjakan saat ini.",
    sortable: true,
    numeric: true,
  },
  {
    key: "topType",
    label: "Jenis Terbanyak",
    hint: "Jenis tiket yang paling sering diselesaikan pada periode ini.",
    sortable: false,
  },
  {
    key: "actions",
    label: "Aksi",
    sortable: false,
    alignRight: true,
  },
];

function getInitials(name) {
  return (
    String(name || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

function getSortValue(row, key) {
  switch (key) {
    case "name":
      return String(row.name || "").toLowerCase();
    case "averageDurationMinutes":
      return row.completed > 0 ? row.averageDurationMinutes : null;
    default:
      return Number(row[key] ?? 0);
  }
}

function SortableHead({ column, sortKey, sortDir, onSort }) {
  const active = sortKey === column.key;
  const Icon = !active
    ? ArrowUpDown
    : sortDir === "asc"
      ? ArrowUp
      : ArrowDown;

  return (
    <TableHead className={cn(column.numeric && "text-right")}>
      <button
        type="button"
        onClick={() => onSort(column.key)}
        title={column.hint}
        className={cn(
          "inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider transition-colors hover:text-primary",
          active ? "text-primary" : "text-muted-foreground",
          column.numeric && "justify-end"
        )}
      >
        {column.label}
        <Icon className="size-3 shrink-0" />
      </button>
    </TableHead>
  );
}

function ActiveLoad({ row, attentionLabel }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <Badge
        variant={row.activeCount > 0 ? "warning" : "muted"}
        className="shrink-0"
      >
        {row.activeCount} tugas
      </Badge>
      {row.activeCount > 0 ? (
        <span className="text-[11px] text-muted-foreground">
          Terlama {formatPerformanceDuration(row.longestActiveMinutes)}
        </span>
      ) : null}
      {row.attentionCount > 0 ? (
        <Badge variant="destructive" className="shrink-0">
          {row.attentionCount} &gt; {attentionLabel}
        </Badge>
      ) : null}
    </div>
  );
}

export function TechnicianTeamTable({
  rows = [],
  period,
  attentionThresholdMinutes = 360,
}) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("completed");
  const [sortDir, setSortDir] = useState("desc");
  const attentionLabel = formatAttentionThreshold(attentionThresholdMinutes);
  const detailHref = (id) =>
    period
      ? `/dashboard/technician-performance/${id}?period=${encodeURIComponent(period)}`
      : `/dashboard/technician-performance/${id}`;

  function handleSort(key) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(
      key === "name" || key === "averageDurationMinutes" ? "asc" : "desc"
    );
  }

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (!query) return true;
      return (
        String(row.name || "").toLowerCase().includes(query) ||
        String(row.email || "").toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((a, b) => {
      const aValue = getSortValue(a, sortKey);
      const bValue = getSortValue(b, sortKey);

      if (aValue === null && bValue === null) {
        return a.name.localeCompare(b.name);
      }
      if (aValue === null) return 1;
      if (bValue === null) return -1;

      let comparison;
      if (typeof aValue === "string") {
        comparison = aValue.localeCompare(bValue);
      } else {
        comparison = aValue - bValue;
      }

      if (comparison === 0) comparison = a.name.localeCompare(b.name);
      return sortDir === "asc" ? comparison : -comparison;
    });
  }, [rows, search, sortKey, sortDir]);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Performa per Teknisi</CardTitle>
            <Badge variant="outline">{rows.length} teknisi</Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Angka per teknisi dihitung dari penugasan tiket. Klik judul kolom
            untuk mengurutkan.
          </p>
        </div>
        <SearchInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch("")}
          placeholder="Cari nama teknisi..."
          ariaLabel="Cari teknisi"
          className="w-full sm:w-64"
        />
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        {rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum ada teknisi"
            description="Tambahkan pengguna dengan role TEKNISI untuk melihat performa kerja tim."
            className="py-10"
          />
        ) : filteredRows.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Teknisi tidak ditemukan"
            description={`Tidak ada teknisi yang cocok dengan "${search.trim()}".`}
            className="py-10"
          />
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    {COLUMNS.map((column) =>
                      column.sortable ? (
                        <SortableHead
                          key={column.key}
                          column={column}
                          sortKey={sortKey}
                          sortDir={sortDir}
                          onSort={handleSort}
                        />
                      ) : (
                        <TableHead
                          key={column.key}
                          title={column.hint}
                          className={cn(
                            column.alignRight && "text-right"
                          )}
                        >
                          {column.label}
                        </TableHead>
                      )
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-[11px] font-bold text-primary">
                            {getInitials(row.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={detailHref(row.id)}
                                className="truncate font-semibold text-foreground hover:text-primary hover:underline"
                              >
                                {row.name}
                              </Link>
                              {!row.isActive ? (
                                <Badge variant="muted" className="shrink-0">
                                  Nonaktif
                                </Badge>
                              ) : null}
                            </div>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {row.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-stat text-right font-semibold text-foreground">
                        {row.taken}
                      </TableCell>
                      <TableCell className="font-stat text-right font-semibold text-foreground">
                        {row.completed}
                      </TableCell>
                      <TableCell className="font-stat text-right font-semibold text-foreground">
                        {row.taken > 0 ? `${row.completionRate}%` : "-"}
                      </TableCell>
                      <TableCell className="font-stat text-right text-xs font-semibold text-foreground">
                        {row.completed > 0
                          ? formatPerformanceDuration(
                              row.averageDurationMinutes
                            )
                          : "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        <ActiveLoad
                          row={row}
                          attentionLabel={attentionLabel}
                        />
                      </TableCell>
                      <TableCell>
                        {row.topType ? (
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              {row.topType.label}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {row.topType.count} tiket
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            -
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          href={detailHref(row.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          Detail
                          <ChevronRight className="size-3.5" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y divide-border lg:hidden">
              {filteredRows.map((row) => (
                <div key={row.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-xs font-bold text-primary">
                        {getInitials(row.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {row.name}
                          </p>
                          {!row.isActive ? (
                            <Badge variant="muted">Nonaktif</Badge>
                          ) : null}
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {row.email}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={detailHref(row.id)}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      Detail
                      <ChevronRight className="size-3.5" />
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Ditangani</span>
                      <span className="font-stat font-semibold text-foreground">
                        {row.taken}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Selesai</span>
                      <span className="font-stat font-semibold text-foreground">
                        {row.completed}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">
                        Penyelesaian
                      </span>
                      <span className="font-stat font-semibold text-foreground">
                        {row.taken > 0 ? `${row.completionRate}%` : "-"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">
                        Rata-rata Durasi
                      </span>
                      <span className="font-stat font-semibold text-foreground">
                        {row.completed > 0
                          ? formatPerformanceDuration(
                              row.averageDurationMinutes
                            )
                          : "-"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2">
                    <div className="text-xs">
                      <span className="text-muted-foreground">
                        Beban aktif:{" "}
                      </span>
                      <span className="font-stat font-semibold text-foreground">
                        {row.activeCount} tugas
                      </span>
                      {row.activeCount > 0 ? (
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          · terlama{" "}
                          {formatPerformanceDuration(
                            row.longestActiveMinutes
                          )}
                        </span>
                      ) : null}
                    </div>
                    {row.attentionCount > 0 ? (
                      <Badge variant="destructive">
                        {row.attentionCount} &gt; {attentionLabel}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">
                      Jenis terbanyak
                    </span>
                    <span className="font-medium text-foreground">
                      {row.topType
                        ? `${row.topType.label} (${row.topType.count})`
                        : "-"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
