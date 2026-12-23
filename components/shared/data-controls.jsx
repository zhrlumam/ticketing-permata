"use client";

import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Input pencarian standar dengan ikon search dan tombol hapus cepat.
 */
export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = "Cari data...",
  ariaLabel = "Pencarian",
  className,
}) {
  return (
    <div className={cn("relative min-w-0 max-w-full", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="pr-9 pl-10"
      />
      {value && onClear ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Bersihkan pencarian"
          className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export const ENTRY_PAGE_SIZE_OPTIONS = [
  { value: "10", label: "10" },
  { value: "20", label: "20" },
  { value: "40", label: "40" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
];

/**
 * Pemilih jumlah entri per halaman bergaya DataTables:
 * "Show [10] entries" — dipakai di semua tabel besar agar konsisten.
 */
export function EntriesSelector({
  value,
  onChange,
  disabled = false,
  options = ENTRY_PAGE_SIZE_OPTIONS,
  className,
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 text-xs text-muted-foreground sm:gap-2 sm:text-sm",
        className
      )}
    >
      <span>Show</span>
      <FilterDropdown
        value={String(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        ariaLabel="Jumlah data per halaman"
        disabled={disabled}
        className="w-24 sm:w-20"
        options={options}
      />
      <span>entries</span>
    </div>
  );
}

/**
 * Select filter dropdown standar agar seluruh bar filter seragam.
 */
export function FilterDropdown({
  value,
  onChange,
  options,
  ariaLabel,
  className,
  disabled = false,
}) {
  return (
    <select
      value={value}
      onChange={onChange}
      aria-label={ariaLabel}
      disabled={disabled}
      className={cn(
        "h-11 w-full min-w-0 max-w-full cursor-pointer truncate rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10",
        className
      )}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

/**
 * Pembungkus field formulir standar dengan label, tanda wajib, hint, dan pesan error.
 */
export function FormField({
  htmlFor,
  label,
  required = false,
  hint,
  error,
  children,
  className,
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      {label ? (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-semibold text-foreground"
        >
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="text-xs font-medium text-danger">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * Kontrol pagination tabel standar.
 */
export function Pagination({
  page,
  totalPages,
  totalItems,
  currentCount,
  limit,
  itemLabel = "data",
  loading = false,
  onPageChange,
  className,
}) {
  const startEntry = totalItems === 0 || currentCount === 0 ? 0 : (page - 1) * (limit || 0) + 1;
  const endEntry = totalItems === 0 || currentCount === 0 ? 0 : startEntry + currentCount - 1;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-5",
        className
      )}
    >
      {limit ? (
        <>
          <span className="sm:hidden">
            <strong className="font-semibold text-foreground">
              {startEntry.toLocaleString("id-ID")}
            </strong>
            {"–"}
            <strong className="font-semibold text-foreground">
              {endEntry.toLocaleString("id-ID")}
            </strong>{" "}
            dari{" "}
            <strong className="font-semibold text-foreground">
              {totalItems.toLocaleString("id-ID")}
            </strong>
          </span>
          <span className="hidden sm:inline">
            Showing{" "}
            <strong className="font-semibold text-foreground">
              {startEntry.toLocaleString("en-US")}
            </strong>{" "}
            to{" "}
            <strong className="font-semibold text-foreground">
              {endEntry.toLocaleString("en-US")}
            </strong>{" "}
            of{" "}
            <strong className="font-semibold text-foreground">
              {totalItems.toLocaleString("en-US")}
            </strong>{" "}
            entries
          </span>
        </>
      ) : (
        <span>
          <strong className="font-semibold text-foreground">{currentCount}</strong>{" "}
          dari{" "}
          <strong className="font-semibold text-foreground">{totalItems}</strong>{" "}
          {itemLabel}
        </span>
      )}

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1 || loading}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="size-3.5" />
          <span className="hidden sm:inline">Sebelumnya</span>
        </Button>
        <span className="font-stat px-2 text-xs font-semibold text-foreground">
          {page} / {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages || loading}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        >
          <span className="hidden sm:inline">Berikutnya</span>
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
