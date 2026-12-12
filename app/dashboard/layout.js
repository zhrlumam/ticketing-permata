import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getDashboardNavGroups } from "@/lib/dashboard-navigation";
import { hasPermission, requireAuth } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/rbac-constants";

async function DashboardLayoutGuard({ children }) {
  const user = await requireAuth();
  const navGroups = getDashboardNavGroups(user);
  const canViewNotifications = hasPermission(
    user,
    PERMISSIONS.NOTIFICATIONS_VIEW
  );

  let initialNotifications = [];
  let initialUnreadCount = 0;

  if (canViewNotifications) {
    const [items, unread] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          ticketId: true,
          title: true,
          message: true,
          isRead: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: { userId: user.id, isRead: false },
      }),
    ]);

    initialNotifications = items.map((n) => ({
      ...n,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    }));
    initialUnreadCount = unread;
  }

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl || null,
    roleName: user.roleName,
  };

  return (
    <DashboardShell
      user={safeUser}
      navGroups={navGroups}
      canViewNotifications={canViewNotifications}
      initialNotifications={initialNotifications}
      initialUnreadCount={initialUnreadCount}
    >
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({ children }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
          Memuat ruang kerja...
        </div>
      }
    >
      <DashboardLayoutGuard>{children}</DashboardLayoutGuard>
    </Suspense>
  );
}
