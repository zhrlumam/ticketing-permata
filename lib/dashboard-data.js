import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";
import { buildAttentionItems } from "@/lib/head-technician-attention";
import { getUserAvatarUrl } from "@/lib/user-service";

const TICKET_TYPE_LABELS = {
  LAPORAN_KHUSUS: "Laporan Khusus",
  INSTALASI: "Instalasi",
  MAINTENANCE: "Maintenance",
  PEMELIHARAAN: "Pemeliharaan",
  TERMINASI: "Terminasi",
};

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
});

export async function getDashboardSummary(user) {
  await carryOverUnfinishedTickets();

  const canViewAllTickets = hasPermission(user, PERMISSIONS.TICKETS_VIEW);
  const canViewAssignedTickets = hasPermission(
    user,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED
  );
  const canViewTechnicians = hasPermission(user, PERMISSIONS.TECHNICIANS_VIEW);
  const canViewCustomers = hasPermission(user, PERMISSIONS.CUSTOMERS_VIEW);
  const canViewInventory = hasPermission(user, PERMISSIONS.INVENTORY_VIEW);
  const canViewUsers = hasPermission(user, PERMISSIONS.USERS_VIEW);

  let ticketStats = null;
  let ticketByType = null;
  let ticketTrend = null;
  let recentTickets = null;
  let recentActivities = null;

  if (canViewAllTickets || canViewAssignedTickets) {
    const ticketWhere = canViewAllTickets
      ? {}
      : {
          assignments: {
            some: {
              technicianId: user.id,
            },
          },
        };

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setHours(0, 0, 0, 0);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

    const [
      groupedByStatus,
      groupedByType,
      recentTicketDates,
      latestTickets,
      activities,
    ] = await Promise.all([
      prisma.ticket.groupBy({
        by: ["status"],
        where: ticketWhere,
        _count: { _all: true },
      }),
      prisma.ticket.groupBy({
        by: ["type"],
        where: ticketWhere,
        _count: { _all: true },
      }),
      prisma.ticket.findMany({
        where: {
          ...ticketWhere,
          ticketDate: { gte: sevenDaysAgo },
        },
        select: {
          ticketDate: true,
          status: true,
        },
      }),
      prisma.ticket.findMany({
        where: ticketWhere,
        orderBy: [{ ticketDate: "desc" }, { createdAt: "desc" }],
        take: 5,
        select: {
          id: true,
          ticketNumber: true,
          type: true,
          status: true,
          customerName: true,
          ticketDate: true,
          assignments: {
            where: { status: { not: "DIBATALKAN" } },
            select: {
              technician: {
                select: { name: true },
              },
            },
          },
        },
      }),
      prisma.ticketActivity.findMany({
        where: canViewAllTickets
          ? {}
          : {
              ticket: {
                assignments: {
                  some: {
                    technicianId: user.id,
                  },
                },
              },
            },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true,
          action: true,
          description: true,
          fromStatus: true,
          toStatus: true,
          createdAt: true,
          ticket: {
            select: {
              ticketNumber: true,
              customerName: true,
            },
          },
          actor: {
            select: {
              name: true,
            },
          },
        },
      }),
    ]);

    const countsByStatus = {
      BARU: 0,
      PROSES: 0,
      MENUNGGU_VERIFIKASI: 0,
      DITOLAK: 0,
      DONE: 0,
      DIBATALKAN: 0,
    };
    for (const row of groupedByStatus) {
      countsByStatus[row.status] = row._count._all;
    }

    const totalTickets = Object.values(countsByStatus).reduce(
      (sum, count) => sum + count,
      0
    );

    ticketStats = {
      scope: canViewAllTickets ? "SEMUA_TIKET" : "TIKET_DITUGASKAN",
      total: totalTickets,
      baru: countsByStatus.BARU,
      proses: countsByStatus.PROSES,
      menungguVerifikasi: countsByStatus.MENUNGGU_VERIFIKASI,
      ditolak: countsByStatus.DITOLAK,
      done: countsByStatus.DONE,
      dibatalkan: countsByStatus.DIBATALKAN,
    };

    const typeCountMap = new Map(
      groupedByType.map((row) => [row.type, row._count._all])
    );

    ticketByType = Object.keys(TICKET_TYPE_LABELS).map((key) => ({
      type: key,
      label: TICKET_TYPE_LABELS[key],
      count: typeCountMap.get(key) || 0,
    }));

    const dayBuckets = [];
    const bucketMap = new Map();
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - offset);
      const isoKey = date.toISOString().slice(0, 10);
      const bucket = {
        key: isoKey,
        label: DAY_LABEL_FORMATTER.format(date),
        total: 0,
        done: 0,
      };
      dayBuckets.push(bucket);
      bucketMap.set(isoKey, bucket);
    }

    for (const item of recentTicketDates) {
      const dateObj = new Date(item.ticketDate);
      dateObj.setHours(0, 0, 0, 0);
      const bucket = bucketMap.get(dateObj.toISOString().slice(0, 10));
      if (bucket) {
        bucket.total += 1;
        if (item.status === "DONE") {
          bucket.done += 1;
        }
      }
    }

    ticketTrend = dayBuckets;

    recentTickets = latestTickets.map((t) => ({
      id: t.id,
      ticketNumber: t.ticketNumber,
      type: t.type,
      typeLabel: TICKET_TYPE_LABELS[t.type] || t.type,
      status: t.status,
      customerName: t.customerName,
      ticketDate: t.ticketDate.toISOString(),
      technicians: t.assignments.map((a) => a.technician.name),
    }));

    recentActivities = activities.map((item) => ({
      id: item.id,
      action: item.action,
      description: item.description,
      fromStatus: item.fromStatus,
      toStatus: item.toStatus,
      createdAt: item.createdAt.toISOString(),
      ticketNumber: item.ticket.ticketNumber,
      customerName: item.ticket.customerName,
      actorName: item.actor?.name || "Sistem",
    }));
  }

  const [
    activeTechniciansCount,
    techniciansList,
    customersCount,
    inventoryStats,
    usersStats,
  ] = await Promise.all([
    canViewTechnicians
      ? prisma.user.count({
          where: {
            isActive: true,
            role: { name: ROLES.TEKNISI },
          },
        })
      : Promise.resolve(null),
    canViewTechnicians
      ? prisma.user.findMany({
          where: {
            isActive: true,
            role: { name: ROLES.TEKNISI },
          },
          orderBy: { name: "asc" },
          take: 6,
          select: {
            id: true,
            name: true,
            email: true,
            avatarPath: true,
            updatedAt: true,
            assignments: {
              where: {
                status: { in: ["DITUGASKAN", "DIAMBIL"] },
              },
              select: { id: true, status: true },
            },
          },
        })
      : Promise.resolve(null),
    canViewCustomers ? prisma.customer.count() : Promise.resolve(null),
    canViewInventory
      ? Promise.all([
          prisma.inventoryItem.count({ where: { isActive: true } }),
          prisma.stockLocation.count({ where: { isActive: true } }),
        ]).then(([itemsCount, locationsCount]) => ({
          itemsCount,
          locationsCount,
        }))
      : Promise.resolve(null),
    canViewUsers
      ? Promise.all([
          prisma.user.count(),
          prisma.user.count({ where: { isActive: true } }),
        ]).then(([total, active]) => ({ total, active }))
      : Promise.resolve(null),
  ]);

  const technicianWorkload = techniciansList
    ? techniciansList.map((tech) => ({
        id: tech.id,
        name: tech.name,
        email: tech.email,
        avatarUrl: getUserAvatarUrl(tech),
        activeAssignments: tech.assignments.length,
        inProgressCount: tech.assignments.filter((a) => a.status === "DIAMBIL")
          .length,
      }))
    : null;

  return {
    ticketStats,
    ticketByType,
    ticketTrend,
    recentTickets,
    recentActivities,
    activeTechniciansCount,
    technicianWorkload,
    customersCount,
    inventoryStats,
    usersStats,
  };
}

/**
 * Panel "Perlu Perhatian" Kepala Teknisi: hanya untuk pemegang
 * tickets.view (scope semua tiket); daftar teknisi hanya
 * dimuat bila pemegang technicians.view.
 */
export async function getHeadTechnicianAttention(user) {
  if (!hasPermission(user, PERMISSIONS.TICKETS_VIEW)) return null;

  // Daftar teknisi (untuk kolom overload) hanya dimuat bila
  // pemegang technicians.view, agar tidak membocorkan data teknisi.
  const canViewTechnicians = hasPermission(user, PERMISSIONS.TECHNICIANS_VIEW);

  const [tickets, technicians] = await Promise.all([
    prisma.ticket.findMany({
      where: { status: { in: ["BARU", "PROSES", "DITOLAK"] } },
      orderBy: [{ ticketDate: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        status: true,
        customerName: true,
        ticketDate: true,
        createdAt: true,
        assignments: {
          where: { status: { not: "DIBATALKAN" } },
          select: {
            status: true,
            assignedAt: true,
            acceptedAt: true,
            technician: { select: { name: true } },
          },
        },
      },
    }),
    canViewTechnicians
      ? prisma.user.findMany({
          where: { isActive: true, role: { name: ROLES.TEKNISI } },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            email: true,
            avatarPath: true,
            updatedAt: true,
            assignments: {
              where: { status: { in: ["DITUGASKAN", "DIAMBIL"] } },
              select: { id: true, status: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const technicianWorkload = technicians.map((tech) => ({
    id: tech.id,
    name: tech.name,
    email: tech.email,
    avatarUrl: getUserAvatarUrl(tech),
    activeAssignments: tech.assignments.length,
    inProgressCount: tech.assignments.filter((a) => a.status === "DIAMBIL").length,
  }));

  return buildAttentionItems({ tickets, technicianWorkload, now: new Date() });
}
