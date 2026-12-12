import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializeResellerAreas(reseller) {
  const areas = (reseller.areas || [])
    .map((link) => link.area)
    .filter(Boolean)
    .map((area) => ({
      id: area.id,
      code: area.code,
      name: area.name,
    }))
    .sort((a, b) => a.code.localeCompare(b.code));

  return {
    areas,
    areaIds: areas.map((area) => area.id),
  };
}

function serializeReseller(reseller) {
  return {
    id: reseller.id,
    name: reseller.name,
    ...serializeResellerAreas(reseller),
    customersCount: reseller._count?.customers ?? 0,
    installationTicketsCount: reseller._count?.installationTickets ?? 0,
    createdAt: reseller.createdAt.toISOString(),
    updatedAt: reseller.updatedAt.toISOString(),
  };
}

const RESELLER_INCLUDE = {
  areas: {
    select: {
      area: { select: { id: true, code: true, name: true } },
    },
  },
  _count: { select: { customers: true, installationTickets: true } },
};

export async function listResellers({ search = "", areaId = "all" } = {}) {
  const where = {};

  if (areaId && areaId !== "all") {
    where.areas = { some: { areaId } };
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      {
        areas: {
          some: {
            area: { code: { contains: search, mode: "insensitive" } },
          },
        },
      },
      {
        areas: {
          some: {
            area: { name: { contains: search, mode: "insensitive" } },
          },
        },
      },
    ];
  }

  const resellers = await prisma.reseller.findMany({
    where,
    orderBy: [{ name: "asc" }],
    include: RESELLER_INCLUDE,
  });

  return resellers.map(serializeReseller);
}

export async function listResellerOptions({ areaId } = {}) {
  const where = {};
  if (areaId) {
    where.areas = { some: { areaId } };
  }

  const resellers = await prisma.reseller.findMany({
    where,
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      name: true,
      areas: {
        select: {
          area: { select: { id: true, code: true, name: true } },
        },
      },
    },
  });

  return resellers.map((reseller) => ({
    id: reseller.id,
    name: reseller.name,
    ...serializeResellerAreas(reseller),
  }));
}

async function ensureAreasExist(tx, areaIds) {
  const uniqueAreaIds = [...new Set(areaIds)];
  const areas = await tx.area.findMany({
    where: { id: { in: uniqueAreaIds } },
    select: { id: true },
  });

  if (areas.length !== uniqueAreaIds.length) {
    throw new ServiceError(404, "Sebagian area tidak ditemukan.");
  }

  return uniqueAreaIds;
}

export async function createResellerWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const areaIds = await ensureAreasExist(tx, data.areaIds);

    const duplicate = await tx.reseller.findFirst({
      where: { name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(409, "Nama reseller sudah terdaftar.");
    }

    const reseller = await tx.reseller.create({
      data: {
        name: data.name,
        areas: {
          create: areaIds.map((areaId) => ({
            area: { connect: { id: areaId } },
          })),
        },
      },
      include: RESELLER_INCLUDE,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "RESELLER_CREATED",
      entity: "Reseller",
      entityId: reseller.id,
      newData: {
        name: reseller.name,
        areaIds,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return reseller;
  });

  return serializeReseller(created);
}

export async function updateResellerWithAudit({
  actor,
  resellerId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.reseller.findUnique({
      where: { id: resellerId },
      select: {
        id: true,
        name: true,
        areas: { select: { areaId: true } },
      },
    });

    if (!existing) {
      throw new ServiceError(404, "Reseller tidak ditemukan.");
    }

    const areaIds = await ensureAreasExist(tx, data.areaIds);

    const duplicate = await tx.reseller.findFirst({
      where: {
        id: { not: resellerId },
        name: { equals: data.name, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(409, "Nama reseller sudah terdaftar.");
    }

    const reseller = await tx.reseller.update({
      where: { id: resellerId },
      data: {
        name: data.name,
        areas: {
          deleteMany: {},
          create: areaIds.map((areaId) => ({
            area: { connect: { id: areaId } },
          })),
        },
      },
      include: RESELLER_INCLUDE,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "RESELLER_UPDATED",
      entity: "Reseller",
      entityId: reseller.id,
      oldData: {
        name: existing.name,
        areaIds: existing.areas.map((link) => link.areaId),
      },
      newData: {
        name: reseller.name,
        areaIds,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return reseller;
  });

  return serializeReseller(updated);
}

export async function deleteResellerWithAudit({
  actor,
  resellerId,
  force = false,
  meta,
}) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.reseller.findUnique({
      where: { id: resellerId },
      include: {
        areas: { select: { areaId: true } },
        _count: {
          select: { customers: true, installationTickets: true },
        },
      },
    });

    if (!existing) {
      throw new ServiceError(404, "Reseller tidak ditemukan.");
    }

    if (
      !force &&
      (existing._count.customers > 0 ||
        existing._count.installationTickets > 0)
    ) {
      throw new ServiceError(
        409,
        "Reseller tidak dapat dihapus karena masih memiliki pelanggan atau tiket Instalasi."
      );
    }

    if (force) {
      await tx.customer.updateMany({
        where: { resellerId },
        data: { resellerId: null },
      });
      await tx.ticketInstallation.updateMany({
        where: { resellerId },
        data: { resellerId: null },
      });
    }

    await tx.reseller.delete({ where: { id: resellerId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "RESELLER_DELETED",
      entity: "Reseller",
      entityId: existing.id,
      oldData: {
        name: existing.name,
        areaIds: existing.areas.map((link) => link.areaId),
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: resellerId };
}
