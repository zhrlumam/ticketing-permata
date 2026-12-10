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

async function TicketsContent() {
  const user = await requirePermission([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);

  const canViewAll = hasPermission(user, PERMISSIONS.TICKETS_VIEW);
  const canCreate = hasPermission(user, PERMISSIONS.TICKETS_CREATE);
  const canUseMaterial =
    canCreate && hasPermission(user, PERMISSIONS.INVENTORY_USE_TICKET);
  const initialScope = canViewAll ? "all" : "available";

  const [initialData, periodOptions, formOptions, materialOptions] =
    await Promise.all([
      listTickets({
        user,
        scope: initialScope,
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
      isTechnician={user.roleName === ROLES.TEKNISI}
    />
  );
}

export default function TicketsPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <TicketsContent />
    </Suspense>
  );
}
