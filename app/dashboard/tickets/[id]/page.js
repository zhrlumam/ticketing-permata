import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { DetailSkeleton } from "@/components/shared/skeletons";
import { TicketDetailView } from "@/components/tickets/ticket-detail-view";
import { canUseInventoryWritePermission } from "@/lib/inventory-access";
import { getInventoryFormOptions } from "@/lib/inventory-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import { getTicketDetail, getTicketMaterialOptions } from "@/lib/ticket-service";
import { uuidParamSchema } from "@/lib/validations/user";

export const metadata = {
  title: "Detail Tiket",
};

async function TicketDetailContent({ params }) {
  const user = await requirePermission([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);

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

  const isAssignedToMe = ticket.assignments.some(
    (assignment) =>
      assignment.technicianId === user.id &&
      assignment.status === "DIAMBIL"
  );
  const canManageMaterial =
    ticket.status === "PROSES" &&
    isAssignedToMe &&
    hasPermission(user, PERMISSIONS.INVENTORY_USE_TICKET);
  const canCorrectMaterial =
    ticket.status === "DONE" &&
    user.roleName === ROLES.SUPER_ADMIN &&
    hasPermission(user, PERMISSIONS.INVENTORY_USE_TICKET);
  const canMutateInventory =
    ticket.status === "DONE" &&
    canUseInventoryWritePermission(
      user.roleName,
      hasPermission(user, PERMISSIONS.INVENTORY_MUTATE)
    );
  const isSuperAdmin = user.roleName === ROLES.SUPER_ADMIN;
  const canCaptureEvidence =
    isSuperAdmin || (isAssignedToMe && ticket.status === "PROSES");
  const canSaveLocation =
    ticket.status === "PROSES" &&
    (isSuperAdmin ||
      (isAssignedToMe &&
        hasPermission(user, PERMISSIONS.TICKETS_UPDATE)));
  const canAssignTechnicians =
    ticket.status !== "DONE" &&
    (isSuperAdmin ||
      (user.roleName !== ROLES.TEKNISI &&
        hasPermission(user, PERMISSIONS.TICKETS_UPDATE)) ||
      (user.roleName === ROLES.TEKNISI &&
        isAssignedToMe &&
        ticket.status === "PROSES"));
  const canHandover =
    ticket.status === "PROSES" &&
    (user.roleName === ROLES.TEKNISI ||
      user.roleName === ROLES.HELPDESK ||
      user.roleName === ROLES.NOC) &&
    isAssignedToMe &&
    hasPermission(user, PERMISSIONS.TICKETS_TAKE);

  const [materialOptions, correctionOptions] = await Promise.all([
    canManageMaterial || canCorrectMaterial
      ? getTicketMaterialOptions()
      : Promise.resolve(null),
    canMutateInventory ? getInventoryFormOptions() : Promise.resolve(null),
  ]);

  return (
    <TicketDetailView
      ticket={ticket}
      currentUserId={user.id}
      currentUserRoleName={user.roleName}
      canComplete={hasPermission(user, PERMISSIONS.TICKETS_COMPLETE)}
      canUpdate={hasPermission(user, PERMISSIONS.TICKETS_UPDATE)}
      isTechnician={user.roleName === ROLES.TEKNISI}
      canManageMaterial={canManageMaterial}
      canCorrectMaterial={canCorrectMaterial}
      canCaptureEvidence={canCaptureEvidence}
      canSaveLocation={canSaveLocation}
      canAssignTechnicians={canAssignTechnicians}
      canHandover={canHandover}
      isSuperAdmin={isSuperAdmin}
      materialOptions={materialOptions}
      canMutateInventory={canMutateInventory}
      correctionOptions={correctionOptions}
    />
  );
}

export default function TicketDetailPage({ params }) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <TicketDetailContent params={params} />
    </Suspense>
  );
}
