import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializeDecimal(value) {
  if (value === null || value === undefined) return null;
  return value.toString();
}

const CUSTOMER_RELATIONS = {
  _count: {
    select: { tickets: true },
  },
  servicePackage: {
    select: { id: true, name: true, speedMbps: true, isActive: true },
  },
  area: {
    select: { id: true, code: true, name: true },
  },
  reseller: {
    select: {
      id: true,
      name: true,
      areas: {
        select: {
          area: { select: { id: true, code: true, name: true } },
        },
      },
    },
  },
};

function serializeCustomerReseller(reseller) {
  if (!reseller) return null;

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
    id: reseller.id,
    name: reseller.name,
    areas,
    areaIds: areas.map((area) => area.id),
  };
}

export function serializeCustomer(customer) {
  return {
    id: customer.id,
    customerCode: customer.customerCode || null,
    name: customer.name,
    phone: customer.phone,
    nik: customer.nik,
    address: customer.address,
    mapUrl: customer.mapUrl,
    longitude: serializeDecimal(customer.longitude),
    latitude: serializeDecimal(customer.latitude),
    packageId: customer.packageId || null,
    packageName: customer.packageName || customer.servicePackage?.name || null,
    servicePackage: customer.servicePackage
      ? {
          id: customer.servicePackage.id,
          name: customer.servicePackage.name,
          speedMbps: customer.servicePackage.speedMbps,
          isActive: customer.servicePackage.isActive,
        }
      : null,
    areaId: customer.areaId || null,
    area: customer.area
      ? {
          id: customer.area.id,
          code: customer.area.code,
          name: customer.area.name,
        }
      : null,
    resellerId: customer.resellerId || null,
    reseller: serializeCustomerReseller(customer.reseller),
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
    ticketsCount: customer._count?.tickets ?? 0,
  };
}

export async function listCustomers({ search = "", page = 1, limit = 10 }) {
  const where = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { customerCode: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
      { nik: { contains: search, mode: "insensitive" } },
      { address: { contains: search, mode: "insensitive" } },
      { area: { code: { contains: search, mode: "insensitive" } } },
      { area: { name: { contains: search, mode: "insensitive" } } },
      { reseller: { name: { contains: search, mode: "insensitive" } } },
    ];
  }

  const skip = (page - 1) * limit;

  const [items, totalCount, totalAll, withPackage] =
    await prisma.$transaction([
      prisma.customer.findMany({
        where,
        orderBy: [{ name: "asc" }, { createdAt: "desc" }],
        skip,
        take: limit,
        include: CUSTOMER_RELATIONS,
      }),
      prisma.customer.count({ where }),
      prisma.customer.count(),
      prisma.customer.count({
        where: {
          OR: [
            { packageId: { not: null } },
            { packageName: { not: null } },
          ],
        },
      }),
    ]);

  return {
    items: items.map(serializeCustomer),
    pagination: {
      page,
      limit,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
    summary: {
      total: totalAll,
      withPackage,
      withoutPackage: Math.max(0, totalAll - withPackage),
    },
  };
}

export async function getCustomerDetailById(customerId) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      ...CUSTOMER_RELATIONS,
      tickets: {
        orderBy: [{ ticketDate: "desc" }, { createdAt: "desc" }],
        take: 10,
        select: {
          id: true,
          ticketNumber: true,
          periodKey: true,
          type: true,
          status: true,
          ticketDate: true,
          packageName: true,
        },
      },
    },
  });

  if (!customer) {
    return null;
  }

  return {
    ...serializeCustomer(customer),
    recentTickets: customer.tickets.map((ticket) => ({
      ...ticket,
      ticketDate: ticket.ticketDate.toISOString(),
    })),
  };
}

async function resolveCustomerScope(tx, { areaId, resellerId }) {
  let resolvedAreaId = areaId ?? null;
  const resolvedResellerId = resellerId ?? null;

  if (resolvedResellerId) {
    const reseller = await tx.reseller.findUnique({
      where: { id: resolvedResellerId },
      select: {
        id: true,
        areas: { select: { areaId: true } },
      },
    });

    if (!reseller) {
      throw new ServiceError(404, "Reseller tidak ditemukan.");
    }

    const resellerAreaIds = reseller.areas.map((link) => link.areaId);

    if (resolvedAreaId) {
      if (!resellerAreaIds.includes(resolvedAreaId)) {
        throw new ServiceError(
          409,
          "Area pelanggan bukan area yang dilayani reseller."
        );
      }
    } else if (resellerAreaIds.length === 1) {
      resolvedAreaId = resellerAreaIds[0];
    } else if (resellerAreaIds.length > 1) {
      throw new ServiceError(
        400,
        "Area pelanggan wajib dipilih karena reseller melayani beberapa area."
      );
    }
  }

  if (resolvedAreaId) {
    const area = await tx.area.findUnique({
      where: { id: resolvedAreaId },
      select: { id: true },
    });

    if (!area) {
      throw new ServiceError(404, "Area tidak ditemukan.");
    }
  }

  return {
    areaId: resolvedAreaId,
    resellerId: resolvedResellerId,
  };
}

export async function createCustomerWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    if (data.customerCode) {
      const dupCode = await tx.customer.findFirst({
        where: { customerCode: { equals: data.customerCode, mode: "insensitive" } },
        select: { id: true },
      });
      if (dupCode) {
        throw new ServiceError(409, "Kode pelanggan sudah digunakan.");
      }
    }

    if (data.packageId) {
      const pkg = await tx.servicePackage.findUnique({
        where: { id: data.packageId },
        select: { id: true },
      });
      if (!pkg) {
        throw new ServiceError(404, "Paket internet tidak ditemukan.");
      }
    }

    const scope = await resolveCustomerScope(tx, data);

    const customer = await tx.customer.create({
      data: {
        customerCode: data.customerCode ?? null,
        name: data.name,
        ...(data.packageId
          ? { servicePackage: { connect: { id: data.packageId } } }
          : {}),
        ...(scope.areaId ? { area: { connect: { id: scope.areaId } } } : {}),
        ...(scope.resellerId
          ? { reseller: { connect: { id: scope.resellerId } } }
          : {}),
        packageName: data.packageName ?? null,
        phone: data.phone ?? null,
        nik: data.nik ?? null,
        address: data.address ?? null,
        mapUrl: data.mapUrl ?? null,
        longitude: data.longitude ?? null,
        latitude: data.latitude ?? null,
      },
      include: CUSTOMER_RELATIONS,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "CUSTOMER_CREATED",
      entity: "Customer",
      entityId: customer.id,
      newData: {
        customerCode: customer.customerCode,
        name: customer.name,
        packageId: customer.packageId,
        areaId: customer.areaId,
        resellerId: customer.resellerId,
        phone: customer.phone,
        nik: customer.nik,
        address: customer.address,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return customer;
  });

  return serializeCustomer(created);
}

export async function updateCustomerWithAudit({
  actor,
  customerId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findUnique({
      where: { id: customerId },
    });

    if (!existing) {
      throw new ServiceError(404, "Pelanggan tidak ditemukan.");
    }

    if (data.customerCode) {
      const dupCode = await tx.customer.findFirst({
        where: {
          id: { not: customerId },
          customerCode: { equals: data.customerCode, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (dupCode) {
        throw new ServiceError(409, "Kode pelanggan sudah digunakan.");
      }
    }

    if (data.packageId) {
      const pkg = await tx.servicePackage.findUnique({
        where: { id: data.packageId },
        select: { id: true },
      });
      if (!pkg) {
        throw new ServiceError(404, "Paket internet tidak ditemukan.");
      }
    }

    const scope = await resolveCustomerScope(tx, data);

    const customer = await tx.customer.update({
      where: { id: customerId },
      data: {
        customerCode: data.customerCode ?? null,
        name: data.name,
        ...(data.packageId
          ? { servicePackage: { connect: { id: data.packageId } } }
          : { servicePackage: { disconnect: true } }),
        area: scope.areaId
          ? { connect: { id: scope.areaId } }
          : { disconnect: true },
        reseller: scope.resellerId
          ? { connect: { id: scope.resellerId } }
          : { disconnect: true },
        packageName: data.packageName ?? null,
        phone: data.phone ?? null,
        nik: data.nik ?? null,
        address: data.address ?? null,
        mapUrl: data.mapUrl ?? null,
        longitude: data.longitude ?? null,
        latitude: data.latitude ?? null,
      },
      include: CUSTOMER_RELATIONS,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "CUSTOMER_UPDATED",
      entity: "Customer",
      entityId: customer.id,
      oldData: {
        customerCode: existing.customerCode,
        name: existing.name,
        packageId: existing.packageId,
        areaId: existing.areaId,
        resellerId: existing.resellerId,
        phone: existing.phone,
        nik: existing.nik,
        address: existing.address,
        mapUrl: existing.mapUrl,
      },
      newData: {
        customerCode: customer.customerCode,
        name: customer.name,
        packageId: customer.packageId,
        areaId: customer.areaId,
        resellerId: customer.resellerId,
        phone: customer.phone,
        nik: customer.nik,
        address: customer.address,
        mapUrl: customer.mapUrl,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return customer;
  });

  return serializeCustomer(updated);
}

/**
 * Mengambil opsi pelanggan beserta paket internetnya untuk dropdown form tiket.
 * Pencarian mendukung nama, kode pelanggan, atau nomor WhatsApp.
 */
export async function searchTicketCustomerOptions({
  search = "",
  customerId = "",
  limit = 50,
} = {}) {
  const where = {};
  if (customerId) {
    where.id = customerId;
  } else if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { customerCode: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
    ];
  }

  const customers = await prisma.customer.findMany({
    where,
    orderBy: [{ name: "asc" }],
    take: customerId ? 1 : limit,
    select: {
      id: true,
      customerCode: true,
      name: true,
      phone: true,
      nik: true,
      address: true,
      mapUrl: true,
      longitude: true,
      latitude: true,
      packageId: true,
      packageName: true,
      areaId: true,
      resellerId: true,
      area: { select: { id: true, code: true, name: true } },
      reseller: {
        select: {
          id: true,
          name: true,
          areas: {
            select: {
              area: { select: { id: true, code: true, name: true } },
            },
          },
        },
      },
      servicePackage: {
        select: {
          id: true,
          name: true,
          speedMbps: true,
        },
      },
    },
  });

  return customers.map((customer) => ({
    id: customer.id,
    customerCode: customer.customerCode || null,
    name: customer.name,
    phone: customer.phone,
    nik: customer.nik,
    address: customer.address,
    mapUrl: customer.mapUrl,
    longitude: serializeDecimal(customer.longitude),
    latitude: serializeDecimal(customer.latitude),
    packageId: customer.packageId || null,
    packageName: customer.packageName || customer.servicePackage?.name || null,
    speedMbps: customer.servicePackage?.speedMbps ?? null,
    areaId: customer.areaId || null,
    areaCode: customer.area?.code || null,
    areaName: customer.area?.name || null,
    resellerId: customer.resellerId || null,
    resellerName: customer.reseller?.name || null,
    resellerAreaCodes: (customer.reseller?.areas || [])
      .map((link) => link.area?.code)
      .filter(Boolean),
  }));
}
