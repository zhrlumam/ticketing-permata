import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializePoint(point) {
  return {
    id: point.id,
    name: point.name,
    type: point.type,
    description: point.description,
    color: point.color,
    coordinates: Array.isArray(point.coordinates) ? point.coordinates : null,
    createdByName: point.createdBy?.name || null,
    createdAt: point.createdAt.toISOString(),
    updatedAt: point.updatedAt.toISOString(),
  };
}

const POINT_INCLUDE = {
  createdBy: { select: { name: true } },
};

export async function listNetworkPoints() {
  const points = await prisma.networkPoint.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }],
    include: POINT_INCLUDE,
  });
  return points.map(serializePoint);
}

export async function createNetworkPointWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const point = await tx.networkPoint.create({
      data: {
        name: data.name,
        type: data.type,
        description: data.description || null,
        color: data.color,
        coordinates: data.coordinates,
        createdById: actor.id,
      },
      include: POINT_INCLUDE,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NETWORK_POINT_CREATED",
      entity: "NetworkPoint",
      entityId: point.id,
      newData: {
        name: point.name,
        type: point.type,
        color: point.color,
        coordinates: data.coordinates,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return point;
  });

  return serializePoint(created);
}

export async function deleteNetworkPointWithAudit({ actor, pointId, meta }) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.networkPoint.findUnique({ where: { id: pointId } });
    if (!existing) {
      throw new ServiceError(404, "Titik peta tidak ditemukan.");
    }

    await tx.networkPoint.delete({ where: { id: pointId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NETWORK_POINT_DELETED",
      entity: "NetworkPoint",
      entityId: existing.id,
      oldData: { name: existing.name, type: existing.type, color: existing.color },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: pointId };
}
