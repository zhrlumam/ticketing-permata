import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { FormSkeleton } from "@/components/shared/skeletons";
import { TicketCreateForm } from "@/components/tickets/ticket-create-form";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { getTicketFormOptions } from "@/lib/ticket-service";
import { TICKET_TYPES } from "@/lib/ticket-constants";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Tiket Baru",
};

async function NewTicketContent() {
  const user = await requirePermission(PERMISSIONS.TICKETS_CREATE);
  const allowedTypes =
    user.roleName === ROLES.TEKNISI ? ["TERMINASI"] : TICKET_TYPES;

  const { partners, initialCustomers, packages, serviceItems } =
    await getTicketFormOptions();

  return (
    <div className="space-y-5">
      <Link
        href="/dashboard/tickets"
        className={cn(buttonVariants({ variant: "link", size: "sm" }), "px-0")}
      >
        <ArrowLeft className="size-3.5" />
        Kembali ke Manajemen Tiket
      </Link>

      <PageHeader
        eyebrow="Operasional"
        title="Terbitkan Tiket"
        description="Pilih jenis tiket lalu isi formulir sesuai format operasional perusahaan."
      />

      <TicketCreateForm
        allowedTypes={allowedTypes}
        partners={partners}
        initialCustomers={initialCustomers}
        packages={packages}
        serviceItems={serviceItems}
      />
    </div>
  );
}

export default function NewTicketPage() {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <NewTicketContent />
    </Suspense>
  );
}
