import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { supportsServiceCategory } from "@/lib/service-item-constants";
import { ServiceError } from "@/lib/service-error";

const TYPE_ORDER = [
  "MAINTENANCE",
  "PEMELIHARAAN",
  "LAPORAN_KHUSUS",
  "INSTALASI",
  "TERMINASI",
];

function serializeServiceItem(item) {
  return {
    id: item.id,
    type: item.type,
    name: item.name,
    category: item.category || null,
    isActive: item.isActive,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function sortServiceItems(items) {
  return items.sort((a, b) => {
    const typeIndexA = TYPE_ORDER.indexOf(a.type);
    const typeIndexB = TYPE_ORDER.indexOf(b.type);

    if (typeIndexA !== typeIndexB) {
      return typeIndexA - typeIndexB;
    }

    return a.name.localeCompare(b.name);
  });
}

export async function listServiceItems({ search = "", type = "all" } = {}) {
  const where = {};

  if (type && type !== "all") {
    where.type = type;
  }

  if (search) {
    where.name = { contains: search, mode: "insensitive" };
  }

  const items = await prisma.serviceItem.findMany({ where });

  return sortServiceItems(items).map(serializeServiceItem);
}

export async function listServiceItemOptions({ type } = {}) {
  const where = { isActive: true };
  if (type) {
    where.type = type;
  }

  const items = await prisma.serviceItem.findMany({
    where,
    select: { id: true, type: true, name: true },
  });

  return sortServiceItems(items);
}

export async function createServiceItemWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.serviceItem.findFirst({
      where: {
        type: data.type,
        name: { equals: data.name, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(
        409,
        "Nama layanan sudah terdaftar pada jenis tiket tersebut."
      );
    }

    const item = await tx.serviceItem.create({
      data: {
        type: data.type,
        name: data.name,
        category: supportsServiceCategory(data.type)
          ? data.category ?? null
          : null,
        isActive: data.isActive ?? true,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "SERVICE_ITEM_CREATED",
      entity: "ServiceItem",
      entityId: item.id,
      newData: {
        type: item.type,
        name: item.name,
        category: item.category,
        isActive: item.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return item;
  });

  return serializeServiceItem(created);
}

export async function updateServiceItemWithAudit({
  actor,
  serviceItemId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.serviceItem.findUnique({
      where: { id: serviceItemId },
    });

    if (!existing) {
      throw new ServiceError(404, "Layanan tidak ditemukan.");
    }

    const duplicate = await tx.serviceItem.findFirst({
      where: {
        id: { not: serviceItemId },
        type: data.type,
        name: { equals: data.name, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(
        409,
        "Nama layanan sudah terdaftar pada jenis tiket tersebut."
      );
    }

    const item = await tx.serviceItem.update({
      where: { id: serviceItemId },
      data: {
        type: data.type,
        name: data.name,
        category: supportsServiceCategory(data.type)
          ? data.category ?? null
          : null,
        isActive: data.isActive ?? existing.isActive,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "SERVICE_ITEM_UPDATED",
      entity: "ServiceItem",
      entityId: item.id,
      oldData: {
        type: existing.type,
        name: existing.name,
        category: existing.category,
        isActive: existing.isActive,
      },
      newData: {
        type: item.type,
        name: item.name,
        category: item.category,
        isActive: item.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return item;
  });

  return serializeServiceItem(updated);
}

export async function deleteServiceItemWithAudit({
  actor,
  serviceItemId,
  meta,
}) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.serviceItem.findUnique({
      where: { id: serviceItemId },
    });

    if (!existing) {
      throw new ServiceError(404, "Layanan tidak ditemukan.");
    }

    await tx.serviceItem.delete({ where: { id: serviceItemId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "SERVICE_ITEM_DELETED",
      entity: "ServiceItem",
      entityId: existing.id,
      oldData: {
        type: existing.type,
        name: existing.name,
        category: existing.category,
        isActive: existing.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: serviceItemId };
}
