import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializeFee(value) {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function serializePackage(pkg) {
  return {
    id: pkg.id,
    name: pkg.name,
    speedMbps: pkg.speedMbps,
    salesFee: serializeFee(pkg.salesFee),
    description: pkg.description,
    isActive: pkg.isActive,
    servicesCount: pkg._count?.services ?? 0,
    createdAt: pkg.createdAt.toISOString(),
    updatedAt: pkg.updatedAt.toISOString(),
  };
}

function serializeCustomerService(service) {
  return {
    id: service.id,
    customerId: service.customerId,
    packageId: service.packageId,
    serviceCode: service.serviceCode,
    status: service.status,
    startedAt: service.startedAt ? service.startedAt.toISOString() : null,
    endedAt: service.endedAt ? service.endedAt.toISOString() : null,
    notes: service.notes,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
    customer: service.customer
      ? {
          id: service.customer.id,
          name: service.customer.name,
          phone: service.customer.phone,
        }
      : null,
    servicePackage: service.servicePackage
      ? {
          id: service.servicePackage.id,
          name: service.servicePackage.name,
          speedMbps: service.servicePackage.speedMbps,
          isActive: service.servicePackage.isActive,
        }
      : null,
  };
}

export async function listServicePackages({ search = "" } = {}) {
  const where = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const packages = await prisma.servicePackage.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      _count: {
        select: { services: true },
      },
    },
  });

  const freeOrder = ["FREE", "FREELITE", "FREEMIUM"];

  return packages
    .sort((a, b) => {
      const indexA = freeOrder.indexOf(a.name);
      const indexB = freeOrder.indexOf(b.name);

      if (indexA !== -1 || indexB !== -1) {
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
      }

      return (
        (a.speedMbps ?? 0) - (b.speedMbps ?? 0) ||
        a.name.localeCompare(b.name)
      );
    })
    .map(serializePackage);
}

export async function createServicePackageWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.servicePackage.findFirst({
      where: { name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    });
    if (duplicate) {
      throw new ServiceError(409, "Nama paket internet sudah terdaftar.");
    }

    const pkg = await tx.servicePackage.create({
      data: {
        name: data.name,
        speedMbps: data.speedMbps ?? null,
        salesFee: data.salesFee ?? 0,
        description: data.description ?? null,
        isActive: data.isActive ?? true,
      },
      include: { _count: { select: { services: true } } },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "SERVICE_PACKAGE_CREATED",
      entity: "ServicePackage",
      entityId: pkg.id,
      newData: {
        name: pkg.name,
        speedMbps: pkg.speedMbps,
        salesFee: serializeFee(pkg.salesFee),
        isActive: pkg.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return pkg;
  });

  return serializePackage(created);
}

export async function updateServicePackageWithAudit({
  actor,
  packageId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.servicePackage.findUnique({
      where: { id: packageId },
    });
    if (!existing) {
      throw new ServiceError(404, "Paket internet tidak ditemukan.");
    }

    const duplicate = await tx.servicePackage.findFirst({
      where: {
        id: { not: packageId },
        name: { equals: data.name, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ServiceError(409, "Nama paket internet sudah digunakan.");
    }

    const pkg = await tx.servicePackage.update({
      where: { id: packageId },
      data: {
        name: data.name,
        speedMbps: data.speedMbps ?? null,
        salesFee: data.salesFee ?? existing.salesFee,
        description: data.description ?? null,
        isActive: data.isActive ?? existing.isActive,
      },
      include: { _count: { select: { services: true } } },
    });

    if (serializeFee(existing.salesFee) !== serializeFee(pkg.salesFee)) {
      await tx.ticket.updateMany({
        where: { type: "INSTALASI", packageId },
        data: { salesFeeSnapshot: pkg.salesFee },
      });

      const legacyNames = [...new Set([existing.name, pkg.name].filter(Boolean))];
      if (legacyNames.length > 0) {
        await tx.ticket.updateMany({
          where: {
            type: "INSTALASI",
            packageId: null,
            packageName: { in: legacyNames },
          },
          data: { salesFeeSnapshot: pkg.salesFee },
        });
      }
    }

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "SERVICE_PACKAGE_UPDATED",
      entity: "ServicePackage",
      entityId: pkg.id,
      oldData: {
        name: existing.name,
        speedMbps: existing.speedMbps,
        salesFee: serializeFee(existing.salesFee),
        isActive: existing.isActive,
      },
      newData: {
        name: pkg.name,
        speedMbps: pkg.speedMbps,
        salesFee: serializeFee(pkg.salesFee),
        isActive: pkg.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return pkg;
  });

  return serializePackage(updated);
}

export async function listCustomerServices({
  search = "",
  customerId = "all",
  status = "all",
  page = 1,
  limit = 10,
} = {}) {
  const where = {};

  if (customerId && customerId !== "all") {
    where.customerId = customerId;
  }

  if (status && status !== "all") {
    where.status = status;
  }

  if (search) {
    where.OR = [
      { serviceCode: { contains: search, mode: "insensitive" } },
      { customer: { name: { contains: search, mode: "insensitive" } } },
      { customer: { phone: { contains: search, mode: "insensitive" } } },
      { servicePackage: { name: { contains: search, mode: "insensitive" } } },
    ];
  }

  const skip = (page - 1) * limit;

  const [items, totalCount, totalAll, activeAll] = await prisma.$transaction([
    prisma.customerService.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: limit,
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        servicePackage: {
          select: { id: true, name: true, speedMbps: true, isActive: true },
        },
      },
    }),
    prisma.customerService.count({ where }),
    prisma.customerService.count(),
    prisma.customerService.count({ where: { status: "AKTIF" } }),
  ]);

  return {
    items: items.map(serializeCustomerService),
    pagination: {
      page,
      limit,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
    summary: {
      total: totalAll,
      active: activeAll,
      inactive: Math.max(0, totalAll - activeAll),
    },
  };
}

export async function createCustomerServiceWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const [customer, pkg] = await Promise.all([
      tx.customer.findUnique({
        where: { id: data.customerId },
        select: { id: true, name: true },
      }),
      tx.servicePackage.findUnique({
        where: { id: data.packageId },
        select: { id: true, name: true, isActive: true },
      }),
    ]);

    if (!customer) {
      throw new ServiceError(404, "Pelanggan tidak ditemukan.");
    }
    if (!pkg) {
      throw new ServiceError(404, "Paket internet tidak ditemukan.");
    }
    if (!pkg.isActive) {
      throw new ServiceError(409, "Paket internet tidak aktif.");
    }

    if (data.serviceCode) {
      const duplicateCode = await tx.customerService.findFirst({
        where: { serviceCode: { equals: data.serviceCode, mode: "insensitive" } },
        select: { id: true },
      });
      if (duplicateCode) {
        throw new ServiceError(409, "Kode layanan sudah digunakan.");
      }
    }

    const service = await tx.customerService.create({
      data: {
        customerId: data.customerId,
        packageId: data.packageId,
        serviceCode: data.serviceCode ?? null,
        status: data.status || "AKTIF",
        startedAt: data.startedAt ?? null,
        endedAt: data.endedAt ?? null,
        notes: data.notes ?? null,
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        servicePackage: {
          select: { id: true, name: true, speedMbps: true, isActive: true },
        },
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "CUSTOMER_SERVICE_CREATED",
      entity: "CustomerService",
      entityId: service.id,
      newData: {
        customerId: service.customerId,
        customerName: customer.name,
        packageId: service.packageId,
        packageName: pkg.name,
        serviceCode: service.serviceCode,
        status: service.status,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return service;
  });

  return serializeCustomerService(created);
}

export async function updateCustomerServiceWithAudit({
  actor,
  serviceId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.customerService.findUnique({
      where: { id: serviceId },
    });
    if (!existing) {
      throw new ServiceError(404, "Layanan pelanggan tidak ditemukan.");
    }

    const [customer, pkg] = await Promise.all([
      tx.customer.findUnique({
        where: { id: data.customerId },
        select: { id: true, name: true },
      }),
      tx.servicePackage.findUnique({
        where: { id: data.packageId },
        select: { id: true, name: true },
      }),
    ]);

    if (!customer) {
      throw new ServiceError(404, "Pelanggan tidak ditemukan.");
    }
    if (!pkg) {
      throw new ServiceError(404, "Paket internet tidak ditemukan.");
    }

    if (data.serviceCode) {
      const duplicateCode = await tx.customerService.findFirst({
        where: {
          id: { not: serviceId },
          serviceCode: { equals: data.serviceCode, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicateCode) {
        throw new ServiceError(409, "Kode layanan sudah digunakan.");
      }
    }

    const service = await tx.customerService.update({
      where: { id: serviceId },
      data: {
        customerId: data.customerId,
        packageId: data.packageId,
        serviceCode: data.serviceCode ?? null,
        status: data.status || existing.status,
        startedAt: data.startedAt ?? null,
        endedAt: data.endedAt ?? null,
        notes: data.notes ?? null,
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        servicePackage: {
          select: { id: true, name: true, speedMbps: true, isActive: true },
        },
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "CUSTOMER_SERVICE_UPDATED",
      entity: "CustomerService",
      entityId: service.id,
      oldData: {
        customerId: existing.customerId,
        packageId: existing.packageId,
        serviceCode: existing.serviceCode,
        status: existing.status,
      },
      newData: {
        customerId: service.customerId,
        packageId: service.packageId,
        serviceCode: service.serviceCode,
        status: service.status,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return service;
  });

  return serializeCustomerService(updated);
}

export async function getServiceFormOptions() {
  const [customers, packages] = await Promise.all([
    prisma.customer.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, phone: true },
    }),
    prisma.servicePackage.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, speedMbps: true },
    }),
  ]);

  return { customers, packages };
}

export async function deleteServicePackageWithAudit({
  actor,
  packageId,
  meta,
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.servicePackage.findUnique({
      where: { id: packageId },
      select: { id: true, name: true, speedMbps: true },
    });

    if (!existing) {
      throw new ServiceError(404, "Paket internet tidak ditemukan.");
    }

    await tx.customer.updateMany({
      where: { packageId },
      data: { packageId: null },
    });
    await tx.customerService.updateMany({
      where: { packageId },
      data: { packageId: null },
    });
    await tx.ticket.updateMany({
      where: { packageId },
      data: { packageId: null },
    });

    await tx.servicePackage.delete({ where: { id: packageId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "SERVICE_PACKAGE_DELETED",
      entity: "ServicePackage",
      entityId: existing.id,
      oldData: {
        name: existing.name,
        speedMbps: existing.speedMbps,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return { id: packageId, name: existing.name };
  });
}
