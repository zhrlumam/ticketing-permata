import Link from "next/link";
import { Inbox } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

function AgingBadge({ ticket }) {
  if (ticket.agingLevel === "critical") {
    return <Badge variant="destructive">Kritis</Badge>;
  }
  if (ticket.agingLevel === "warning") {
    return <Badge variant="warning">Perlu perhatian</Badge>;
  }
  return null;
}

export function AttentionTicketsPanel({ tickets, summary, periodLabel }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle>Tiket Perlu Perhatian</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              BARU &gt; 2 jam atau PROSES &gt; 6 jam · {periodLabel}
            </p>
          </div>
          <Badge variant={summary.attention > 0 ? "warning" : "muted"}>
            {summary.attention} tiket
          </Badge>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:hidden">
          <Badge variant="info">{summary.queue} belum diambil</Badge>
          <Badge variant="secondary">{summary.active} proses</Badge>
          <Badge variant="warning">{summary.attention} perlu perhatian</Badge>
          <Badge variant={summary.criticalStock > 0 ? "destructive" : "muted"}>
            {summary.criticalStock} stok kritis
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        {tickets.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="Tidak ada tiket perlu perhatian"
            description="Semua tiket masih dalam batas waktu operasional."
            className="py-10"
          />
        ) : (
          <ul className="divide-y divide-border">
            {tickets.map((ticket) => (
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
                    <Badge
                      variant={ticket.status === "BARU" ? "info" : "warning"}
                    >
                      {ticket.statusLabel}
                    </Badge>
                    <AgingBadge ticket={ticket} />
                  </div>

                  <p className="mt-1 truncate text-sm font-medium text-foreground">
                    {ticket.customerName}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                    <span>
                      {ticket.status === "BARU" ? "Menunggu" : "Berjalan"}{" "}
                      {ticket.durationLabel}
                    </span>
                    {ticket.technicians.length > 0 ? (
                      <span className="truncate">
                        · Teknisi: {ticket.technicians.join(", ")}
                      </span>
                    ) : null}
                  </p>
                </div>

                <Link
                  href={`/dashboard/tickets/${ticket.id}`}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "xs" }),
                    "shrink-0"
                  )}
                >
                  Detail
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
