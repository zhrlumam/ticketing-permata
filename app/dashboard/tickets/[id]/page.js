import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { DetailSkeleton } from "@/components/shared/skeletons";
import { TicketDetailView } from "@/components/tickets/ticket-detail-view";
import {
  canCorrectClosedTicket,
  hasPermission,
  requirePermission,
} from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import {
  canEditTicket,
  getTicketDetail,
  getTicketMaterialOptions,
} from "@/lib/ticket-service";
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
  const isPendingAssignee = ticket.assignments.some(
    (assignment) =>
      assignment.technicianId === user.id &&
      assignment.status === "PENDING"
  );
  const canManageMaterial =
    (ticket.status === "PROSES" || ticket.status === "DITOLAK") &&
    isAssignedToMe &&
    hasPermission(user, PERMISSIONS.INVENTORY_USE_TICKET);
  const isSuperAdmin = user.roleName === ROLES.SUPER_ADMIN;
  const canCaptureEvidence =
    ticket.status !== "DONE" &&
    ticket.status !== "MENUNGGU_VERIFIKASI" &&
    ticket.status !== "DIBATALKAN" &&
    ticket.status !== "PENDING" &&
    (isSuperAdmin ||
      (isAssignedToMe &&
        (ticket.status === "PROSES" || ticket.status === "DITOLAK")));
  const canManageAnyPending =
    isSuperAdmin || user.roleName === ROLES.HELPDESK;
  const assignablePendingRole =
    user.roleName === ROLES.TEKNISI || user.roleName === ROLES.NOC;
  const canPending =
    (ticket.status === "PROSES" || ticket.status === "DITOLAK") &&
    (canManageAnyPending ||
      (assignablePendingRole && isAssignedToMe));
  const canResume =
    ticket.status === "PENDING" &&
    (canManageAnyPending ||
      (assignablePendingRole && isPendingAssignee));
  const canSaveLocation =
    (ticket.status === "PROSES" || ticket.status === "DITOLAK") &&
    (isSuperAdmin ||
      (isAssignedToMe &&
        hasPermission(user, PERMISSIONS.TICKETS_UPDATE)));
  const canCorrectClosed = canCorrectClosedTicket(user);
  const canCorrectMaterial = isSuperAdmin;
  const canAssignTechnicians =
    ticket.status !== "DONE" &&
    ticket.status !== "MENUNGGU_VERIFIKASI" &&
    ticket.status !== "DIBATALKAN" &&
    ticket.status !== "PENDING" &&
    (isSuperAdmin ||
      (user.roleName !== ROLES.TEKNISI &&
        hasPermission(user, PERMISSIONS.TICKETS_UPDATE)) ||
      (user.roleName === ROLES.TEKNISI &&
        isAssignedToMe &&
        (ticket.status === "PROSES" || ticket.status === "DITOLAK")));
  const canHandover =
    (ticket.status === "PROSES" || ticket.status === "DITOLAK") &&
    (user.roleName === ROLES.TEKNISI ||
      user.roleName === ROLES.HELPDESK ||
      user.roleName === ROLES.NOC) &&
    isAssignedToMe &&
    hasPermission(user, PERMISSIONS.TICKETS_TAKE);

  const materialOptions = canManageMaterial
    ? await getTicketMaterialOptions()
    : null;
  const canEdit = canEditTicket(user, ticket);
  const canVerify =
    ticket.status === "MENUNGGU_VERIFIKASI" &&
    hasPermission(user, PERMISSIONS.TICKETS_VERIFY);

  return (
    <TicketDetailView
      ticket={ticket}
      currentUserId={user.id}
      currentUserRoleName={user.roleName}
      canComplete={hasPermission(user, PERMISSIONS.TICKETS_COMPLETE)}
      canVerify={canVerify}
      canUpdate={hasPermission(user, PERMISSIONS.TICKETS_UPDATE)}
      canEditTicket={canEdit}
      canCorrectClosed={canCorrectClosed}
      isTechnician={user.roleName === ROLES.TEKNISI}
      canManageMaterial={canManageMaterial}
      canCorrectMaterial={canCorrectMaterial}
      canCaptureEvidence={canCaptureEvidence}
      canSaveLocation={canSaveLocation}
      canAssignTechnicians={canAssignTechnicians}
      canHandover={canHandover}
      canPending={canPending}
      canResume={canResume}
      isSuperAdmin={isSuperAdmin}
      materialOptions={materialOptions}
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
