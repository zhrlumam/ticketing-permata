import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { searchTicketCustomerOptions } from "@/lib/customer-service";
import { hasPermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import {
  TICKET_NUMBER_PREFIXES,
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
  TICKET_TYPES,
} from "@/lib/ticket-constants";
import {
  getCurrentPeriodKey,
  getPeriodKey,
  getPeriodLabel,
  parseJakartaDateInput,
} from "@/lib/ticket-period";
import { TICKET_FIELD_LABELS } from "@/lib/ticket-fields";
import { normalizeWhatsappNumber } from "@/lib/phone";
import { listResellerOptions } from "@/lib/reseller-service";

const INSTALLATION_CUSTOMER_SELECT = {
  id: true,
  name: true,
  phone: true,
  address: true,
  areaId: true,
  resellerId: true,
  packageId: true,
  packageName: true,
  servicePackage: {
    select: { id: true, name: true, speedMbps: true },
  },
};

const INSTALLATION_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatInstallationDate(value) {
  return INSTALLATION_DATE_FORMATTER.format(value);
}

async function findCustomerByNormalizedPhone(tx, phone) {
  const normalizedPhone = phone ? normalizeWhatsappNumber(phone) : null;
  if (!normalizedPhone) return null;

  const exact = await tx.customer.findFirst({
    where: { phone: normalizedPhone },
    select: INSTALLATION_CUSTOMER_SELECT,
  });
  if (exact) return exact;

  const candidates = await tx.customer.findMany({
    where: { phone: { not: null } },
    orderBy: { createdAt: "asc" },
    select: { id: true, phone: true },
  });

  const matched = candidates.find(
    (candidate) =>
      normalizeWhatsappNumber(candidate.phone) === normalizedPhone
  );

  if (!matched) return null;

  return tx.customer.findUnique({
    where: { id: matched.id },
    select: INSTALLATION_CUSTOMER_SELECT,
  });
}

function serializeDate(value) {
  return value ? value.toISOString() : null;
}

function serializeDecimal(value) {
  if (value === null || value === undefined) return null;
  return value.toString();
}

function getNextSequence(ticketNumbers, prefix) {
  let max = 0;

  for (const ticketNumber of ticketNumbers) {
    const parsed = Number.parseInt(ticketNumber.slice(prefix.length), 10);
    if (Number.isFinite(parsed) && parsed > max) {
      max = parsed;
    }
  }

  return max + 1;
}

async function allocateTicketNumber(tx, type, periodKey) {
  const prefix = TICKET_NUMBER_PREFIXES[type];
  if (!prefix) {
    throw new ServiceError(400, "Jenis tiket tidak valid.");
  }

  const existing = await tx.ticket.findMany({
    where: {
      periodKey,
      ticketNumber: { startsWith: prefix },
    },
    select: { ticketNumber: true },
  });

  return `${prefix}${getNextSequence(
    existing.map((ticket) => ticket.ticketNumber),
    prefix
  )}`;
}

function getTicketAccessWhere(user, scope = "all") {
  const canViewAll = hasPermission(user, PERMISSIONS.TICKETS_VIEW);
  const canViewAssigned = hasPermission(
    user,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED
  );

  if (!canViewAll && !canViewAssigned) {
    throw new ServiceError(403, "Anda tidak memiliki izin melihat tiket.");
  }

  if (canViewAll) {
    return {};
  }

  if (scope === "available") {
    return { status: "BARU" };
  }

  if (scope === "mine") {
    return {
      assignments: {
        some: {
          technicianId: user.id,
          status: { not: "DIBATALKAN" },
        },
      },
    };
  }

  return {
    OR: [
      { status: "BARU" },
      {
        assignments: {
          some: {
            technicianId: user.id,
            status: { not: "DIBATALKAN" },
          },
        },
      },
    ],
  };
}

function buildTicketWhere(user, filters) {
  const where = { ...getTicketAccessWhere(user, filters.scope) };
  const and = [];

  if (filters.search) {
    and.push({
      OR: [
        { ticketNumber: { contains: filters.search, mode: "insensitive" } },
        { customerName: { contains: filters.search, mode: "insensitive" } },
        { customerPhone: { contains: filters.search, mode: "insensitive" } },
      ],
    });
  }

  if (filters.type !== "all") {
    and.push({ type: filters.type });
  }

  if (filters.status !== "all") {
    and.push({ status: filters.status });
  }

  if (filters.period && filters.period !== "all") {
    and.push({ periodKey: filters.period });
  }

  if (filters.dateFrom || filters.dateTo) {
    const range = {};
    const from = filters.dateFrom
      ? parseJakartaDateInput(filters.dateFrom)
      : null;
    const to = filters.dateTo ? parseJakartaDateInput(filters.dateTo) : null;

    if (from) {
      range.gte = from;
    }
    if (to) {
      range.lt = new Date(to.getTime() + 24 * 60 * 60 * 1000);
    }

    if (Object.keys(range).length > 0) {
      and.push({ ticketDate: range });
    }
  }

  if (and.length > 0) {
    where.AND = and;
  }

  return where;
}

export async function rolloverOverdueTickets() {
  const currentPeriodKey = getCurrentPeriodKey();

  const overdueCount = await prisma.ticket.count({
    where: {
      status: { not: "DONE" },
      periodKey: { lt: currentPeriodKey },
    },
  });

  if (overdueCount === 0) {
    return { rolled: 0, currentPeriodKey };
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const overdueTickets = await tx.ticket.findMany({
          where: {
            status: { not: "DONE" },
            periodKey: { lt: currentPeriodKey },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            ticketNumber: true,
            periodKey: true,
            type: true,
            status: true,
          },
        });

        if (overdueTickets.length === 0) {
          return { rolled: 0, currentPeriodKey };
        }

        const nextByType = new Map();

        for (const [type, prefix] of Object.entries(TICKET_NUMBER_PREFIXES)) {
          const currentNumbers = await tx.ticket.findMany({
            where: {
              periodKey: currentPeriodKey,
              ticketNumber: { startsWith: prefix },
            },
            select: { ticketNumber: true },
          });

          nextByType.set(
            type,
            getNextSequence(
              currentNumbers.map((ticket) => ticket.ticketNumber),
              prefix
            ) - 1
          );
        }

        for (const ticket of overdueTickets) {
          const prefix = TICKET_NUMBER_PREFIXES[ticket.type];
          const nextSequence = (nextByType.get(ticket.type) || 0) + 1;
          nextByType.set(ticket.type, nextSequence);

          const newTicketNumber = `${prefix}${nextSequence}`;
          const oldPeriodKey = ticket.periodKey;

          await tx.ticket.update({
            where: { id: ticket.id },
            data: {
              periodKey: currentPeriodKey,
              ticketNumber: newTicketNumber,
            },
          });

          await tx.ticketActivity.create({
            data: {
              ticketId: ticket.id,
              actorId: null,
              fromStatus: ticket.status,
              toStatus: ticket.status,
              action: "ROLLOVER_PERIODE",
              description: `Tiket dipindahkan dari periode ${oldPeriodKey} (${ticket.ticketNumber}) ke periode ${currentPeriodKey} (${newTicketNumber}).`,
            },
          });

          await recordAuditLog(tx, {
            userId: null,
            action: "TICKET_ROLLED_OVER",
            entity: "Ticket",
            entityId: ticket.id,
            oldData: {
              periodKey: oldPeriodKey,
              ticketNumber: ticket.ticketNumber,
            },
            newData: {
              periodKey: currentPeriodKey,
              ticketNumber: newTicketNumber,
            },
          });
        }

        return { rolled: overdueTickets.length, currentPeriodKey };
      });
    } catch (error) {
      if (error?.code === "P2002") {
        continue;
      }
      throw error;
    }
  }

  throw new ServiceError(
    409,
    "Gagal memproses rollover tiket. Silakan coba lagi."
  );
}

export async function getTicketPeriods() {
  const rows = await prisma.ticket.findMany({
    distinct: ["periodKey"],
    select: { periodKey: true },
    orderBy: { periodKey: "desc" },
  });

  const keys = new Set(rows.map((row) => row.periodKey));
  keys.add(getCurrentPeriodKey());

  return [...keys]
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({ value: key, label: getPeriodLabel(key) }));
}

async function getActiveUserIdsByRole(tx, roleName) {
  const users = await tx.user.findMany({
    where: { isActive: true, role: { name: roleName } },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

async function notifyUsers(tx, userIds, { ticketId, title, message }) {
  const uniqueIds = [...new Set(userIds)].filter(Boolean);

  for (const userId of uniqueIds) {
    const existing = await tx.notification.findFirst({
      where: { userId, ticketId, title },
      select: { id: true },
    });

    if (!existing) {
      await tx.notification.create({
        data: { userId, ticketId, title, message },
      });
    }
  }
}

function ticketMaterialKey(row) {
  return `${row.itemId}:${row.locationId}`;
}

async function validateTicketMaterialRow(tx, row) {
  const [item, location, balance] = await Promise.all([
    tx.inventoryItem.findUnique({
      where: { id: row.itemId },
      select: { id: true, code: true, name: true, unit: true, isActive: true },
    }),
    tx.stockLocation.findUnique({
      where: { id: row.locationId },
      select: { id: true, name: true, isActive: true },
    }),
    tx.inventoryBalance.findUnique({
      where: {
        itemId_locationId: {
          itemId: row.itemId,
          locationId: row.locationId,
        },
      },
      select: { quantity: true },
    }),
  ]);

  if (!item || !item.isActive) {
    throw new ServiceError(404, "Material tidak ditemukan atau nonaktif.");
  }

  if (!location || !location.isActive) {
    throw new ServiceError(404, "Gudang stock tidak ditemukan atau nonaktif.");
  }

  const available = balance ? Number(balance.quantity) : 0;
  if (available < Number(row.quantity)) {
    throw new ServiceError(
      409,
      `Stok ${item.name} di gudang ${location.name} tidak mencukupi (tersedia: ${available} ${item.unit}).`
    );
  }

  return { item, location };
}

async function createInitialTicketMaterialUsages(tx, { ticketId, rows }) {
  const seenKeys = new Set();
  const descriptions = [];
  const created = [];

  for (const row of rows) {
    const key = ticketMaterialKey(row);
    if (seenKeys.has(key)) {
      throw new ServiceError(
        409,
        "Terdapat material dan gudang stock duplikat dalam daftar yang dikirim."
      );
    }
    seenKeys.add(key);

    const { item, location } = await validateTicketMaterialRow(tx, row);

    const usage = await tx.ticketMaterialUsage.create({
      data: {
        ticketId,
        itemId: row.itemId,
        locationId: row.locationId,
        quantity: row.quantity,
        notes: row.notes ?? null,
      },
      select: { id: true },
    });

    created.push({
      usageId: usage.id,
      itemId: row.itemId,
      locationId: row.locationId,
      quantity: row.quantity,
      notes: row.notes ?? null,
    });
    descriptions.push(
      `${item.name} (${row.quantity} ${item.unit} dari ${location.name})`
    );
  }

  return { created, descriptions };
}

async function syncTicketMaterialUsages(tx, { ticketId, rows, status }) {
  if (status === "DONE") {
    throw new ServiceError(
      409,
      "Material tiket yang sudah DONE tidak dapat diubah."
    );
  }

  const existing = await tx.ticketMaterialUsage.findMany({
    where: { ticketId },
    select: {
      id: true,
      itemId: true,
      locationId: true,
      quantity: true,
      notes: true,
      item: { select: { name: true, unit: true } },
      location: { select: { name: true } },
    },
  });

  const existingByKey = new Map(
    existing.map((usage) => [ticketMaterialKey(usage), usage])
  );
  const desiredKeys = new Set();
  const added = [];
  const updated = [];
  const removed = [];
  const descriptions = [];

  for (const row of rows) {
    const key = ticketMaterialKey(row);
    if (desiredKeys.has(key)) {
      throw new ServiceError(
        409,
        "Terdapat material dan gudang stock duplikat dalam daftar yang dikirim."
      );
    }
    desiredKeys.add(key);

    const current = existingByKey.get(key);

    if (!current) {
      const { item, location } = await validateTicketMaterialRow(tx, row);
      const usage = await tx.ticketMaterialUsage.create({
        data: {
          ticketId,
          itemId: row.itemId,
          locationId: row.locationId,
          quantity: row.quantity,
          notes: row.notes ?? null,
        },
        select: { id: true },
      });

      added.push({
        usageId: usage.id,
        itemId: row.itemId,
        locationId: row.locationId,
        quantity: row.quantity,
        notes: row.notes ?? null,
      });
      descriptions.push(
        `tambah ${item.name} ${row.quantity} ${item.unit} dari ${location.name}`
      );
      continue;
    }

    const quantityChanged = Number(current.quantity) !== Number(row.quantity);
    const notesChanged = (current.notes || null) !== (row.notes || null);

    if (!quantityChanged && !notesChanged) {
      continue;
    }

    if (quantityChanged) {
      await validateTicketMaterialRow(tx, row);
    }

    await tx.ticketMaterialUsage.update({
      where: { id: current.id },
      data: {
        quantity: row.quantity,
        notes: row.notes ?? null,
      },
    });

    updated.push({
      usageId: current.id,
      itemId: row.itemId,
      locationId: row.locationId,
      quantity: row.quantity,
      notes: row.notes ?? null,
    });
    descriptions.push(
      `ubah ${current.item?.name || "material"} ${current.quantity.toString()} → ${row.quantity} ${current.item?.unit || ""}`
    );
  }

  for (const usage of existing) {
    if (desiredKeys.has(ticketMaterialKey(usage))) continue;

    await tx.ticketMaterialUsage.delete({ where: { id: usage.id } });
    removed.push({
      usageId: usage.id,
      itemId: usage.itemId,
      locationId: usage.locationId,
      quantity: usage.quantity.toString(),
      notes: usage.notes,
    });
    descriptions.push(
      `hapus ${usage.item?.name || "material"} ${usage.quantity.toString()} ${usage.item?.unit || ""}`
    );
  }

  return { added, updated, removed, descriptions };
}

function buildDetailCreatePayload(data) {
  switch (data.type) {
    case "LAPORAN_KHUSUS":
      return {
        specialReport: {
          create: {
            layanan: data.layanan,
            mapUrl: data.mapUrl,
            noc: data.noc,
            cs: data.cs,
            keterangan: data.keterangan,
          },
        },
      };
    case "INSTALASI":
      return {
        installation: {
          create: {
            layanan: data.layanan,
            nik: data.nik,
            areaId: data.areaId,
            resellerId: data.resellerId,
            mapUrl: data.mapUrl,
            pasang: data.pasang,
            snModem: data.snModem,
            keterangan: data.keterangan,
          },
        },
      };
    case "MAINTENANCE":
      return {
        maintenance: {
          create: {
            kendala: data.kendala,
            jenisGangguan: data.jenisGangguan,
            kategoriGangguan: data.kategoriGangguan,
            snModemBaru: data.snModemBaru,
            snModemLama: data.snModemLama,
            mapUrl: data.mapUrl,
            noc: data.noc,
            cs: data.cs,
            keterangan: data.keterangan,
          },
        },
      };
    case "TERMINASI":
      return {
        termination: {
          create: {
            aktivitas: data.aktivitas,
            odpType: data.odpType,
            mapUrl: data.mapUrl,
            lokasiOdp: data.lokasiOdp,
            namaOdp: data.namaOdp,
            longitude: data.longitude,
            latitude: data.latitude,
            keterangan: data.keterangan,
          },
        },
      };
    default:
      throw new ServiceError(400, "Jenis tiket tidak valid.");
  }
}

export async function listTickets({
  user,
  search = "",
  type = "all",
  status = "all",
  scope = "all",
  period = "all",
  dateFrom = "",
  dateTo = "",
  page = 1,
  limit = 10,
}) {
  await rolloverOverdueTickets();

  const filters = { search, type, status, scope, period, dateFrom, dateTo };
  const where = buildTicketWhere(user, filters);
  const summaryWhere = buildTicketWhere(user, {
    ...filters,
    status: "all",
  });
  const typeSummaryWhere = buildTicketWhere(user, {
    ...filters,
    type: "all",
    status: "all",
  });
  const skip = (page - 1) * limit;

  const [items, totalCount, groupedByStatus, groupedByTypeStatus] =
    await prisma.$transaction([
    prisma.ticket.findMany({
      where,
      orderBy: [{ ticketDate: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit,
      select: {
        id: true,
        ticketNumber: true,
        periodKey: true,
        type: true,
        status: true,
        ticketDate: true,
        customerName: true,
        customerPhone: true,
        createdAt: true,
        assignments: {
          where: { status: { not: "DIBATALKAN" } },
          orderBy: { assignedAt: "asc" },
          select: {
            id: true,
            status: true,
            technicianId: true,
            acceptedAt: true,
            technician: { select: { name: true } },
          },
        },
      },
    }),
    prisma.ticket.count({ where }),
      prisma.ticket.groupBy({
        by: ["status"],
        where: summaryWhere,
        _count: { _all: true },
      }),
      prisma.ticket.groupBy({
        by: ["type", "status"],
        where: typeSummaryWhere,
        _count: { _all: true },
      }),
    ]);

  const counts = { BARU: 0, PROSES: 0, DONE: 0 };
  for (const row of groupedByStatus) {
    const count = row?._count?._all;
    if (typeof count === "number" && Number.isFinite(count)) {
      counts[row.status] = count;
    }
  }

  const summary = {
    total: counts.BARU + counts.PROSES + counts.DONE,
    baru: counts.BARU,
    proses: counts.PROSES,
    done: counts.DONE,
  };

  const typeCounts = {};
  for (const ticketType of TICKET_TYPES) {
    typeCounts[ticketType] = { BARU: 0, PROSES: 0, DONE: 0 };
  }

  for (const row of groupedByTypeStatus) {
    const count = row?._count?._all;
    if (
      typeCounts[row.type] &&
      typeof count === "number" &&
      Number.isFinite(count)
    ) {
      typeCounts[row.type][row.status] = count;
    }
  }

  const typeSummary = {};
  for (const ticketType of TICKET_TYPES) {
    const typeCount = typeCounts[ticketType];
    typeSummary[ticketType] = {
      total: typeCount.BARU + typeCount.PROSES + typeCount.DONE,
      baru: typeCount.BARU,
      proses: typeCount.PROSES,
      done: typeCount.DONE,
    };
  }

  return {
    items: items.map((ticket) => ({
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      periodKey: ticket.periodKey,
      periodLabel: getPeriodLabel(ticket.periodKey),
      type: ticket.type,
      typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
      status: ticket.status,
      statusLabel: TICKET_STATUS_LABELS[ticket.status] || ticket.status,
      ticketDate: ticket.ticketDate.toISOString(),
      customerName: ticket.customerName,
      customerPhone: ticket.customerPhone,
      technicians: ticket.assignments.map(
        (assignment) => assignment.technician.name
      ),
      technicianIds: ticket.assignments.map(
        (assignment) => assignment.technicianId
      ),
      primaryTechnician: ticket.assignments[0]?.technician.name || null,
      createdAt: ticket.createdAt.toISOString(),
    })),
    pagination: {
      page,
      limit,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
    summary,
    typeSummary,
  };
}

function serializeTicketDetail(ticket) {
  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    periodKey: ticket.periodKey,
    periodLabel: getPeriodLabel(ticket.periodKey),
    type: ticket.type,
    typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
    status: ticket.status,
    statusLabel: TICKET_STATUS_LABELS[ticket.status] || ticket.status,
    ticketDate: ticket.ticketDate.toISOString(),
    completedAt: serializeDate(ticket.completedAt),
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    customerId: ticket.customerId,
    packageId: ticket.packageId,
    salesPartnerId: ticket.salesPartnerId,
    executorPartnerId: ticket.executorPartnerId,
    customerName: ticket.customerName,
    customerPhone: ticket.customerPhone,
    customerAddress: ticket.customerAddress,
    packageName: ticket.packageName,
    salesName: ticket.salesName,
    generalNotes: ticket.generalNotes,
    customer: ticket.customer
      ? {
          id: ticket.customer.id,
          name: ticket.customer.name,
          phone: ticket.customer.phone,
          nik: ticket.customer.nik,
          address: ticket.customer.address,
          areaId: ticket.customer.areaId,
          area: ticket.customer.area
            ? {
                id: ticket.customer.area.id,
                code: ticket.customer.area.code,
                name: ticket.customer.area.name,
              }
            : null,
          resellerId: ticket.customer.resellerId,
          reseller: ticket.customer.reseller
            ? {
                id: ticket.customer.reseller.id,
                name: ticket.customer.reseller.name,
              }
            : null,
          mapUrl: ticket.customer.mapUrl,
          longitude: serializeDecimal(ticket.customer.longitude),
          latitude: serializeDecimal(ticket.customer.latitude),
        }
      : null,
    servicePackage: ticket.servicePackage
      ? {
          id: ticket.servicePackage.id,
          name: ticket.servicePackage.name,
          speedMbps: ticket.servicePackage.speedMbps,
        }
      : null,
    salesPartner: ticket.salesPartner
      ? { id: ticket.salesPartner.id, name: ticket.salesPartner.name }
      : null,
    executorPartner: ticket.executorPartner
      ? { id: ticket.executorPartner.id, name: ticket.executorPartner.name }
      : null,
    createdBy: ticket.createdBy
      ? {
          id: ticket.createdBy.id,
          name: ticket.createdBy.name,
          email: ticket.createdBy.email,
        }
      : null,
    specialReport: ticket.specialReport,
    installation: ticket.installation,
    maintenance: ticket.maintenance,
    termination: ticket.termination
      ? {
          ...ticket.termination,
          longitude: serializeDecimal(ticket.termination.longitude),
          latitude: serializeDecimal(ticket.termination.latitude),
        }
      : null,
    assignments: ticket.assignments.map((assignment) => ({
      id: assignment.id,
      status: assignment.status,
      technicianId: assignment.technicianId,
      technician: assignment.technician
        ? {
            id: assignment.technician.id,
            name: assignment.technician.name,
            email: assignment.technician.email,
            roleName: assignment.technician.role?.name || null,
          }
        : null,
      assignedBy: assignment.assignedBy
        ? { id: assignment.assignedBy.id, name: assignment.assignedBy.name }
        : null,
      assignedAt: serializeDate(assignment.assignedAt),
      acceptedAt: serializeDate(assignment.acceptedAt),
      completedAt: serializeDate(assignment.completedAt),
      notes: assignment.notes,
    })),
    activities: ticket.activities.map((activity) => ({
      id: activity.id,
      action: activity.action,
      description: activity.description,
      fromStatus: activity.fromStatus,
      toStatus: activity.toStatus,
      createdAt: activity.createdAt.toISOString(),
      actor: activity.actor
        ? { id: activity.actor.id, name: activity.actor.name }
        : null,
    })),
    materialUsages: ticket.materialUsages.map((usage) => ({
      id: usage.id,
      itemId: usage.itemId,
      locationId: usage.locationId,
      quantity: serializeDecimal(usage.quantity),
      notes: usage.notes,
      deductedAt: serializeDate(usage.deductedAt),
      item: usage.item
        ? {
            id: usage.item.id,
            code: usage.item.code,
            name: usage.item.name,
            unit: usage.item.unit,
          }
        : null,
      location: usage.location
        ? {
            id: usage.location.id,
            code: usage.location.code,
            name: usage.location.name,
          }
        : null,
    })),
  };
}

export async function getTicketDetail({ user, ticketId }) {
  await rolloverOverdueTickets();

  const canViewAll = hasPermission(user, PERMISSIONS.TICKETS_VIEW);
  const canViewAssigned = hasPermission(
    user,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED
  );

  if (!canViewAll && !canViewAssigned) {
    throw new ServiceError(403, "Anda tidak memiliki izin melihat tiket.");
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      customer: {
        include: {
          reseller: { select: { id: true, name: true } },
          area: { select: { id: true, code: true, name: true } },
        },
      },
      servicePackage: true,
      salesPartner: true,
      executorPartner: true,
      createdBy: { select: { id: true, name: true, email: true } },
      specialReport: true,
      installation: {
        include: {
          area: { select: { id: true, code: true, name: true } },
          reseller: { select: { id: true, name: true } },
        },
      },
      maintenance: true,
      termination: true,
      assignments: {
        orderBy: { assignedAt: "asc" },
        include: {
          technician: {
            select: {
              id: true,
              name: true,
              email: true,
              role: { select: { name: true } },
            },
          },
          assignedBy: { select: { id: true, name: true } },
        },
      },
      activities: {
        orderBy: { createdAt: "desc" },
        include: {
          actor: { select: { id: true, name: true } },
        },
      },
      materialUsages: {
        orderBy: { id: "asc" },
        include: {
          item: { select: { id: true, code: true, name: true, unit: true } },
          location: { select: { id: true, code: true, name: true } },
        },
      },
    },
  });

  if (!ticket) {
    throw new ServiceError(404, "Tiket tidak ditemukan.");
  }

  if (!canViewAll) {
    const isAssigned = ticket.assignments.some(
      (assignment) =>
        assignment.technicianId === user.id &&
        assignment.status !== "DIBATALKAN"
    );

    if (ticket.status !== "BARU" && !isAssigned) {
      throw new ServiceError(403, "Anda tidak memiliki akses ke tiket ini.");
    }
  }

  return serializeTicketDetail(ticket);
}

async function resolveTicketRelations(tx, data) {
  if (data.salesPartnerId) {
    const salesPartner = await tx.partner.findUnique({
      where: { id: data.salesPartnerId },
      select: { id: true },
    });
    if (!salesPartner) {
      throw new ServiceError(404, "Mitra sales tidak ditemukan.");
    }
  }

  if (data.executorPartnerId) {
    const executorPartner = await tx.partner.findUnique({
      where: { id: data.executorPartnerId },
      select: { id: true },
    });
    if (!executorPartner) {
      throw new ServiceError(404, "Mitra pelaksana tidak ditemukan.");
    }
  }

  const isInstallation = data.type === "INSTALASI";
  let customer = null;
  let selectedPackage = null;

  if (isInstallation) {
    const installationPhone = data.customerPhone
      ? normalizeWhatsappNumber(data.customerPhone)
      : null;

    if (data.customerId) {
      customer = await tx.customer.findUnique({
        where: { id: data.customerId },
        select: INSTALLATION_CUSTOMER_SELECT,
      });
    }

    if (!customer && installationPhone) {
      customer = await findCustomerByNormalizedPhone(tx, installationPhone);
    }

    if (data.packageId) {
      selectedPackage = await tx.servicePackage.findUnique({
        where: { id: data.packageId },
        select: { id: true, name: true, speedMbps: true, isActive: true },
      });

      if (!selectedPackage || !selectedPackage.isActive) {
        throw new ServiceError(
          404,
          "Paket internet tidak ditemukan atau nonaktif."
        );
      }
    }

    if (!customer && !data.customerName) {
      throw new ServiceError(
        400,
        "NAMA wajib diisi untuk pelanggan baru."
      );
    }

    let resolvedAreaId = data.areaId ?? null;
    let resolvedResellerId = data.resellerId ?? null;

    if (customer) {
      resolvedAreaId = customer.areaId ?? null;
      resolvedResellerId = customer.resellerId ?? null;
    } else {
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
              "Area pelanggan tidak sesuai dengan area reseller."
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
    }

    const packageId =
      selectedPackage?.id ?? customer?.packageId ?? data.packageId ?? null;
    const packageName =
      selectedPackage?.name ??
      customer?.packageName ??
      customer?.servicePackage?.name ??
      data.packageName ??
      null;

    return {
      ...data,
      customerId: customer?.id ?? null,
      customerName: data.customerName ?? customer?.name ?? null,
      customerPhone: installationPhone ?? customer?.phone ?? null,
      customerAddress: data.customerAddress ?? customer?.address ?? null,
      areaId: resolvedAreaId,
      resellerId: resolvedResellerId,
      packageId,
      packageName,
    };
  }

  if (data.type === "TERMINASI") {
    let terminationCustomer = null;

    if (data.customerId) {
      terminationCustomer = await tx.customer.findUnique({
        where: { id: data.customerId },
        select: {
          id: true,
          name: true,
          phone: true,
          address: true,
          packageId: true,
          packageName: true,
          servicePackage: {
            select: { id: true, name: true, speedMbps: true },
          },
        },
      });
    }

    const fallbackName = data.aktivitas
      ? data.aktivitas
      : data.lokasiOdp
        ? `Pembukaan Jalur - ${data.lokasiOdp}`
        : "Pembukaan Jalur";

    return {
      ...data,
      customerId: terminationCustomer?.id ?? null,
      customerName: data.customerName ?? fallbackName,
      customerPhone:
        data.customerPhone ?? terminationCustomer?.phone ?? null,
      customerAddress:
        data.customerAddress ?? terminationCustomer?.address ?? null,
      packageId: data.packageId ?? terminationCustomer?.packageId ?? null,
      packageName:
        data.packageName ??
        terminationCustomer?.packageName ??
        terminationCustomer?.servicePackage?.name ??
        null,
    };
  }

  if (!data.customerId) {
    throw new ServiceError(400, "Pelanggan wajib dipilih dari database.");
  }

  customer = await tx.customer.findUnique({
    where: { id: data.customerId },
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      packageId: true,
      packageName: true,
      servicePackage: {
        select: { id: true, name: true, speedMbps: true },
      },
    },
  });

  if (!customer) {
    throw new ServiceError(404, "Pelanggan tidak ditemukan di database.");
  }

  let packageId = customer.packageId ?? data.packageId ?? null;
  let packageName =
    customer.packageName ??
    customer.servicePackage?.name ??
    data.packageName ??
    null;

  if (!customer.packageId && data.packageId) {
    selectedPackage = await tx.servicePackage.findUnique({
      where: { id: data.packageId },
      select: { id: true, name: true, isActive: true },
    });

    if (!selectedPackage || !selectedPackage.isActive) {
      throw new ServiceError(
        404,
        "Paket internet tidak ditemukan atau nonaktif."
      );
    }

    packageId = selectedPackage.id;
    packageName = selectedPackage.name;
  }

  return {
    ...data,
    customerId: customer.id,
    customerName: customer.name,
    customerPhone: customer.phone,
    customerAddress: customer.address,
    packageId,
    packageName,
  };
}

export async function createTicket({ actor, data, meta }) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_CREATE)) {
    throw new ServiceError(403, "Anda tidak memiliki izin membuat tiket.");
  }

  if (actor.roleName === ROLES.TEKNISI && data.type !== "TERMINASI") {
    throw new ServiceError(
      403,
      "Teknisi hanya dapat membuat tiket jenis TERMINASI."
    );
  }

  await rolloverOverdueTickets();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const resolved = await resolveTicketRelations(tx, data);
        const now = new Date();
        const periodKey = getPeriodKey(now);
        const ticketDate =
          resolved.ticketDate instanceof Date &&
          !Number.isNaN(resolved.ticketDate.getTime())
            ? resolved.ticketDate
            : now;
        const ticketNumber = await allocateTicketNumber(
          tx,
          resolved.type,
          periodKey
        );
        const detailPayload = buildDetailCreatePayload(resolved);

        const ticket = await tx.ticket.create({
          data: {
            ticketNumber,
            periodKey,
            type: resolved.type,
            status: "BARU",
            ticketDate,
            customerName: resolved.customerName,
            customerPhone: resolved.customerPhone,
            customerAddress: resolved.customerAddress,
            customerId: resolved.customerId,
            packageId: resolved.packageId,
            packageName: resolved.packageName,
            salesName: resolved.salesName,
            salesPartnerId: resolved.salesPartnerId,
            executorPartnerId: resolved.executorPartnerId,
            generalNotes: resolved.generalNotes,
            createdById: actor.id,
            createdAt: now,
            ...detailPayload,
          },
          select: { id: true, ticketNumber: true, type: true },
        });

        let initialMaterial = { created: [], descriptions: [] };

        if (
          resolved.type === "TERMINASI" &&
          Array.isArray(resolved.materialUsages) &&
          resolved.materialUsages.length > 0
        ) {
          if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
            throw new ServiceError(
              403,
              "Anda tidak memiliki izin mencatat pemakaian material."
            );
          }

          initialMaterial = await createInitialTicketMaterialUsages(tx, {
            ticketId: ticket.id,
            rows: resolved.materialUsages,
          });
        }

        await tx.ticketActivity.create({
          data: {
            ticketId: ticket.id,
            actorId: actor.id,
            fromStatus: null,
            toStatus: "BARU",
            action: "TIKET_DIBUAT",
            description: `Tiket ${TICKET_TYPE_LABELS[ticket.type]} diterbitkan.`,
          },
        });

        if (initialMaterial.descriptions.length > 0) {
          await tx.ticketActivity.create({
            data: {
              ticketId: ticket.id,
              actorId: actor.id,
              fromStatus: "BARU",
              toStatus: "BARU",
              action: "MATERIAL_DITAMBAHKAN",
              description: `Material ditambahkan: ${initialMaterial.descriptions.join(", ")}.`,
            },
          });

          await recordAuditLog(tx, {
            userId: actor.id,
            action: "TICKET_MATERIAL_ADDED",
            entity: "Ticket",
            entityId: ticket.id,
            newData:
              initialMaterial.created.length === 1
                ? initialMaterial.created[0]
                : { items: initialMaterial.created },
            ipAddress: meta?.ipAddress || null,
            userAgent: meta?.userAgent || null,
          });
        }

        await recordAuditLog(tx, {
          userId: actor.id,
          action: "TICKET_CREATED",
          entity: "Ticket",
          entityId: ticket.id,
          newData: {
            ticketNumber: ticket.ticketNumber,
            periodKey,
            type: ticket.type,
            status: "BARU",
            customerId: resolved.customerId,
            customerName: resolved.customerName,
            packageId: resolved.packageId,
          },
          ipAddress: meta?.ipAddress || null,
          userAgent: meta?.userAgent || null,
        });

        const technicianIds = await getActiveUserIdsByRole(tx, ROLES.TEKNISI);
        const helpdeskIds =
          resolved.type === "TERMINASI" && actor.roleName === ROLES.TEKNISI
            ? await getActiveUserIdsByRole(tx, ROLES.HELPDESK)
            : [];

        await notifyUsers(tx, [...technicianIds, ...helpdeskIds], {
          ticketId: ticket.id,
          title: "Tiket Baru Tersedia",
          message: `${ticket.ticketNumber} · ${TICKET_TYPE_LABELS[ticket.type]} untuk ${resolved.customerName}.`,
        });

        return ticket;
      });

      return getTicketDetail({ user: actor, ticketId: created.id });
    } catch (error) {
      const target = error?.meta?.target;
      const targetText = Array.isArray(target)
        ? target.join(",")
        : String(target || "");
      const isTicketNumberConflict =
        error?.code === "P2002" &&
        (targetText.includes("ticketNumber") ||
          targetText.includes("periodKey") ||
          String(error?.message || "").includes("ticketNumber"));

      if (isTicketNumberConflict) {
        continue;
      }

      throw error;
    }
  }

  throw new ServiceError(
    409,
    "Gagal membuat nomor tiket unik. Silakan coba lagi."
  );
}

export async function takeTicket({ actor, ticketId, meta }) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_TAKE)) {
    throw new ServiceError(403, "Anda tidak memiliki izin mengambil tiket.");
  }

  try {
    await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { id: ticketId },
        select: {
          id: true,
          ticketNumber: true,
          type: true,
          customerName: true,
          status: true,
        },
      });

      if (!ticket) {
        throw new ServiceError(404, "Tiket tidak ditemukan.");
      }

      if (ticket.status !== "BARU") {
        throw new ServiceError(
          409,
          "Tiket sudah diambil atau tidak tersedia."
        );
      }

      const updated = await tx.ticket.updateMany({
        where: { id: ticketId, status: "BARU" },
        data: { status: "PROSES" },
      });

      if (updated.count === 0) {
        throw new ServiceError(409, "Tiket sudah diambil teknisi lain.");
      }

      const now = new Date();

      await tx.ticketAssignment.create({
        data: {
          ticketId,
          technicianId: actor.id,
          assignedById: null,
          status: "DIAMBIL",
          acceptedAt: now,
        },
      });

      if (
        ticket.type === "MAINTENANCE" ||
        ticket.type === "LAPORAN_KHUSUS"
      ) {
        const roleName = String(actor.roleName || "").toUpperCase();
        const detailUpdate = {};

        if (roleName === ROLES.HELPDESK) {
          detailUpdate.cs = actor.name;
        } else if (roleName.includes("NOC")) {
          detailUpdate.noc = actor.name;
        }

        if (Object.keys(detailUpdate).length > 0) {
          if (ticket.type === "MAINTENANCE") {
            await tx.ticketMaintenance.updateMany({
              where: { ticketId },
              data: detailUpdate,
            });
          } else {
            await tx.ticketSpecialReport.updateMany({
              where: { ticketId },
              data: detailUpdate,
            });
          }
        }
      }

      await tx.ticketActivity.create({
        data: {
          ticketId,
          actorId: actor.id,
          fromStatus: "BARU",
          toStatus: "PROSES",
          action: "TIKET_DIAMBIL",
          description: `Tiket diambil oleh ${actor.name}.`,
        },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_TAKEN",
        entity: "Ticket",
        entityId: ticketId,
        oldData: { status: "BARU" },
        newData: { status: "PROSES", technicianId: actor.id },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      const helpdeskIds = await getActiveUserIdsByRole(tx, ROLES.HELPDESK);
      await notifyUsers(tx, helpdeskIds, {
        ticketId,
        title: "Tiket Diambil Teknisi",
        message: `${ticket.ticketNumber} · ${ticket.customerName} diambil oleh ${actor.name}.`,
      });
    });
  } catch (error) {
    if (error?.code === "P2002") {
      throw new ServiceError(409, "Tiket sudah diambil teknisi lain.");
    }
    throw error;
  }

  return getTicketDetail({ user: actor, ticketId });
}

export async function updateTicketNotes({
  actor,
  ticketId,
  generalNotes,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_UPDATE)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin memperbarui tiket."
    );
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: {
      id: true,
      status: true,
      assignments: {
        select: { technicianId: true, status: true },
      },
    },
  });

  if (!ticket) {
    throw new ServiceError(404, "Tiket tidak ditemukan.");
  }

  if (actor.roleName === ROLES.TEKNISI) {
    const isAssigned = ticket.assignments.some(
      (assignment) =>
        assignment.technicianId === actor.id &&
        assignment.status !== "DIBATALKAN"
    );

    if (!isAssigned) {
      throw new ServiceError(
        403,
        "Anda hanya dapat memperbarui tiket yang Anda ambil."
      );
    }
  }

  if (ticket.status === "DONE") {
    throw new ServiceError(
      409,
      "Tiket yang sudah selesai tidak dapat diubah."
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.ticket.update({
      where: { id: ticketId },
      data: { generalNotes },
    });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: ticket.status,
        action: "CATATAN_DIPERBARUI",
        description: "Catatan pekerjaan diperbarui.",
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_NOTES_UPDATED",
      entity: "Ticket",
      entityId: ticketId,
      newData: { generalNotes },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function completeTicket({
  actor,
  ticketId,
  confirmNoMaterial = false,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_COMPLETE)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin menyelesaikan tiket."
    );
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerId: true,
        customerName: true,
        customerPhone: true,
        customerAddress: true,
        packageId: true,
        packageName: true,
        status: true,
        installation: {
          select: {
            nik: true,
            mapUrl: true,
            areaId: true,
            resellerId: true,
          },
        },
        assignments: {
          select: { id: true, technicianId: true, status: true },
        },
        materialUsages: {
          select: {
            id: true,
            itemId: true,
            locationId: true,
            quantity: true,
            deductedAt: true,
            item: { select: { name: true } },
          },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status !== "PROSES") {
      throw new ServiceError(
        409,
        "Hanya tiket berstatus PROSES yang dapat diselesaikan."
      );
    }

    const activeAssignment = ticket.assignments.find(
      (assignment) =>
        assignment.technicianId === actor.id &&
        assignment.status === "DIAMBIL"
    );

    if (!activeAssignment) {
      throw new ServiceError(
        403,
        "Hanya teknisi pelaksana yang dapat menyelesaikan tiket ini."
      );
    }

    if (ticket.materialUsages.length === 0 && !confirmNoMaterial) {
      throw new ServiceError(
        409,
        "Isi pemakaian material atau konfirmasi bahwa pekerjaan tidak menggunakan material sebelum menyelesaikan tiket."
      );
    }

    const now = new Date();

    const claimed = await tx.ticket.updateMany({
      where: { id: ticketId, status: "PROSES" },
      data: { status: "DONE", completedAt: now },
    });

    if (claimed.count === 0) {
      throw new ServiceError(
        409,
        "Tiket sudah diselesaikan oleh permintaan lain."
      );
    }

    if (ticket.type === "INSTALASI") {
      let linkedCustomer = null;

      if (ticket.customerId) {
        linkedCustomer = await tx.customer.findUnique({
          where: { id: ticket.customerId },
          select: INSTALLATION_CUSTOMER_SELECT,
        });
      }

      if (!linkedCustomer && ticket.customerPhone) {
        linkedCustomer = await findCustomerByNormalizedPhone(
          tx,
          ticket.customerPhone
        );
      }

      if (!linkedCustomer) {
        let areaId = ticket.installation?.areaId ?? null;
        const resellerId = ticket.installation?.resellerId ?? null;

        if (resellerId) {
          const reseller = await tx.reseller.findUnique({
            where: { id: resellerId },
            select: {
              id: true,
              areas: { select: { areaId: true } },
            },
          });

          if (!reseller) {
            throw new ServiceError(
              409,
              "Reseller pada tiket tidak ditemukan. Perbaiki data tiket sebelum menyelesaikan."
            );
          }

          const resellerAreaIds = reseller.areas.map((link) => link.areaId);

          if (areaId) {
            if (!resellerAreaIds.includes(areaId)) {
              throw new ServiceError(
                409,
                "Area pada tiket tidak sesuai dengan area reseller."
              );
            }
          } else if (resellerAreaIds.length === 1) {
            areaId = resellerAreaIds[0];
          } else if (resellerAreaIds.length > 1) {
            throw new ServiceError(
              409,
              "Area pelanggan wajib diisi pada tiket sebelum diselesaikan."
            );
          }
        }

        if (areaId) {
          const area = await tx.area.findUnique({
            where: { id: areaId },
            select: { id: true },
          });

          if (!area) {
            throw new ServiceError(
              409,
              "Area pada tiket tidak ditemukan. Perbaiki data tiket sebelum menyelesaikan."
            );
          }
        }

        linkedCustomer = await tx.customer.create({
          data: {
            name: ticket.customerName,
            phone: ticket.customerPhone
              ? normalizeWhatsappNumber(ticket.customerPhone)
              : null,
            nik: ticket.installation?.nik ?? null,
            address: ticket.customerAddress ?? null,
            mapUrl: ticket.installation?.mapUrl ?? null,
            ...(areaId
              ? { area: { connect: { id: areaId } } }
              : {}),
            ...(resellerId
              ? { reseller: { connect: { id: resellerId } } }
              : {}),
            ...(ticket.packageId
              ? { servicePackage: { connect: { id: ticket.packageId } } }
              : {}),
            packageName: ticket.packageName ?? null,
          },
          select: INSTALLATION_CUSTOMER_SELECT,
        });

        await recordAuditLog(tx, {
          userId: actor.id,
          action: "CUSTOMER_CREATED",
          entity: "Customer",
          entityId: linkedCustomer.id,
          newData: {
            name: linkedCustomer.name,
            phone: linkedCustomer.phone,
            areaId,
            resellerId,
            packageId: linkedCustomer.packageId,
            source: "INSTALASI_DONE",
            ticketId,
          },
          ipAddress: meta?.ipAddress || null,
          userAgent: meta?.userAgent || null,
        });

        await tx.ticketActivity.create({
          data: {
            ticketId,
            actorId: actor.id,
            fromStatus: "PROSES",
            toStatus: "DONE",
            action: "PELANGGAN_DIBUAT",
            description:
              "Data pelanggan baru dibuat dari tiket Instalasi.",
          },
        });
      }

      await tx.ticket.update({
        where: { id: ticketId },
        data: { customerId: linkedCustomer.id },
      });

      await tx.ticketInstallation.updateMany({
        where: { ticketId },
        data: {
          areaId: linkedCustomer.areaId ?? ticket.installation?.areaId ?? null,
          resellerId:
            linkedCustomer.resellerId ??
            ticket.installation?.resellerId ??
            null,
          pasang: formatInstallationDate(now),
        },
      });
    }

    if (confirmNoMaterial && ticket.materialUsages.length === 0) {
      await tx.ticketActivity.create({
        data: {
          ticketId,
          actorId: actor.id,
          fromStatus: "PROSES",
          toStatus: "DONE",
          action: "KONFIRMASI_TANPA_MATERIAL",
          description:
            "Teknisi mengonfirmasi pekerjaan tidak menggunakan material.",
        },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_NO_MATERIAL_CONFIRMED",
        entity: "Ticket",
        entityId: ticketId,
        newData: { confirmNoMaterial: true },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });
    }

    for (const usage of ticket.materialUsages) {
      if (usage.deductedAt) continue;

      const usageClaimed = await tx.ticketMaterialUsage.updateMany({
        where: { id: usage.id, deductedAt: null },
        data: { deductedAt: now },
      });

      if (usageClaimed.count === 0) {
        continue;
      }

      const decremented = await tx.inventoryBalance.updateMany({
        where: {
          itemId: usage.itemId,
          locationId: usage.locationId,
          quantity: { gte: usage.quantity },
        },
        data: { quantity: { decrement: usage.quantity } },
      });

      if (decremented.count === 0) {
        throw new ServiceError(
          409,
          `Stok material ${usage.item?.name || ""} tidak mencukupi untuk menyelesaikan tiket.`
        );
      }

      await tx.inventoryTransaction.create({
        data: {
          itemId: usage.itemId,
          type: "PEMAKAIAN_TIKET",
          quantity: usage.quantity,
          fromLocationId: usage.locationId,
          ticketId,
          ticketUsageId: usage.id,
          notes: `Pemakaian material untuk tiket ${ticket.ticketNumber}.`,
        },
      });
    }

    await tx.ticketAssignment.update({
      where: { id: activeAssignment.id },
      data: { status: "SELESAI", completedAt: now },
    });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: "PROSES",
        toStatus: "DONE",
        action: "TIKET_SELESAI",
        description: "Pekerjaan tiket dinyatakan selesai.",
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_COMPLETED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: { status: "PROSES" },
      newData: { status: "DONE" },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    const helpdeskIds = await getActiveUserIdsByRole(tx, ROLES.HELPDESK);
    await notifyUsers(tx, helpdeskIds, {
      ticketId,
      title: "Tiket Selesai",
      message: `${ticket.ticketNumber} · ${ticket.customerName} telah diselesaikan.`,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function getTicketFormOptions() {
  const [
    partners,
    initialCustomers,
    packages,
    serviceItems,
    odpTypes,
    areas,
    resellers,
  ] = await Promise.all([
      prisma.partner.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      searchTicketCustomerOptions({ limit: 50 }),
      prisma.servicePackage.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, speedMbps: true },
      }),
      prisma.serviceItem.findMany({
        where: { isActive: true },
        orderBy: [{ type: "asc" }, { name: "asc" }],
        select: { id: true, type: true, name: true, category: true },
      }),
      prisma.odpType.findMany({
        where: { isActive: true },
        orderBy: [{ name: "asc" }],
        select: { id: true, name: true },
      }),
      prisma.area.findMany({
        orderBy: [{ code: "asc" }],
        select: { id: true, code: true, name: true },
      }),
      listResellerOptions(),
    ]);

  const freeOrder = ["FREE", "FREELITE", "FREEMIUM"];
  const sortedPackages = packages.sort((a, b) => {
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
  });

  return {
    partners,
    initialCustomers,
    packages: sortedPackages,
    serviceItems,
    odpTypes,
    areas,
    resellers,
  };
}

function buildDetailUpsertPayload(data) {
  switch (data.type) {
    case "LAPORAN_KHUSUS": {
      const detail = {
        layanan: data.layanan,
        mapUrl: data.mapUrl,
        noc: data.noc,
        cs: data.cs,
        keterangan: data.keterangan,
      };
      return { specialReport: { upsert: { create: detail, update: detail } } };
    }
    case "INSTALASI": {
      const detail = {
        layanan: data.layanan,
        nik: data.nik,
        areaId: data.areaId,
        resellerId: data.resellerId,
        mapUrl: data.mapUrl,
        pasang: data.pasang,
        snModem: data.snModem,
        keterangan: data.keterangan,
      };
      return { installation: { upsert: { create: detail, update: detail } } };
    }
    case "MAINTENANCE": {
      const detail = {
        kendala: data.kendala,
        jenisGangguan: data.jenisGangguan,
        kategoriGangguan: data.kategoriGangguan,
        snModemBaru: data.snModemBaru,
        snModemLama: data.snModemLama,
        mapUrl: data.mapUrl,
        noc: data.noc,
        cs: data.cs,
        keterangan: data.keterangan,
      };
      return { maintenance: { upsert: { create: detail, update: detail } } };
    }
    case "TERMINASI": {
      const detail = {
        aktivitas: data.aktivitas,
        odpType: data.odpType,
        mapUrl: data.mapUrl,
        lokasiOdp: data.lokasiOdp,
        namaOdp: data.namaOdp,
        longitude: data.longitude,
        latitude: data.latitude,
        keterangan: data.keterangan,
      };
      return { termination: { upsert: { create: detail, update: detail } } };
    }
    default:
      throw new ServiceError(400, "Jenis tiket tidak valid.");
  }
}

function buildEditableSnapshot(ticket) {
  const detail =
    ticket.specialReport ||
    ticket.installation ||
    ticket.maintenance ||
    ticket.termination ||
    {};

  return {
    customerName: ticket.customerName,
    customerPhone: ticket.customerPhone,
    customerAddress: ticket.customerAddress,
    customerId: ticket.customerId,
    packageId: ticket.packageId,
    packageName: ticket.packageName,
    salesName: ticket.salesName,
    salesPartnerId: ticket.salesPartnerId,
    executorPartnerId: ticket.executorPartnerId,
    generalNotes: ticket.generalNotes,
    ticketDate: serializeDate(ticket.ticketDate),
    layanan: detail.layanan,
    mapUrl: detail.mapUrl,
    noc: detail.noc,
    cs: detail.cs,
    keterangan: detail.keterangan,
    nik: detail.nik,
    areaId: detail.areaId,
    resellerId: detail.resellerId,
    pasang: detail.pasang,
    snModem: detail.snModem,
    kendala: detail.kendala,
    jenisGangguan: detail.jenisGangguan,
    kategoriGangguan: detail.kategoriGangguan,
    snModemBaru: detail.snModemBaru,
    snModemLama: detail.snModemLama,
    aktivitas: detail.aktivitas,
    odpType: detail.odpType,
    lokasiOdp: detail.lokasiOdp,
    namaOdp: detail.namaOdp,
    longitude: serializeDecimal(detail.longitude),
    latitude: serializeDecimal(detail.latitude),
  };
}

function normalizeComparable(value) {
  if (value === null || value === undefined || value === "") return "";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function getChangedFieldLabels(oldSnapshot, newSnapshot) {
  const labels = [];

  for (const [key, label] of Object.entries(TICKET_FIELD_LABELS)) {
    if (!(key in newSnapshot)) continue;
    if (
      normalizeComparable(oldSnapshot[key]) !==
      normalizeComparable(newSnapshot[key])
    ) {
      labels.push(label);
    }
  }

  return labels;
}

export function canEditTicket(user, ticket) {
  if (!hasPermission(user, PERMISSIONS.TICKETS_UPDATE)) {
    return false;
  }

  if (user.roleName !== ROLES.TEKNISI) {
    return true;
  }

  const isAssigned = ticket.assignments?.some(
    (assignment) =>
      assignment.technicianId === user.id &&
      assignment.status !== "DIBATALKAN"
  );

  return Boolean(isAssigned) && ticket.status !== "DONE";
}

export async function updateTicket({ actor, ticketId, data, meta }) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_UPDATE)) {
    throw new ServiceError(403, "Anda tidak memiliki izin mengedit tiket.");
  }

  const existing = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      specialReport: true,
      installation: true,
      maintenance: true,
      termination: true,
      assignments: {
        select: { technicianId: true, status: true },
      },
    },
  });

  if (!existing) {
    throw new ServiceError(404, "Tiket tidak ditemukan.");
  }

  if (existing.type !== data.type) {
    throw new ServiceError(400, "Jenis tiket tidak dapat diubah.");
  }

  if (actor.roleName === ROLES.TEKNISI) {
    const isAssigned = existing.assignments.some(
      (assignment) =>
        assignment.technicianId === actor.id &&
        assignment.status !== "DIBATALKAN"
    );

    if (!isAssigned) {
      throw new ServiceError(
        403,
        "Anda hanya dapat mengedit tiket yang menjadi tanggung jawab Anda."
      );
    }

    if (existing.status === "DONE") {
      throw new ServiceError(
        409,
        "Teknisi tidak dapat mengubah tiket yang sudah selesai."
      );
    }
  }

  const oldSnapshot = buildEditableSnapshot(existing);

  await prisma.$transaction(async (tx) => {
    const resolved = await resolveTicketRelations(tx, data);
    const newSnapshot = {
      ...resolved,
      ticketDate: resolved.ticketDate ? resolved.ticketDate.toISOString() : null,
    };
    const changedLabels = getChangedFieldLabels(oldSnapshot, newSnapshot);
    const detailPayload = buildDetailUpsertPayload(resolved);

    await tx.ticket.update({
      where: { id: ticketId },
      data: {
        customerName: resolved.customerName,
        customerPhone: resolved.customerPhone,
        customerAddress: resolved.customerAddress,
        customerId: resolved.customerId,
        packageId: resolved.packageId,
        packageName: resolved.packageName,
        salesName: resolved.salesName,
        salesPartnerId: resolved.salesPartnerId,
        executorPartnerId: resolved.executorPartnerId,
        generalNotes: resolved.generalNotes,
        ticketDate: resolved.ticketDate,
        ...detailPayload,
      },
    });

    let materialSync = null;

    if (
      resolved.type === "TERMINASI" &&
      Array.isArray(resolved.materialUsages)
    ) {
      if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
        throw new ServiceError(
          403,
          "Anda tidak memiliki izin mencatat pemakaian material."
        );
      }

      materialSync = await syncTicketMaterialUsages(tx, {
        ticketId,
        rows: resolved.materialUsages,
        status: existing.status,
      });
    }

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: existing.status,
        toStatus: existing.status,
        action: "TIKET_DIPERBARUI",
        description:
          changedLabels.length > 0
            ? `Perubahan: ${changedLabels.join(", ")}.`
            : "Data tiket diperbarui.",
      },
    });

    if (materialSync && materialSync.descriptions.length > 0) {
      await tx.ticketActivity.create({
        data: {
          ticketId,
          actorId: actor.id,
          fromStatus: existing.status,
          toStatus: existing.status,
          action: "MATERIAL_DIPERBARUI",
          description: `Material diperbarui: ${materialSync.descriptions.join(", ")}.`,
        },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_MATERIAL_SYNCED",
        entity: "Ticket",
        entityId: ticketId,
        newData: {
          added: materialSync.added,
          updated: materialSync.updated,
          removed: materialSync.removed,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });
    }

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_UPDATED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: oldSnapshot,
      newData: newSnapshot,
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function getTicketMaterialOptions({ search = "" } = {}) {
  const itemWhere = { isActive: true };
  if (search) {
    itemWhere.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { code: { contains: search, mode: "insensitive" } },
    ];
  }

  const [items, locations, balances] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: itemWhere,
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        category: { select: { name: true } },
      },
    }),
    prisma.stockLocation.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.inventoryBalance.findMany({
      select: {
        itemId: true,
        locationId: true,
        quantity: true,
        safetyStock: true,
      },
    }),
  ]);

  return {
    items: items.map((item) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      categoryName: item.category?.name || null,
    })),
    locations,
    balances: balances.map((balance) => ({
      itemId: balance.itemId,
      locationId: balance.locationId,
      quantity: balance.quantity.toString(),
      safetyStock: balance.safetyStock.toString(),
    })),
  };
}

export async function addTicketMaterial({
  actor,
  ticketId,
  itemId,
  locationId,
  quantity,
  notes,
  items,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin mencatat pemakaian material."
    );
  }

  const requestedItems = Array.isArray(items) && items.length > 0
    ? items
    : [{ itemId, locationId, quantity, notes }];

  const seenKeys = new Set();
  for (const row of requestedItems) {
    const key = `${row.itemId}:${row.locationId}`;
    if (seenKeys.has(key)) {
      throw new ServiceError(
        409,
        "Terdapat material dan gudang stock duplikat dalam daftar yang dikirim."
      );
    }
    seenKeys.add(key);
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        status: true,
        ticketNumber: true,
        assignments: {
          select: { technicianId: true, status: true },
        },
        materialUsages: {
          select: { id: true, itemId: true, locationId: true },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status !== "PROSES") {
      throw new ServiceError(
        409,
        "Pemakaian material hanya dapat dicatat pada tiket berstatus PROSES."
      );
    }

    const isAssigned = ticket.assignments.some(
      (assignment) =>
        assignment.technicianId === actor.id &&
        assignment.status === "DIAMBIL"
    );

    if (!isAssigned) {
      throw new ServiceError(
        403,
        "Hanya teknisi pelaksana yang dapat mencatat material tiket ini."
      );
    }

    const existingKeys = new Set(
      ticket.materialUsages.map((u) => `${u.itemId}:${u.locationId}`)
    );

    const addedDescriptions = [];
    const createdUsages = [];

    for (const row of requestedItems) {
      const key = `${row.itemId}:${row.locationId}`;
      if (existingKeys.has(key)) {
        throw new ServiceError(
          409,
          "Material pada gudang stock tersebut sudah tercatat di tiket ini."
        );
      }

      const [item, location, balance] = await Promise.all([
        tx.inventoryItem.findUnique({
          where: { id: row.itemId },
          select: { id: true, code: true, name: true, unit: true, isActive: true },
        }),
        tx.stockLocation.findUnique({
          where: { id: row.locationId },
          select: { id: true, name: true, isActive: true },
        }),
        tx.inventoryBalance.findUnique({
          where: {
            itemId_locationId: {
              itemId: row.itemId,
              locationId: row.locationId,
            },
          },
          select: { id: true, quantity: true },
        }),
      ]);

      if (!item || !item.isActive) {
        throw new ServiceError(404, "Material tidak ditemukan atau nonaktif.");
      }

      if (!location || !location.isActive) {
        throw new ServiceError(404, "Gudang stock tidak ditemukan atau nonaktif.");
      }

      if (!balance || Number(balance.quantity) < Number(row.quantity)) {
        throw new ServiceError(
          409,
          `Stok ${item.name} di lokasi ${location.name} tidak mencukupi (tersedia: ${balance ? balance.quantity.toString() : "0"} ${item.unit}).`
        );
      }

      const usage = await tx.ticketMaterialUsage.create({
        data: {
          ticketId,
          itemId: row.itemId,
          locationId: row.locationId,
          quantity: row.quantity,
          notes: row.notes ?? null,
        },
        select: { id: true },
      });

      existingKeys.add(key);
      createdUsages.push({
        usageId: usage.id,
        itemId: row.itemId,
        locationId: row.locationId,
        quantity: row.quantity,
        notes: row.notes ?? null,
      });
      addedDescriptions.push(
        `${item.name} (${row.quantity} ${item.unit} dari ${location.name})`
      );
    }

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: "PROSES",
        toStatus: "PROSES",
        action: "MATERIAL_DITAMBAHKAN",
        description: `Material ditambahkan: ${addedDescriptions.join(", ")}.`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_MATERIAL_ADDED",
      entity: "Ticket",
      entityId: ticketId,
      newData:
        createdUsages.length === 1
          ? createdUsages[0]
          : { items: createdUsages },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function removeTicketMaterial({
  actor,
  ticketId,
  usageId,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin menghapus pemakaian material."
    );
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        status: true,
        assignments: {
          select: { technicianId: true, status: true },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status !== "PROSES") {
      throw new ServiceError(
        409,
        "Pemakaian material hanya dapat diubah pada tiket berstatus PROSES."
      );
    }

    const isAssigned = ticket.assignments.some(
      (assignment) =>
        assignment.technicianId === actor.id &&
        assignment.status === "DIAMBIL"
    );

    if (!isAssigned) {
      throw new ServiceError(
        403,
        "Hanya teknisi pelaksana yang dapat mengubah material tiket ini."
      );
    }

    const usage = await tx.ticketMaterialUsage.findUnique({
      where: { id: usageId },
      select: {
        id: true,
        ticketId: true,
        itemId: true,
        locationId: true,
        quantity: true,
        deductedAt: true,
      },
    });

    if (!usage || usage.ticketId !== ticketId) {
      throw new ServiceError(404, "Pemakaian material tidak ditemukan.");
    }

    if (usage.deductedAt) {
      throw new ServiceError(
        409,
        "Material yang sudah mengurangi stok tidak dapat dihapus."
      );
    }

    await tx.ticketMaterialUsage.delete({ where: { id: usageId } });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: "PROSES",
        toStatus: "PROSES",
        action: "MATERIAL_DIHAPUS",
        description: "Pemakaian material dihapus.",
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_MATERIAL_REMOVED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        usageId: usage.id,
        itemId: usage.itemId,
        locationId: usage.locationId,
        quantity: usage.quantity.toString(),
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}
