import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { FormSkeleton } from "@/components/shared/skeletons";
import { TicketCreateForm } from "@/components/tickets/ticket-create-form";
import { buttonVariants } from "@/components/ui/button";
import {
  canCorrectClosedTicket,
  requirePermission,
  hasPermission,
} from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import {
  canEditTicket,
  getTicketDetail,
  getTicketFormOptions,
  getTicketMaterialOptions,
} from "@/lib/ticket-service";
import { TICKET_TYPE_LABELS } from "@/lib/ticket-constants";
import { uuidParamSchema } from "@/lib/validations/user";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Edit Tiket",
};

async function EditTicketContent({ params }) {
  const user = await requirePermission(PERMISSIONS.TICKETS_UPDATE);

  const { id } = await params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  let ticket;
  try {
    ticket = await getTicketDetail({ user, ticketId: parsedId.data });
  } catch (err) {
    if (err instanceof ServiceError && err.statusCode === 403) {
      redirect("/unauthorized");
    }
    if (err instanceof ServiceError && err.statusCode === 404) {
      notFound();
    }
    throw err;
  }

  if (!canEditTicket(user, ticket)) {
    redirect("/unauthorized");
  }

  const {
    partners,
    initialCustomers,
    packages,
    serviceItems,
    odpTypes,
    areas,
    resellers,
    assignees,
    salesNames,
  } = await getTicketFormOptions();

  const canUseMaterial = hasPermission(
    user,
    PERMISSIONS.INVENTORY_USE_TICKET
  );
  const materialOptions =
    canUseMaterial &&
    ticket.status !== "DONE" &&
    ticket.status !== "MENUNGGU_VERIFIKASI" &&
    ticket.status !== "DIBATALKAN" &&
    ticket.status !== "PENDING"
      ? await getTicketMaterialOptions()
      : null;

  const mergedCustomers =
    ticket.customer &&
    !initialCustomers.some((c) => c.id === ticket.customer.id)
      ? [ticket.customer, ...initialCustomers]
      : initialCustomers;

  return (
    <div className="space-y-5">
      <Link
        href={`/dashboard/tickets/${ticket.id}`}
        className={cn(buttonVariants({ variant: "link", size: "sm" }), "px-0")}
      >
        <ArrowLeft className="size-3.5" />
        Kembali ke Detail Tiket
      </Link>

      <PageHeader
        eyebrow="Edit Tiket"
        title={ticket.ticketNumber}
        description={`${TICKET_TYPE_LABELS[ticket.type]} · ${ticket.customerName}`}
      />

      <TicketCreateForm
        allowedTypes={[ticket.type]}
        partners={partners}
        initialCustomers={mergedCustomers}
        packages={packages}
        serviceItems={serviceItems}
        odpTypes={odpTypes}
        areas={areas}
        resellers={resellers}
        assignees={assignees}
        salesNames={salesNames}
        creatorName={user.name}
        mode="edit"
        ticket={ticket}
        canEditAssignee={
          ticket.status === "DONE" && canCorrectClosedTicket(user)
        }
        canUseMaterial={canUseMaterial}
        materialOptions={materialOptions}
      />
    </div>
  );
}

export default function EditTicketPage({ params }) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <EditTicketContent params={params} />
    </Suspense>
  );
}
