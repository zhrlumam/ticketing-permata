import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  Package,
  Phone,
  Store,
  Ticket,
  Wifi,
} from "lucide-react";
import { CopyTextButton } from "@/components/customers/copy-text-button";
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

function formatWaHref(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  const normalized = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62")
      ? digits
      : `62${digits}`;
  return `https://wa.me/${normalized}`;
}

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
  const waHref = formatWaHref(customer.phone);
  const materialHistory = customer.materialHistory || [];
  const materialHistoryCount =
    customer.materialHistoryCount ?? materialHistory.length;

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
          customer.phone
            ? `WhatsApp: ${customer.phone}`
            : "Belum ada nomor WhatsApp"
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
                  Area / Kode Area
                </dt>
                <dd className="mt-0.5 font-semibold text-foreground">
                  {customer.area
                    ? `${customer.area.code} — ${customer.area.name}`
                    : "-"}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  <Store className="size-3 text-primary" />
                  Reseller
                </dt>
                <dd className="mt-0.5 font-semibold text-foreground">
                  {customer.reseller?.name || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Nama Pelanggan
                </dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-foreground">
                  <span>{customer.name}</span>
                  <CopyTextButton
                    value={customer.name}
                    label="Salin nama pelanggan"
                    successMessage="Nama pelanggan disalin."
                  />
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  <Phone className="size-3 text-primary" />
                  Nomor WhatsApp
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline"
                    >
                      {customer.phone}
                    </a>
                  ) : (
                    customer.phone || "-"
                  )}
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
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Foto Rumah Customer
                </dt>
                <dd className="mt-1.5">
                  {customer.housePhotoUrl ? (
                    <a
                      href={customer.housePhotoUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Buka foto rumah customer"
                      className="block overflow-hidden rounded-xl border border-border bg-muted/20"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={customer.housePhotoUrl}
                        alt={`Foto rumah customer ${customer.name}`}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </a>
                  ) : (
                    <span className="block rounded-xl border border-dashed border-border bg-muted/25 px-3 py-3 text-[11px] text-muted-foreground">
                      Belum ada foto rumah customer. Foto diambil dari halaman
                      detail tiket Maintenance atau Instalasi Baru.
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-5 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle>Paket Internet</CardTitle>
            </CardHeader>
            <CardContent>
              {customer.packageName || customer.servicePackage ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {customer.packageName ||
                        customer.servicePackage?.name ||
                        "Paket pelanggan"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {customer.servicePackage?.speedMbps
                        ? `${customer.servicePackage.speedMbps} Mbps`
                        : "Paket khusus pegawai kantor"}
                    </p>
                  </div>
                  <Badge variant="secondary">Aktif</Badge>
                </div>
              ) : (
                <EmptyState
                  icon={Wifi}
                  title="Belum ada paket"
                  description="Pilih paket pelanggan melalui tombol Edit Pelanggan."
                  className="py-8"
                />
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

          <Card>
            <CardHeader>
              <CardTitle>Riwayat Material ({materialHistoryCount})</CardTitle>
            </CardHeader>
            <CardContent className="p-0 sm:p-0">
              {materialHistory.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="Belum ada riwayat material"
                  description="Material yang pernah dipakai pada tiket pelanggan ini akan tampil di sini."
                  className="py-8"
                />
              ) : (
                <>
                  <ul className="divide-y divide-border">
                    {materialHistory.map((usage) => (
                      <li
                        key={usage.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {usage.item?.code ? (
                              <span className="font-stat mr-1.5 text-primary">
                                {usage.item.code}
                              </span>
                            ) : null}
                            {usage.item?.name || usage.materialName || "Material"}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {usage.ticket ? (
                              canViewTickets ? (
                                <Link
                                  href={`/dashboard/tickets/${usage.ticket.id}`}
                                  className="font-stat font-semibold text-primary hover:underline"
                                >
                                  {usage.ticket.ticketNumber}
                                </Link>
                              ) : (
                                <span className="font-stat font-semibold text-primary">
                                  {usage.ticket.ticketNumber}
                                </span>
                              )
                            ) : null}
                            {usage.ticket
                              ? ` · ${TICKET_TYPE_LABELS[usage.ticket.type] || usage.ticket.type}`
                              : ""}
                            {` · ${usage.sourceLabel}: ${
                              usage.source === "RESELLER"
                                ? usage.reseller?.name || usage.location?.name || "-"
                                : usage.location?.name || "-"
                            }`}
                            {usage.notes ? ` · ${usage.notes}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right">
                            <p className="font-stat text-xs font-semibold text-foreground">
                              {usage.quantity} {usage.item?.unit || ""}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {DATE_FORMATTER.format(new Date(usage.createdAt))}
                            </p>
                          </div>
                          {usage.ticket ? (
                            <StatusBadge status={usage.ticket.status} />
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                  {materialHistoryCount > materialHistory.length ? (
                    <p className="border-t border-border px-4 py-3 text-[11px] text-muted-foreground sm:px-5">
                      Menampilkan {materialHistory.length} pemakaian terbaru
                      dari {materialHistoryCount} pemakaian material.
                    </p>
                  ) : null}
                </>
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
