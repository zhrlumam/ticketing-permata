"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export const TABLE_PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100];
export const DEFAULT_TABLE_PAGE_SIZE = 10;

export function normalizePageSize(value) {
  const number = Number(value);
  return TABLE_PAGE_SIZE_OPTIONS.includes(number)
    ? number
    : DEFAULT_TABLE_PAGE_SIZE;
}

/**
 * Kontrol pagination bergaya DataTables:
 * "Tampilkan [10] entri · Menampilkan 1 sampai 5 dari 5 entri · 1 / 1".
 *
 * Mode client: beri onPageChange/onPageSizeChange.
 * Mode server: beri hrefBase + hrefParams (serializable); tombol memakai
 * Link dan select menavigasi lewat router.
 */
export function TablePagination({
  total,
  page,
  pageSize,
  totalPages,
  onPageChange,
  onPageSizeChange,
  hrefBase,
  hrefParams,
  className,
}) {
  const router = useRouter();

  function buildHref(targetPage, targetSize) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(hrefParams || {})) {
      if (value && value !== "all") params.set(key, String(value));
    }
    params.set("limit", String(targetSize));
    params.set("page", String(targetPage));
    return `${hrefBase}?${params.toString()}`;
  }

  const safeTotalPages = Math.max(totalPages || 1, 1);
  const safePage = Math.min(Math.max(page || 1, 1), safeTotalPages);
  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(safePage * pageSize, total);

  const navButtonClass =
    "flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-primary";
  const disabledClass = "pointer-events-none opacity-40";

  function renderPrevNext(direction) {
    const targetPage = direction === "prev" ? safePage - 1 : safePage + 1;
    const disabled = targetPage < 1 || targetPage > safeTotalPages;
    const label = direction === "prev" ? "Sebelumnya" : "Berikutnya";
    const icon =
      direction === "prev" ? (
        <ChevronLeft className="size-4" />
      ) : (
        <ChevronRight className="size-4" />
      );

    if (hrefBase) {
      return (
        <Link
          href={buildHref(targetPage, pageSize)}
          aria-label={label}
          aria-disabled={disabled}
          onClick={disabled ? (e) => e.preventDefault() : undefined}
          className={cn(navButtonClass, disabled && disabledClass)}
        >
          {icon}
        </Link>
      );
    }

    return (
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={() => onPageChange?.(targetPage)}
        className={cn(navButtonClass, disabled && "opacity-40")}
      >
        {icon}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
        className
      )}
    >
      <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        Tampilkan
        <select
          aria-label="Jumlah entri per halaman"
          value={pageSize}
          onChange={(event) => {
            const nextSize = Number(event.target.value);
            if (hrefBase) {
              router.push(buildHref(1, nextSize));
            } else {
              onPageSizeChange?.(nextSize);
            }
          }}
          className="h-9 min-w-20 cursor-pointer rounded-lg border border-input bg-card px-2 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-8"
        >
          {TABLE_PAGE_SIZE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        entri
      </label>

      <p className="text-[11px] text-muted-foreground">
        Menampilkan{" "}
        <span className="font-stat font-semibold text-foreground">{from}</span>{" "}
        sampai <span className="font-stat font-semibold text-foreground">{to}</span>{" "}
        dari{" "}
        <span className="font-stat font-semibold text-foreground">{total}</span>{" "}
        entri
      </p>

      <div className="flex items-center gap-1.5">
        {renderPrevNext("prev")}
        <span className="font-stat px-1 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">{safePage}</span>
          {" / "}
          {safeTotalPages}
        </span>
        {renderPrevNext("next")}
      </div>
    </div>
  );
}
