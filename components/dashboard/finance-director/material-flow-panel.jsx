import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function MaterialFlowPanel({
  usages,
  summary,
  periodLabel,
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle>Flow Material Terbaru</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Pemakaian material pada tiket · {periodLabel}
            </p>
          </div>
          <Badge variant="outline">{summary.usageCount} baris</Badge>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:hidden">
          <Badge variant="info">{summary.usageCount} pemakaian</Badge>
          <Badge variant="secondary">{summary.ticketCount} tiket</Badge>
          <Badge variant="warm">{summary.itemCount} jenis material</Badge>
          <Badge variant="muted">{summary.locationCount} gudang</Badge>
          <Badge variant="outline">Kantor: {summary.officeCount || 0}</Badge>
          <Badge variant="secondary">Reseller: {summary.resellerCount || 0}</Badge>
        </div>
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        {usages.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Belum ada flow material"
            description="Pemakaian material pada tiket akan tampil di sini."
            className="py-10"
          />
        ) : (
          <ul className="divide-y divide-border">
            {usages.map((usage) => (
              <li
                key={usage.id}
                className="flex min-w-0 flex-wrap items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    <span className="font-stat mr-1.5 text-primary">
                      {usage.itemCode || "-"}
                    </span>
                    {usage.itemName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    <Link
                      href={`/dashboard/tickets/${usage.ticketId}`}
                      className="font-stat font-semibold text-primary hover:underline"
                    >
                      {usage.ticketNumber}
                    </Link>{" "}
                    · {usage.ticketTypeLabel} · {usage.customerName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {usage.locationName}
                    {usage.resellerName ? ` · Reseller: ${usage.resellerName}` : ""} ·{" "}
                    {usage.dateLabel}
                    {usage.technicians.length > 0
                      ? ` · ${usage.technicians.join(", ")}`
                      : ""}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-stat text-sm font-semibold text-foreground">
                    {usage.quantity} {usage.itemUnit}
                  </span>
                  {usage.source === "RESELLER" ? (
                    <Badge variant="secondary" className="text-[10px]">
                      Material Reseller
                    </Badge>
                  ) : (
                    <Badge
                      variant={usage.isDeducted ? "success" : "warning"}
                      className="text-[10px]"
                    >
                      {usage.isDeducted
                        ? "Sudah dikurangi"
                        : "Belum dikurangi"}
                    </Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-border px-4 py-3 text-center sm:px-5">
          <Link
            href="/dashboard/reports/material-usage"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Lihat Laporan Material
            <ArrowRight className="size-3" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
