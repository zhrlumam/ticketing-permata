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

export function HelpdeskActiveTickets({ tickets, total = tickets.length }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="min-w-0">
          <CardTitle>Sedang Dikerjakan</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Tiket PROSES dan teknisi pengambilnya.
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
            title="Belum ada tiket dikerjakan"
            description="Tiket akan tampil setelah diambil teknisi."
            className="py-10"
          />
        ) : (
          <ul className="divide-y divide-border">
            {tickets.map((ticket) => (
              <li
                key={ticket.id}
                className="min-w-0 space-y-1.5 px-4 py-3 transition-colors hover:bg-brand-soft/25 sm:px-5"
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
                      <Wrench className="size-3" />
                      {ticket.technicians.length > 0
                        ? ticket.technicians.join(", ")
                        : "Teknisi belum tercatat"}
                    </span>
                    {ticket.activeDurationLabel ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        Berjalan {ticket.activeDurationLabel}
                      </span>
                    ) : null}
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
                    Detail
                    <ArrowUpRight className="size-3" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}

        {total > tickets.length ? (
          <div className="border-t border-border px-4 py-2.5 text-center sm:px-5">
            <Link
              href="/dashboard/tickets"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Lihat semua tiket
            </Link>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
