import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializeRoute(route) {
  return {
    id: route.id,
    name: route.name,
    description: route.description,
    color: route.color,
    points: Array.isArray(route.points) ? route.points : [],
    createdByName: route.createdBy?.name || null,
    createdAt: route.createdAt.toISOString(),
    updatedAt: route.updatedAt.toISOString(),
  };
}

const ROUTE_INCLUDE = {
  createdBy: { select: { name: true } },
};

export async function listNetworkRoutes() {
  const routes = await prisma.networkRoute.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }],
    include: ROUTE_INCLUDE,
  });
  return routes.map(serializeRoute);
}

export async function createNetworkRouteWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const route = await tx.networkRoute.create({
      data: {
        name: data.name,
        description: data.description || null,
        color: data.color,
        points: data.points,
        createdById: actor.id,
      },
      include: ROUTE_INCLUDE,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NETWORK_ROUTE_CREATED",
      entity: "NetworkRoute",
      entityId: route.id,
      newData: {
        name: route.name,
        color: route.color,
        pointCount: data.points.length,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return route;
  });

  return serializeRoute(created);
}

export async function deleteNetworkRouteWithAudit({ actor, routeId, meta }) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.networkRoute.findUnique({ where: { id: routeId } });
    if (!existing) {
      throw new ServiceError(404, "Jalur peta tidak ditemukan.");
    }

    await tx.networkRoute.delete({ where: { id: routeId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NETWORK_ROUTE_DELETED",
      entity: "NetworkRoute",
      entityId: existing.id,
      oldData: { name: existing.name, color: existing.color },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: routeId };
}
