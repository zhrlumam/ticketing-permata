import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializeArea(area) {
  return {
    id: area.id,
    code: area.code,
    name: area.name,
    resellersCount: area._count?.resellerAreas ?? 0,
    customersCount: area._count?.customers ?? 0,
    installationTicketsCount: area._count?.installationTickets ?? 0,
    createdAt: area.createdAt.toISOString(),
    updatedAt: area.updatedAt.toISOString(),
  };
}

const AREA_COUNT_SELECT = {
  _count: {
    select: {
      resellerAreas: true,
      customers: true,
      installationTickets: true,
    },
  },
};

export async function listAreas({ search = "" } = {}) {
  const where = {};

  if (search) {
    where.OR = [
      { code: { contains: search, mode: "insensitive" } },
      { name: { contains: search, mode: "insensitive" } },
    ];
  }

  const areas = await prisma.area.findMany({
    where,
    orderBy: [{ code: "asc" }],
    include: AREA_COUNT_SELECT,
  });

  return areas.map(serializeArea);
}

export async function listAreaOptions() {
  return prisma.area.findMany({
    orderBy: [{ code: "asc" }],
    select: { id: true, code: true, name: true },
  });
}

export async function createAreaWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.area.findFirst({
      where: { code: { equals: data.code, mode: "insensitive" } },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(409, "Kode area sudah digunakan.");
    }

    const area = await tx.area.create({
      data: {
        code: data.code,
        name: data.name,
      },
      include: AREA_COUNT_SELECT,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "AREA_CREATED",
      entity: "Area",
      entityId: area.id,
      newData: {
        code: area.code,
        name: area.name,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return area;
  });

  return serializeArea(created);
}

export async function updateAreaWithAudit({ actor, areaId, data, meta }) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.area.findUnique({
      where: { id: areaId },
    });

    if (!existing) {
      throw new ServiceError(404, "Area tidak ditemukan.");
    }

    const duplicate = await tx.area.findFirst({
      where: {
        id: { not: areaId },
        code: { equals: data.code, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(409, "Kode area sudah digunakan.");
    }

    const area = await tx.area.update({
      where: { id: areaId },
      data: {
        code: data.code,
        name: data.name,
      },
      include: AREA_COUNT_SELECT,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "AREA_UPDATED",
      entity: "Area",
      entityId: area.id,
      oldData: {
        code: existing.code,
        name: existing.name,
      },
      newData: {
        code: area.code,
        name: area.name,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return area;
  });

  return serializeArea(updated);
}

export async function deleteAreaWithAudit({
  actor,
  areaId,
  force = false,
  meta,
}) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.area.findUnique({
      where: { id: areaId },
      include: AREA_COUNT_SELECT,
    });

    if (!existing) {
      throw new ServiceError(404, "Area tidak ditemukan.");
    }

    if (
      !force &&
      (existing._count.resellerAreas > 0 ||
        existing._count.customers > 0 ||
        existing._count.installationTickets > 0)
    ) {
      throw new ServiceError(
        409,
        "Area tidak dapat dihapus karena masih digunakan oleh reseller, pelanggan, atau tiket Instalasi."
      );
    }

    if (force) {
      await tx.resellerArea.deleteMany({ where: { areaId } });
      await tx.customer.updateMany({
        where: { areaId },
        data: { areaId: null },
      });
      await tx.ticketInstallation.updateMany({
        where: { areaId },
        data: { areaId: null },
      });
    }

    await tx.area.delete({ where: { id: areaId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "AREA_DELETED",
      entity: "Area",
      entityId: existing.id,
      oldData: {
        code: existing.code,
        name: existing.name,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: areaId };
}
