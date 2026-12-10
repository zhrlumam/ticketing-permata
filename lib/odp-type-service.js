import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializeOdpType(odpType) {
  return {
    id: odpType.id,
    name: odpType.name,
    isActive: odpType.isActive,
    createdAt: odpType.createdAt.toISOString(),
    updatedAt: odpType.updatedAt.toISOString(),
  };
}

export async function listOdpTypes({ search = "" } = {}) {
  const where = {};
  if (search) {
    where.name = { contains: search, mode: "insensitive" };
  }

  const items = await prisma.odpType.findMany({
    where,
    orderBy: [{ name: "asc" }],
  });

  return items.map(serializeOdpType);
}

export async function listOdpTypeOptions() {
  return prisma.odpType.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true },
  });
}

export async function createOdpTypeWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.odpType.findFirst({
      where: { name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(409, "Nama tipe ODP sudah terdaftar.");
    }

    const item = await tx.odpType.create({
      data: {
        name: data.name,
        isActive: data.isActive ?? true,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "ODP_TYPE_CREATED",
      entity: "OdpType",
      entityId: item.id,
      newData: {
        name: item.name,
        isActive: item.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return item;
  });

  return serializeOdpType(created);
}

export async function updateOdpTypeWithAudit({
  actor,
  odpTypeId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.odpType.findUnique({
      where: { id: odpTypeId },
    });

    if (!existing) {
      throw new ServiceError(404, "Tipe ODP tidak ditemukan.");
    }

    const duplicate = await tx.odpType.findFirst({
      where: {
        id: { not: odpTypeId },
        name: { equals: data.name, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(409, "Nama tipe ODP sudah terdaftar.");
    }

    const item = await tx.odpType.update({
      where: { id: odpTypeId },
      data: {
        name: data.name,
        isActive: data.isActive ?? existing.isActive,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "ODP_TYPE_UPDATED",
      entity: "OdpType",
      entityId: item.id,
      oldData: {
        name: existing.name,
        isActive: existing.isActive,
      },
      newData: {
        name: item.name,
        isActive: item.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return item;
  });

  return serializeOdpType(updated);
}

export async function deleteOdpTypeWithAudit({
  actor,
  odpTypeId,
  meta,
}) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.odpType.findUnique({
      where: { id: odpTypeId },
    });

    if (!existing) {
      throw new ServiceError(404, "Tipe ODP tidak ditemukan.");
    }

    await tx.odpType.delete({ where: { id: odpTypeId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "ODP_TYPE_DELETED",
      entity: "OdpType",
      entityId: existing.id,
      oldData: {
        name: existing.name,
        isActive: existing.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: odpTypeId };
}
