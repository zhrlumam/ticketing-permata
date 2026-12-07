import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializeDecimal(value) {
  if (value === null || value === undefined) return null;
  return value.toString();
}

function serializeServiceItem(service) {
  return {
    id: service.id,
    serviceCode: service.serviceCode,
    status: service.status,
    startedAt: service.startedAt ? service.startedAt.toISOString() : null,
    endedAt: service.endedAt ? service.endedAt.toISOString() : null,
    notes: service.notes,
    packageId: service.packageId,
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
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
    servicesCount: customer._count?.services ?? customer.services?.length ?? 0,
    ticketsCount: customer._count?.tickets ?? 0,
    ...(customer.services
      ? { services: customer.services.map(serializeServiceItem) }
      : {}),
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
        include: {
          _count: {
            select: { services: true, tickets: true },
          },
          servicePackage: {
            select: { id: true, name: true, speedMbps: true, isActive: true },
          },
        },
      }),
      prisma.customer.count({ where }),
      prisma.customer.count(),
      prisma.customer.count({
        where: {
          OR: [
            { packageId: { not: null } },
            { services: { some: { status: "AKTIF" } } },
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
      withActiveService: withPackage,
      withoutService: Math.max(0, totalAll - withPackage),
    },
  };
}

export async function getCustomerDetailById(customerId) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      _count: {
        select: { services: true, tickets: true },
      },
      servicePackage: {
        select: { id: true, name: true, speedMbps: true, isActive: true },
      },
      services: {
        orderBy: { createdAt: "desc" },
        include: {
          servicePackage: {
            select: {
              id: true,
              name: true,
              speedMbps: true,
              isActive: true,
            },
          },
        },
      },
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

    const customer = await tx.customer.create({
      data: {
        customerCode: data.customerCode ?? null,
        name: data.name,
        ...(data.packageId
          ? { servicePackage: { connect: { id: data.packageId } } }
          : {}),
        packageName: data.packageName ?? null,
        phone: data.phone ?? null,
        nik: data.nik ?? null,
        address: data.address ?? null,
        mapUrl: data.mapUrl ?? null,
        longitude: data.longitude ?? null,
        latitude: data.latitude ?? null,
      },
      include: {
        _count: { select: { services: true, tickets: true } },
        servicePackage: {
          select: { id: true, name: true, speedMbps: true, isActive: true },
        },
      },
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

    const customer = await tx.customer.update({
      where: { id: customerId },
      data: {
        customerCode: data.customerCode ?? null,
        name: data.name,
        ...(data.packageId
          ? { servicePackage: { connect: { id: data.packageId } } }
          : {}),
        packageName: data.packageName ?? null,
        phone: data.phone ?? null,
        nik: data.nik ?? null,
        address: data.address ?? null,
        mapUrl: data.mapUrl ?? null,
        longitude: data.longitude ?? null,
        latitude: data.latitude ?? null,
      },
      include: {
        _count: { select: { services: true, tickets: true } },
        servicePackage: {
          select: { id: true, name: true, speedMbps: true, isActive: true },
        },
      },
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
        phone: existing.phone,
        nik: existing.nik,
        address: existing.address,
        mapUrl: existing.mapUrl,
      },
      newData: {
        customerCode: customer.customerCode,
        name: customer.name,
        packageId: customer.packageId,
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
  }));
}
