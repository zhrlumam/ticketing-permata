import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";
import { PEMELIHARAAN_OBJECT_OPTIONS } from "@/lib/ticket-constants";

function serializeMaintenanceObject(item) {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    isActive: item.isActive,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function normalizeMaintenanceObjectCode(input) {
  return String(input || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

let seedPromise = null;

/**
 * Memastikan tabel MaintenanceObject terisi default jika masih kosong.
 */
export async function ensureDefaultMaintenanceObjects() {
  if (!seedPromise) {
    seedPromise = (async () => {
      const count = await prisma.maintenanceObject.count();
      if (count > 0) return;
      await prisma.maintenanceObject.createMany({
        data: PEMELIHARAAN_OBJECT_OPTIONS.map((opt) => ({
          code: opt.value,
          name: opt.label,
          isActive: true,
        })),
        skipDuplicates: true,
      });
    })().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

export async function listMaintenanceObjects({ search = "" } = {}) {
  await ensureDefaultMaintenanceObjects();

  const where = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { code: { contains: search, mode: "insensitive" } },
    ];
  }

  const items = await prisma.maintenanceObject.findMany({
    where,
    orderBy: [{ name: "asc" }],
  });

  return items.map(serializeMaintenanceObject);
}

export async function listMaintenanceObjectOptions() {
  await ensureDefaultMaintenanceObjects();

  const items = await prisma.maintenanceObject.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }],
    select: { code: true, name: true },
  });

  return items.map((item) => ({
    value: item.code,
    label: item.name,
  }));
}

export async function createMaintenanceObjectWithAudit({ actor, data, meta }) {
  await ensureDefaultMaintenanceObjects();

  const code =
    normalizeMaintenanceObjectCode(data.code) ||
    normalizeMaintenanceObjectCode(data.name);

  if (!code) {
    throw new ServiceError(400, "Kode objek tidak valid.");
  }

  const created = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.maintenanceObject.findFirst({
      where: {
        OR: [
          { name: { equals: data.name, mode: "insensitive" } },
          { code: { equals: code, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(
        409,
        "Nama atau kode objek pemeliharaan sudah terdaftar."
      );
    }

    const item = await tx.maintenanceObject.create({
      data: {
        code,
        name: data.name,
        isActive: data.isActive ?? true,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "MAINTENANCE_OBJECT_CREATED",
      entity: "MaintenanceObject",
      entityId: item.id,
      newData: {
        code: item.code,
        name: item.name,
        isActive: item.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return item;
  });

  return serializeMaintenanceObject(created);
}

export async function updateMaintenanceObjectWithAudit({
  actor,
  objectId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.maintenanceObject.findUnique({
      where: { id: objectId },
    });

    if (!existing) {
      throw new ServiceError(404, "Objek pemeliharaan tidak ditemukan.");
    }

    const nextCode =
      normalizeMaintenanceObjectCode(data.code) || existing.code;

    const duplicate = await tx.maintenanceObject.findFirst({
      where: {
        id: { not: objectId },
        OR: [
          { name: { equals: data.name, mode: "insensitive" } },
          { code: { equals: nextCode, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(
        409,
        "Nama atau kode objek pemeliharaan sudah terdaftar."
      );
    }

    const item = await tx.maintenanceObject.update({
      where: { id: objectId },
      data: {
        code: nextCode,
        name: data.name,
        isActive: data.isActive ?? existing.isActive,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "MAINTENANCE_OBJECT_UPDATED",
      entity: "MaintenanceObject",
      entityId: item.id,
      oldData: {
        code: existing.code,
        name: existing.name,
        isActive: existing.isActive,
      },
      newData: {
        code: item.code,
        name: item.name,
        isActive: item.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return item;
  });

  return serializeMaintenanceObject(updated);
}

export async function deleteMaintenanceObjectWithAudit({
  actor,
  objectId,
  meta,
}) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.maintenanceObject.findUnique({
      where: { id: objectId },
    });

    if (!existing) {
      throw new ServiceError(404, "Objek pemeliharaan tidak ditemukan.");
    }

    await tx.maintenanceObject.delete({ where: { id: objectId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "MAINTENANCE_OBJECT_DELETED",
      entity: "MaintenanceObject",
      entityId: existing.id,
      oldData: {
        code: existing.code,
        name: existing.name,
        isActive: existing.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: objectId };
}
