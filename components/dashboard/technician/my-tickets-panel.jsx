import Link from "next/link";
import { ArrowUpRight, Clock, Package, Wrench } from "lucide-react";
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

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

export function MyTicketsPanel({ tickets, total = tickets.length }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="min-w-0">
          <CardTitle>Tiket Ditugaskan</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Dari Helpdesk / handover · sedang Anda kerjakan
          </p>
        </div>
        <Badge variant={total > 0 ? "warning" : "muted"}>
          {total} tiket
        </Badge>
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        {tickets.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title="Belum ada tiket ditugaskan"
            description="Tiket yang ditugaskan Helpdesk atau melalui handover akan tampil di sini."
            className="py-10"
          />
        ) : (
          <ul className="divide-y divide-border">
            {tickets.map((ticket) => (
              <li
                key={ticket.id}
                className="min-w-0 space-y-2 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    href={`/dashboard/tickets/${ticket.id}`}
                    className="font-stat text-xs font-semibold text-primary hover:underline"
                  >
                    {ticket.ticketNumber}
                  </Link>
                  <Badge variant="secondary">{ticket.typeLabel}</Badge>
                </div>

                <p className="truncate text-sm font-medium text-foreground">
                  {ticket.customerName}
                </p>

                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      Mulai {formatDateTime(ticket.acceptedAt)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Package className="size-3" />
                      {ticket.materialCount > 0
                        ? `${ticket.materialCount} material`
                        : "Belum ada material"}
                    </span>
                  </div>

                  <Link
                    href={`/dashboard/tickets/${ticket.id}`}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "xs" }),
                      "shrink-0"
                    )}
                  >
                    Lanjutkan
                    <ArrowUpRight className="size-3" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
