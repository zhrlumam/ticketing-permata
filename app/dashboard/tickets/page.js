import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/skeletons";
import { TicketsClient } from "@/components/tickets/tickets-client";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { getTicketPeriods, listTickets } from "@/lib/ticket-service";

export const metadata = {
  title: "Manajemen Tiket",
};

async function TicketsContent() {
  const user = await requirePermission([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);

  const canViewAll = hasPermission(user, PERMISSIONS.TICKETS_VIEW);
  const initialScope = canViewAll ? "all" : "available";

  const initialData = await listTickets({
    user,
    scope: initialScope,
    page: 1,
    limit: 10,
  });
  const periodOptions = await getTicketPeriods();

  return (
    <TicketsClient
      initialData={initialData}
      initialScope={initialScope}
      periodOptions={periodOptions}
      canViewAll={canViewAll}
      canCreate={hasPermission(user, PERMISSIONS.TICKETS_CREATE)}
      canTake={hasPermission(user, PERMISSIONS.TICKETS_TAKE)}
      canEdit={hasPermission(user, PERMISSIONS.TICKETS_UPDATE)}
      currentUserId={user.id}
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
