import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  Phone,
  Ticket,
  Wifi,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { DetailSkeleton } from "@/components/shared/skeletons";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCustomerDetailById } from "@/lib/customer-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { TICKET_TYPE_LABELS } from "@/lib/ticket-constants";
import { cn } from "@/lib/utils";
import { uuidParamSchema } from "@/lib/validations/user";

export const metadata = {
  title: "Detail Pelanggan",
};

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

async function CustomerDetailContent({ params }) {
  const actor = await requirePermission(PERMISSIONS.CUSTOMERS_VIEW);
  const { id } = await params;

  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const customer = await getCustomerDetailById(parsedId.data);
  if (!customer) {
    notFound();
  }

  const canViewTickets = hasPermission(actor, PERMISSIONS.TICKETS_VIEW);

  return (
    <div className="space-y-5">
      <Link
        href="/dashboard/customers"
        className={cn(buttonVariants({ variant: "link", size: "sm" }), "px-0")}
      >
        <ArrowLeft className="size-3.5" />
        Kembali ke Data Pelanggan
      </Link>

      <PageHeader
        eyebrow="Detail Pelanggan"
        title={customer.name}
        description={
          [
            customer.customerCode ? `Kode: ${customer.customerCode}` : null,
            customer.phone ? `WhatsApp: ${customer.phone}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "Belum ada kode & nomor WhatsApp"
        }
        badge={
          <Badge
            variant={
              customer.packageName || customer.servicePackage
                ? "secondary"
                : "muted"
            }
          >
            {customer.packageName ||
              customer.servicePackage?.name ||
              "Belum ada paket"}
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Identitas &amp; Lokasi</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3.5 text-sm">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Kode Pelanggan
                </dt>
                <dd className="font-stat mt-0.5 font-semibold text-primary">
                  {customer.customerCode || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Paket Internet
                </dt>
                <dd className="mt-0.5 font-semibold text-foreground">
                  {customer.packageName ||
                    (customer.servicePackage
                      ? `${customer.servicePackage.name}${
                          customer.servicePackage.speedMbps
                            ? ` (${customer.servicePackage.speedMbps} Mbps)`
                            : ""
                        }`
                      : "-")}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Nama Pelanggan
                </dt>
                <dd className="mt-0.5 font-semibold text-foreground">
                  {customer.name}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  <Phone className="size-3 text-primary" />
                  Nomor WhatsApp
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {customer.phone || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  NIK
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {customer.nik || "-"}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  <MapPin className="size-3 text-primary" />
                  Alamat
                </dt>
                <dd className="mt-0.5 text-foreground">
                  {customer.address || "-"}
                </dd>
              </div>
              {customer.mapUrl ? (
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    MAP
                  </dt>
                  <dd className="mt-0.5">
                    <a
                      href={customer.mapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all text-xs font-medium text-primary hover:underline"
                    >
                      {customer.mapUrl}
                    </a>
                  </dd>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Longitude (LONG)
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {customer.longitude || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Latitude (LAT)
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {customer.latitude || "-"}
                  </dd>
                </div>
              </div>
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-5 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle>Layanan Pelanggan ({customer.services.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0 sm:p-0">
              {customer.services.length === 0 ? (
                <EmptyState
                  icon={Wifi}
                  title="Layanan belum tersedia"
                  description="Tambahkan layanan pelanggan pada menu Paket & Layanan untuk menghubungkan paket internet."
                  className="py-8"
                />
              ) : (
                <ul className="divide-y divide-border">
                  {customer.services.map((service) => (
                    <li
                      key={service.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                    >
                      <div className="min-w-0">
                        <p className="font-stat text-xs font-semibold text-primary">
                          {service.serviceCode || "Tanpa Kode Layanan"}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-foreground">
                          {service.servicePackage?.name || "Belum ada paket"}
                          {service.servicePackage?.speedMbps
                            ? ` (${service.servicePackage.speedMbps} Mbps)`
                            : ""}
                        </p>
                        {service.notes ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {service.notes}
                          </p>
                        ) : null}
                      </div>
                      <Badge
                        variant={
                          service.status === "AKTIF" ? "success" : "muted"
                        }
                      >
                        {service.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Riwayat Tiket Terkait ({customer.ticketsCount})</CardTitle>
            </CardHeader>
            <CardContent className="p-0 sm:p-0">
              {customer.recentTickets.length === 0 ? (
                <EmptyState
                  icon={Ticket}
                  title="Belum ada tiket"
                  description="Tiket yang terhubung dengan pelanggan ini akan tampil di sini."
                  className="py-8"
                />
              ) : (
                <ul className="divide-y divide-border">
                  {customer.recentTickets.map((ticket) => (
                    <li
                      key={ticket.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                    >
                      <div className="min-w-0">
                        {canViewTickets ? (
                          <Link
                            href={`/dashboard/tickets/${ticket.id}`}
                            className="font-stat text-xs font-semibold text-primary hover:underline"
                          >
                            {ticket.ticketNumber}
                          </Link>
                        ) : (
                          <span className="font-stat text-xs font-semibold text-primary">
                            {ticket.ticketNumber}
                          </span>
                        )}
                        <p className="mt-0.5 text-xs font-medium text-foreground">
                          {TICKET_TYPE_LABELS[ticket.type] || ticket.type}
                          {ticket.packageName ? ` · ${ticket.packageName}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-muted-foreground">
                          {DATE_FORMATTER.format(new Date(ticket.ticketDate))}
                        </span>
                        <StatusBadge status={ticket.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function CustomerDetailPage({ params }) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <CustomerDetailContent params={params} />
    </Suspense>
  );
}
