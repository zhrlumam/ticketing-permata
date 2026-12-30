import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

function serializeDecimal(value) {
  if (value === null || value === undefined) return null;
  return value.toString();
}

function normalizeCustomerCode(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return normalized.length > 0 ? normalized : null;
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
    housePhotoUrl: customer.housePhotoPath
      ? `/api/customers/${customer.id}/house-photo/file${
          customer.housePhotoUpdatedAt
            ? `?v=${encodeURIComponent(
                customer.housePhotoUpdatedAt.toISOString()
              )}`
            : ""
        }`
      : null,
    housePhotoUpdatedAt: customer.housePhotoUpdatedAt
      ? customer.housePhotoUpdatedAt.toISOString()
      : null,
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

function extractPackageSpeedMbps(customer) {
  if (typeof customer.servicePackage?.speedMbps === "number") {
    return customer.servicePackage.speedMbps;
  }
  const match = String(customer.packageName || "").match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1].replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

export async function listCustomers({
  search = "",
  page = 1,
  limit = 10,
  sortBy = "name",
  sortOrder = "asc",
  packageStatus = "all",
}) {
  const where = {};
  const andFilters = [];

  if (search) {
    andFilters.push({
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { customerCode: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
        { nik: { contains: search, mode: "insensitive" } },
        { address: { contains: search, mode: "insensitive" } },
        { area: { code: { contains: search, mode: "insensitive" } } },
        { area: { name: { contains: search, mode: "insensitive" } } },
        { reseller: { name: { contains: search, mode: "insensitive" } } },
      ],
    });
  }

  if (packageStatus === "without") {
    andFilters.push({
      AND: [
        { packageId: null },
        { OR: [{ packageName: null }, { packageName: "" }] },
      ],
    });
  } else if (packageStatus === "with") {
    andFilters.push({
      OR: [
        { packageId: { not: null } },
        { AND: [{ packageName: { not: null } }, { packageName: { not: "" } }] },
      ],
    });
  }

  if (andFilters.length > 0) {
    where.AND = andFilters;
  }

  const skip = (page - 1) * limit;

  let items;
  let totalCount;
  let totalAll;
  let withPackage;

  if (sortBy === "package") {
    const [allMatching, totalAllCount, withPackageCount] =
      await prisma.$transaction([
        prisma.customer.findMany({
          where,
          select: {
            id: true,
            name: true,
            packageName: true,
            servicePackage: { select: { speedMbps: true } },
          },
        }),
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

    allMatching.sort((a, b) => {
      const speedA = extractPackageSpeedMbps(a);
      const speedB = extractPackageSpeedMbps(b);
      if (speedA === null && speedB === null) {
        return a.name.localeCompare(b.name, "id");
      }
      if (speedA === null) return 1;
      if (speedB === null) return -1;
      if (speedA !== speedB) {
        return sortOrder === "desc" ? speedB - speedA : speedA - speedB;
      }
      return a.name.localeCompare(b.name, "id");
    });

    totalCount = allMatching.length;
    totalAll = totalAllCount;
    withPackage = withPackageCount;

    const pageIds = allMatching.slice(skip, skip + limit).map((c) => c.id);
    if (pageIds.length === 0) {
      items = [];
    } else {
      const fetched = await prisma.customer.findMany({
        where: { id: { in: pageIds } },
        include: CUSTOMER_RELATIONS,
      });
      const byId = new Map(fetched.map((item) => [item.id, item]));
      items = pageIds.map((id) => byId.get(id)).filter(Boolean);
    }
  } else {
    const orderBy = [{ name: sortOrder }, { createdAt: "desc" }];

    [items, totalCount, totalAll, withPackage] = await prisma.$transaction([
      prisma.customer.findMany({
        where,
        orderBy,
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
  }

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

  // Riwayat material yang pernah dipakai pelanggan, diambil dari seluruh
  // tiket yang terhubung ke pelanggan ini (terbaru lebih dulu).
  const materialUsageWhere = { ticket: { customerId } };
  const [materialUsages, materialHistoryCount] = await Promise.all([
    prisma.ticketMaterialUsage.findMany({
      where: materialUsageWhere,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: {
        id: true,
        source: true,
        quantity: true,
        notes: true,
        deductedAt: true,
        createdAt: true,
        materialName: true,
        unit: true,
        item: {
          select: {
            id: true,
            code: true,
            name: true,
            unit: true,
            category: { select: { name: true } },
          },
        },
        location: {
          select: {
            id: true,
            code: true,
            name: true,
            type: true,
          },
        },
        reseller: { select: { id: true, name: true } },
        ticket: {
          select: {
            id: true,
            ticketNumber: true,
            periodKey: true,
            type: true,
            status: true,
            ticketDate: true,
            completedAt: true,
          },
        },
      },
    }),
    prisma.ticketMaterialUsage.count({ where: materialUsageWhere }),
  ]);

  return {
    ...serializeCustomer(customer),
    recentTickets: customer.tickets.map((ticket) => ({
      ...ticket,
      ticketDate: ticket.ticketDate.toISOString(),
    })),
    materialHistoryCount,
    materialHistory: materialUsages.map((usage) => ({
      id: usage.id,
      source: usage.source || "GUDANG_KANTOR",
      sourceLabel:
        usage.source === "RESELLER" ? "Gudang Reseller" : "Gudang Kantor",
      quantity: serializeDecimal(usage.quantity),
      notes: usage.notes || null,
      deductedAt: usage.deductedAt ? usage.deductedAt.toISOString() : null,
      createdAt: usage.createdAt.toISOString(),
      item: usage.item
        ? {
            id: usage.item.id,
            code: usage.item.code,
            name: usage.item.name,
            unit: usage.unit || usage.item.unit,
            categoryName: usage.item.category?.name || null,
          }
        : null,
      materialName: usage.materialName || usage.item?.name || null,
      location: usage.location
        ? {
            id: usage.location.id,
            code: usage.location.code,
            name: usage.location.name,
            type: usage.location.type,
          }
        : null,
      reseller: usage.reseller
        ? { id: usage.reseller.id, name: usage.reseller.name }
        : null,
      ticket: usage.ticket
        ? {
            id: usage.ticket.id,
            ticketNumber: usage.ticket.ticketNumber,
            periodKey: usage.ticket.periodKey,
            type: usage.ticket.type,
            status: usage.ticket.status,
            ticketDate: usage.ticket.ticketDate.toISOString(),
            completedAt: usage.ticket.completedAt
              ? usage.ticket.completedAt.toISOString()
              : null,
          }
        : null,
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
    const customerCode = normalizeCustomerCode(data.customerCode);

    if (customerCode) {
      const dupCode = await tx.customer.findFirst({
        where: { customerCode: { equals: customerCode, mode: "insensitive" } },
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
        customerCode,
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

    const customerCode = normalizeCustomerCode(data.customerCode);

    if (customerCode) {
      const dupCode = await tx.customer.findFirst({
        where: {
          id: { not: customerId },
          customerCode: { equals: customerCode, mode: "insensitive" },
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
        customerCode,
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

export async function getCustomerHousePhotoFile(customerId) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      id: true,
      housePhotoPath: true,
      housePhotoMimeType: true,
      housePhotoUpdatedAt: true,
    },
  });

  if (!customer?.housePhotoPath || !customer.housePhotoMimeType) {
    throw new ServiceError(404, "Foto rumah customer belum tersedia.");
  }

  const storageRoot = path.join(process.cwd(), "storage");
  const absolutePath = path.join(storageRoot, customer.housePhotoPath);
  if (!absolutePath.startsWith(storageRoot)) {
    throw new ServiceError(400, "Path foto rumah customer tidak valid.");
  }

  let buffer;
  try {
    buffer = await readFile(absolutePath);
  } catch {
    throw new ServiceError(404, "File foto rumah customer tidak ditemukan di server.");
  }

  return {
    buffer,
    mimeType: customer.housePhotoMimeType,
    fileName: `foto-rumah-${customer.id}${path.extname(customer.housePhotoPath)}`,
    updatedAt: customer.housePhotoUpdatedAt,
  };
}

export async function deleteCustomerWithAudit({ actor, customerId, meta }) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        customerCode: true,
        name: true,
        phone: true,
      },
    });

    if (!existing) {
      throw new ServiceError(404, "Pelanggan tidak ditemukan.");
    }

    await tx.ticket.updateMany({
      where: { customerId },
      data: { customerId: null, customerServiceId: null },
    });

    await tx.customerService.deleteMany({
      where: { customerId },
    });

    await tx.customer.delete({
      where: { id: customerId },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "CUSTOMER_DELETED",
      entity: "Customer",
      entityId: customerId,
      oldData: {
        customerCode: existing.customerCode,
        name: existing.name,
        phone: existing.phone,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return {
      id: customerId,
      name: existing.name,
    };
  });
}
