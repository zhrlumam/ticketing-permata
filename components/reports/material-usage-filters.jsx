import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { TICKET_TYPE_OPTIONS } from "@/lib/ticket-constants";
import { cn } from "@/lib/utils";

export function MaterialUsageFilters({
  periodOptions,
  periodKey,
  type,
  search,
  source = "all",
  limit,
}) {
  return (
    <form
      method="get"
      action="/dashboard/reports/material-usage"
      className="grid grid-cols-1 gap-2.5 border-b border-border bg-muted/20 p-4 sm:flex sm:flex-row sm:flex-wrap sm:items-end sm:gap-3 sm:px-5"
    >
      {limit ? <input type="hidden" name="limit" value={limit} /> : null}
      <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-44">
        <label
          htmlFor="report-period"
          className="block text-[11px] font-semibold text-foreground"
        >
          Periode Operasional
        </label>
        <select
          id="report-period"
          name="period"
          defaultValue={periodKey}
          className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10"
        >
          {periodOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-44">
        <label
          htmlFor="report-type"
          className="block text-[11px] font-semibold text-foreground"
        >
          Jenis Tiket
        </label>
        <select
          id="report-type"
          name="type"
          defaultValue={type}
          className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10"
        >
          <option value="all">Semua Jenis</option>
          {TICKET_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="col-span-1 min-w-0 space-y-1 sm:w-auto sm:min-w-44">
        <label
          htmlFor="report-source"
          className="block text-[11px] font-semibold text-foreground"
        >
          Sumber Material
        </label>
        <select
          id="report-source"
          name="source"
          defaultValue={source}
          className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10"
        >
          <option value="all">Semua Sumber</option>
          <option value="GUDANG_KANTOR">Gudang Kantor</option>
          <option value="RESELLER">Gudang Reseller</option>
        </select>
      </div>

      <div className="col-span-1 min-w-0 flex-1 space-y-1 sm:min-w-56">
        <label
          htmlFor="report-search"
          className="block text-[11px] font-semibold text-foreground"
        >
          Pencarian
        </label>
        <input
          id="report-search"
          name="search"
          defaultValue={search}
          placeholder="Nomor tiket, pelanggan, atau material..."
          className="h-11 w-full rounded-xl border border-input bg-card px-3 text-xs text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 sm:h-10"
        />
      </div>

      <div className="col-span-1 flex w-full items-center gap-2 sm:w-auto">
        <button
          type="submit"
          className={cn(
            buttonVariants({ variant: "default", size: "default" }),
            "flex-1 sm:flex-none"
          )}
        >
          Terapkan
        </button>
        <Link
          href="/dashboard/reports/material-usage"
          className={cn(
            buttonVariants({ variant: "outline", size: "default" }),
            "flex-1 sm:flex-none"
          )}
        >
          Reset
        </Link>
      </div>
    </form>
  );
}
