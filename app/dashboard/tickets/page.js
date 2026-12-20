import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/skeletons";
import { TicketsClient } from "@/components/tickets/tickets-client";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import {
  getTicketFormOptions,
  getTicketMaterialOptions,
  getTicketPeriods,
  listTickets,
} from "@/lib/ticket-service";

export const metadata = {
  title: "Manajemen Tiket",
};

const VALID_STATUSES = ["BARU", "PROSES", "DONE"];

async function TicketsContent({ searchParams }) {
  const user = await requirePermission([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);

  const params = (await searchParams) || {};
  const rawStatus = Array.isArray(params.status) ? params.status[0] : params.status;
  const initialStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : "all";

  const canViewAll = hasPermission(user, PERMISSIONS.TICKETS_VIEW);
  const canCreate = hasPermission(user, PERMISSIONS.TICKETS_CREATE);
  const canUseMaterial =
    canCreate && hasPermission(user, PERMISSIONS.INVENTORY_USE_TICKET);
  const isTechnician = user.roleName === ROLES.TEKNISI;
  // Teknisi langsung diarahkan ke tiket miliknya; tiket tersedia sudah
  // diprioritaskan di Dashboard Teknisi, tetapi filter Tersedia tetap dapat
  // dipilih dari halaman Manajemen Tiket.
  const initialScope = canViewAll
    ? "all"
    : isTechnician
      ? "mine"
      : "available";

  const [initialData, periodOptions, formOptions, materialOptions] =
    await Promise.all([
      listTickets({
        user,
        scope: initialScope,
        status: initialStatus,
        page: 1,
        limit: 10,
      }),
      getTicketPeriods(),
      canCreate ? getTicketFormOptions() : Promise.resolve(null),
      canUseMaterial ? getTicketMaterialOptions() : Promise.resolve(null),
    ]);

  return (
    <TicketsClient
      initialData={initialData}
      initialScope={initialScope}
      initialStatus={initialStatus}
      periodOptions={periodOptions}
      formOptions={formOptions}
      materialOptions={materialOptions}
      canUseMaterial={canUseMaterial}
      canViewAll={canViewAll}
      canCreate={canCreate}
      canTake={hasPermission(user, PERMISSIONS.TICKETS_TAKE)}
      canEdit={hasPermission(user, PERMISSIONS.TICKETS_UPDATE)}
      currentUserId={user.id}
      currentUserName={user.name}
      isTechnician={isTechnician}
    />
  );
}

export default function TicketsPage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <TicketsContent searchParams={searchParams} />
    </Suspense>
  );
}
