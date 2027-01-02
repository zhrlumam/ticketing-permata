import { unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { sendPushNotificationToUsers } from "@/lib/web-push-service";
import {
  dispatchQueuedPushes,
  getActiveUserIdsByPermissions,
} from "@/lib/notification-service";
import { searchTicketCustomerOptions } from "@/lib/customer-service";
import {
  canCorrectClosedTicket,
  canTechnicianCreateTicketType,
  hasPermission,
} from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";
import {
  TICKET_CANCELLED_MESSAGE,
  TICKET_CLOSED_MESSAGE,
  TICKET_EVIDENCE_CATEGORIES,
  TICKET_EVIDENCE_CATEGORY_LABELS,
  TICKET_NUMBER_PREFIXES,
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
  TICKET_TYPES,
  getRequiredTicketEvidenceCategories,
  isTicketClosed,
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
import { serializeTicketEvidence } from "@/lib/ticket-evidence-service";
import { serializeTicketWorkActivity } from "@/lib/ticket-work-activity-service";
import { ensureDefaultMaintenanceObjects } from "@/lib/maintenance-object-service";
import {
  notifyTicketAction,
  notifyTicketActionById,
} from "@/lib/ticket-telegram-notifier";
import { getTicketNotificationSnapshot } from "@/lib/ticket-notification-snapshot";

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
    select: { id: true, name: true, speedMbps: true, salesFee: true },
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

function serializeDate(value) {
  return value ? value.toISOString() : null;
}

function serializeDecimal(value) {
  if (value === null || value === undefined) return null;
  return value.toString();
}

function serializeFeeNumber(value) {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function serializeNullableFeeNumber(value) {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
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

async function allocateTicketNumber(tx, type) {
  const prefix = TICKET_NUMBER_PREFIXES[type];
  if (!prefix) {
    throw new ServiceError(400, "Jenis tiket tidak valid.");
  }

  const existing = await tx.ticket.findMany({
    where: {
      ticketNumber: { startsWith: prefix },
    },
    select: { ticketNumber: true },
  });

  return `${prefix}${getNextSequence(
    existing.map((ticket) => ticket.ticketNumber),
    prefix
  )}`;
}

async function lockTicketRow(tx, ticketId) {
  const rows = await tx.$queryRaw`
    SELECT "id"
    FROM "Ticket"
    WHERE "id" = ${ticketId}::uuid
    FOR UPDATE
  `;
  if (!rows[0]) {
    throw new ServiceError(404, "Tiket tidak ditemukan.");
  }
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

  const ownedOrHandedOverFilter = [
    {
      assignments: {
        some: {
          technicianId: user.id,
          status: { not: "DIBATALKAN" },
        },
      },
    },
    {
      activities: {
        some: {
          actorId: user.id,
          action: "SERAH_TERIMA_TIKET",
        },
      },
    },
    {
      status: "DIBATALKAN",
      assignments: {
        some: {
          technicianId: user.id,
        },
      },
    },
  ];

  if (scope === "available") {
    if (!canViewAll) {
      throw new ServiceError(
        403,
        "Tiket tidak lagi tersedia untuk diambil mandiri."
      );
    }
    return {
      status: "BARU",
      assignments: {
        none: {
          status: { in: ["DITUGASKAN", "DIAMBIL"] },
        },
      },
    };
  }

  if (scope === "mine") {
    return { OR: ownedOrHandedOverFilter };
  }

  if (canViewAll) {
    return {};
  }

  return {
    OR: ownedOrHandedOverFilter,
  };
}

function buildTicketWhere(user, filters) {
  const where = { ...getTicketAccessWhere(user, filters.scope) };
  const and = [];

  if (filters.search) {
    const search = filters.search;
    and.push({
      OR: [
        { ticketNumber: { contains: search, mode: "insensitive" } },
        { customerName: { contains: search, mode: "insensitive" } },
        { customerPhone: { contains: search, mode: "insensitive" } },
        {
          pemeliharaan: {
            is: {
              OR: [
                { namaObjek: { contains: search, mode: "insensitive" } },
                { lokasi: { contains: search, mode: "insensitive" } },
                { alamatLengkap: { contains: search, mode: "insensitive" } },
                { uraianPekerjaan: { contains: search, mode: "insensitive" } },
                { jenisPemeliharaan: { contains: search, mode: "insensitive" } },
              ],
            },
          },
        },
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

export async function carryOverUnfinishedTickets({ now = new Date() } = {}) {
  const currentPeriodKey = getPeriodKey(now);

  const overdueCount = await prisma.ticket.count({
    where: {
      status: { notIn: ["DONE", "DIBATALKAN"] },
      periodKey: { lt: currentPeriodKey },
    },
  });

  if (overdueCount === 0) {
    return { carriedOver: 0, currentPeriodKey };
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const overdueTickets = await tx.ticket.findMany({
          where: {
            status: { notIn: ["DONE", "DIBATALKAN"] },
            periodKey: { lt: currentPeriodKey },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            ticketNumber: true,
            periodKey: true,
            status: true,
          },
        });

        if (overdueTickets.length === 0) {
          return { carriedOver: 0, currentPeriodKey };
        }

        let carriedOver = 0;
        for (const ticket of overdueTickets) {
          const oldPeriodKey = ticket.periodKey;
          const moved = await tx.ticket.updateMany({
            where: {
              id: ticket.id,
              status: { notIn: ["DONE", "DIBATALKAN"] },
              periodKey: { lt: currentPeriodKey },
            },
            data: { periodKey: currentPeriodKey },
          });

          if (moved.count === 0) continue;
          carriedOver += 1;

          await tx.ticketActivity.create({
            data: {
              ticketId: ticket.id,
              actorId: null,
              fromStatus: ticket.status,
              toStatus: ticket.status,
              action: "TIKET_MENGGANTUNG",
              description: `Tiket menggantung dari periode ${oldPeriodKey} ke periode ${currentPeriodKey}. Nomor tiket tetap ${ticket.ticketNumber}.`,
            },
          });

          await recordAuditLog(tx, {
            userId: null,
            action: "TICKET_HANGING_PERIOD",
            entity: "Ticket",
            entityId: ticket.id,
            oldData: {
              periodKey: oldPeriodKey,
              ticketNumber: ticket.ticketNumber,
            },
            newData: {
              periodKey: currentPeriodKey,
              ticketNumber: ticket.ticketNumber,
            },
          });
        }

        return { carriedOver, currentPeriodKey };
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
    "Gagal memproses tiket menggantung. Silakan coba lagi."
  );
}

export async function getTicketPeriods() {
  await carryOverUnfinishedTickets();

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

async function notifyUsers(tx, userIds, { ticketId, title, message }, pushQueue = null) {
  const uniqueIds = [...new Set(userIds)].filter(Boolean);
  if (uniqueIds.length === 0) return;

  for (const userId of uniqueIds) {
    // Event tiket bersifat transaksional (satu transisi status = satu notifikasi).
    // Jangan deduplikasi berdasarkan title saja agar pengajuan ulang setelah
    // DITOLAK atau handover berulang tetap mengirim notifikasi baru.
    await tx.notification.create({
      data: { userId, ticketId, title, message },
    });
  }

  const pushEvent = {
    userIds: uniqueIds,
    title,
    body: message,
    url: ticketId ? `/dashboard/tickets/${ticketId}` : "/dashboard",
    tag: ticketId
      ? `ticket-${ticketId}-${title}-${Date.now()}`
      : title,
  };

  if (Array.isArray(pushQueue)) {
    pushQueue.push(pushEvent);
  } else {
    sendPushNotificationToUsers(pushEvent).catch(() => {});
  }
}

function normalizeMaterialSource(value) {
  return String(value || "").toUpperCase() === "GUDANG_KANTOR"
    ? "GUDANG_KANTOR"
    : "RESELLER";
}

function normalizeMaterialRow(row) {
  return {
    id: row.id || null,
    source: normalizeMaterialSource(row.source),
    itemId: row.itemId || null,
    locationId: row.locationId || null,
    quantity: String(row.quantity).trim(),
    notes: row.notes || null,
  };
}

function ticketMaterialKey(row) {
  const source = normalizeMaterialSource(row.source);
  return `${source}:${row.itemId}:${row.locationId}`;
}

function materialUsageKey(usage) {
  return ticketMaterialKey(usage);
}

function describeMaterialRow(row) {
  const quantity = String(row.quantity);
  const itemName = row.item?.name || row.materialName || "Material";
  const unit = row.item?.unit || row.unit || "";
  if (normalizeMaterialSource(row.source) === "RESELLER") {
    const resellerName =
      row.resellerName ||
      row.reseller?.name ||
      row.location?.reseller?.name ||
      row.location?.name ||
      "-";
    return `${itemName} (${quantity} ${unit} dari Reseller ${resellerName})`;
  }
  return `${itemName} (${quantity} ${unit} dari ${row.location?.name || "gudang"})`;
}

function serializeMaterialSnapshot(usage) {
  return {
    id: usage.id,
    source: normalizeMaterialSource(usage.source),
    itemId: usage.itemId || null,
    locationId: usage.locationId || null,
    resellerId: usage.resellerId || null,
    resellerName: usage.resellerName || usage.reseller?.name || null,
    createdById: usage.createdById || null,
    materialName:
      usage.materialName || usage.item?.name || usage.partnerName || null,
    unit: usage.unit || usage.item?.unit || null,
    quantity: usage.quantity?.toString?.() ?? String(usage.quantity),
    notes: usage.notes || null,
    deductedAt: usage.deductedAt ? usage.deductedAt.toISOString() : null,
  };
}

function isPackageChangeSpecialReport(layanan) {
  const normalized = String(layanan || "").trim().toLowerCase();
  return normalized === "upgrade" || normalized === "downgrade";
}

function isModemItem(item) {
  return (
    /modem/i.test(item?.name || "") ||
    /modem/i.test(item?.category?.name || "")
  );
}

function isModemMaterialUsage(usage) {
  return (
    isModemItem(usage?.item) ||
    /modem/i.test(usage?.materialName || "") ||
    /modem/i.test(usage?.item?.categoryName || "")
  );
}

function parseModemSerials(notes) {
  return String(notes || "")
    .split(/[,\n]/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

// SN modem pada sebuah tiket diambil dari SN yang dicatat pada pemakaian
// material modem tiket tersebut, sehingga setiap tiket memiliki SN berbeda.
function getModemSerialsFromUsages(usages = []) {
  const serials = [];
  const orderedUsages = [...usages].sort(
    (a, b) =>
      new Date(a?.createdAt || 0).getTime() -
      new Date(b?.createdAt || 0).getTime()
  );
  for (const usage of orderedUsages) {
    if (!isModemMaterialUsage(usage)) continue;
    serials.push(...parseModemSerials(usage.notes));
  }
  return [...new Set(serials)];
}

function getDerivedInstallationSnModem(ticket) {
  const storedSnModem = ticket?.installation?.snModem || null;
  if (ticket?.type !== "INSTALASI") return storedSnModem;
  const serials = getModemSerialsFromUsages(ticket.materialUsages || []);
  return serials.length > 0 ? serials.join(", ") : storedSnModem;
}

function isModemMaterialReturn(materialReturn) {
  return (
    isModemItem(materialReturn?.item) ||
    /modem/i.test(materialReturn?.item?.categoryName || "")
  );
}

// SN modem lama pada tiket Maintenance diambil dari SN pada pengembalian
// material modem tiket tersebut.
function getModemSerialsFromReturns(returns = []) {
  const serials = [];
  const orderedReturns = [...returns].sort(
    (a, b) =>
      new Date(a?.createdAt || 0).getTime() -
      new Date(b?.createdAt || 0).getTime()
  );
  for (const materialReturn of orderedReturns) {
    if (!isModemMaterialReturn(materialReturn)) continue;
    const returnSerials = Array.isArray(materialReturn.serialNumbers)
      ? materialReturn.serialNumbers
      : [];
    for (const serial of returnSerials) {
      const trimmed = String(serial || "").trim();
      if (trimmed) serials.push(trimmed);
    }
  }
  return [...new Set(serials)];
}

// Detail Maintenance: SN MODEM LAMA dari material modem yang dikembalikan,
// SN MODEM BARU dari material modem yang dipakai. Nilai tersimpan dipakai
// sebagai cadangan bila tidak ada data material modem.
function getDerivedMaintenanceSnModem(ticket) {
  const storedSnModemBaru = ticket?.maintenance?.snModemBaru || null;
  const storedSnModemLama = ticket?.maintenance?.snModemLama || null;
  if (ticket?.type !== "MAINTENANCE") {
    return { snModemBaru: storedSnModemBaru, snModemLama: storedSnModemLama };
  }
  const baruSerials = getModemSerialsFromUsages(ticket.materialUsages || []);
  const lamaSerials = getModemSerialsFromReturns(
    ticket.materialReturns || []
  );
  return {
    snModemBaru:
      baruSerials.length > 0 ? baruSerials.join(", ") : storedSnModemBaru,
    snModemLama:
      lamaSerials.length > 0 ? lamaSerials.join(", ") : storedSnModemLama,
  };
}

// Simpan SN modem hasil material ke TicketInstallation.snModem agar detail
// tiket instalasi selalu terisi otomatis dari material modem tiket itu.
async function syncInstallationSnModemFromMaterials(tx, ticketId) {
  const ticket = await tx.ticket.findUnique({
    where: { id: ticketId },
    select: {
      type: true,
      installation: { select: { id: true, snModem: true } },
      materialUsages: {
        select: {
          createdAt: true,
          notes: true,
          materialName: true,
          item: {
            select: {
              name: true,
              category: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  if (!ticket || ticket.type !== "INSTALASI" || !ticket.installation) {
    return null;
  }

  const serials = getModemSerialsFromUsages(ticket.materialUsages || []);
  const snModem = serials.length > 0 ? serials.join(", ") : null;

  if ((ticket.installation.snModem || null) !== snModem) {
    await tx.ticketInstallation.update({
      where: { id: ticket.installation.id },
      data: { snModem },
    });
  }

  return snModem;
}

async function validateTicketMaterialRow(tx, row) {
  const normalized = normalizeMaterialRow(row);
  const quantity = Number(normalized.quantity);

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new ServiceError(400, "Jumlah material harus lebih dari 0.");
  }

  if (!normalized.itemId) {
    throw new ServiceError(400, "Material wajib dipilih.");
  }
  if (!normalized.locationId) {
    throw new ServiceError(400, "Gudang sumber material wajib dipilih.");
  }

  const [item, location] = await Promise.all([
    tx.inventoryItem.findUnique({
      where: { id: normalized.itemId },
      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        isActive: true,
        category: { select: { name: true } },
      },
    }),
    tx.stockLocation.findUnique({
      where: { id: normalized.locationId },
      select: {
        id: true,
        name: true,
        isActive: true,
        type: true,
        resellerId: true,
        reseller: { select: { id: true, name: true } },
      },
    }),
  ]);

  if (!item || !item.isActive) {
    throw new ServiceError(404, "Material tidak ditemukan atau nonaktif.");
  }

  if (!location || !location.isActive) {
    throw new ServiceError(404, "Gudang sumber material tidak ditemukan atau nonaktif.");
  }

  if (isModemItem(item)) {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new ServiceError(
        400,
        "Jumlah material modem harus bilangan bulat (unit)."
      );
    }

    const serials = String(normalized.notes || "")
      .split(/[,\n]/)
      .map((serial) => serial.trim())
      .filter(Boolean);

    if (serials.length !== quantity) {
      throw new ServiceError(
        400,
        `SN modem wajib diisi untuk setiap unit (${quantity} unit, SN terisi ${serials.length}).`
      );
    }

    normalized.notes = serials.join(", ");
  }

  if (normalized.source === "GUDANG_KANTOR") {
    if (location.type !== "KANTOR") {
      throw new ServiceError(
        400,
        "Sumber material kantor harus menggunakan gudang kantor."
      );
    }

    return {
      row: normalized,
      item,
      location,
      reseller: null,
      resellerName: null,
    };
  }

  if (location.type !== "RESELLER") {
    throw new ServiceError(
      400,
      "Sumber material reseller harus menggunakan gudang reseller."
    );
  }

  if (!location.reseller) {
    throw new ServiceError(
      400,
      "Gudang reseller belum terhubung ke data reseller."
    );
  }

  return {
    row: normalized,
    item,
    location,
    reseller: location.reseller,
    resellerName: location.reseller.name,
  };
}

function buildTicketMaterialCreateData(ticketId, validated, createdById = null) {
  const { row, reseller, resellerName } = validated;
  return {
    ticketId,
    source: row.source,
    itemId: row.itemId,
    locationId: row.locationId,
    partnerId: null,
    partnerName: null,
    resellerId: row.source === "RESELLER" ? reseller?.id || null : null,
    resellerName: row.source === "RESELLER" ? resellerName || null : null,
    materialName: null,
    unit: null,
    quantity: row.quantity,
    notes: row.notes ?? null,
    createdById,
  };
}

async function createInitialTicketMaterialUsages(
  tx,
  { ticketId, rows, createdById }
) {
  const seenKeys = new Set();
  const descriptions = [];
  const created = [];
  const modemSerials = [];

  for (const row of rows) {
    const normalized = normalizeMaterialRow(row);
    const key = ticketMaterialKey(normalized);
    if (seenKeys.has(key)) {
      throw new ServiceError(
        409,
        "Terdapat material sumber yang duplikat dalam daftar yang dikirim."
      );
    }
    seenKeys.add(key);

    const validated = await validateTicketMaterialRow(tx, normalized);

    if (isModemItem(validated.item)) {
      modemSerials.push(...parseModemSerials(validated.row.notes));
    }

    const usage = await tx.ticketMaterialUsage.create({
      data: buildTicketMaterialCreateData(ticketId, validated, createdById),
      select: {
        id: true,
        source: true,
        itemId: true,
        locationId: true,
        resellerId: true,
        resellerName: true,
        quantity: true,
        notes: true,
      },
    });

    created.push(serializeMaterialSnapshot(usage));
    descriptions.push(
      describeMaterialRow({
        ...normalized,
        item: validated.item,
        location: validated.location,
        reseller: validated.reseller,
        resellerName: validated.resellerName,
      })
    );
  }

  return { created, descriptions, modemSerials };
}

async function syncTicketMaterialUsages(tx, { ticketId, rows, status, createdById }) {
  if (status === "DONE") {
    throw new ServiceError(
      409,
      "Material tiket yang sudah DONE tidak dapat diubah melalui formulir tiket."
    );
  }

  if (status === "DIBATALKAN") {
    throw new ServiceError(
      409,
      "Material tiket yang sudah DIBATALKAN tidak dapat diubah."
    );
  }

  if (status === "PENDING") {
    throw new ServiceError(
      409,
      "Tiket sedang pending. Material tidak dapat diubah sampai pekerjaan dilanjutkan."
    );
  }

  const existing = await tx.ticketMaterialUsage.findMany({
    where: { ticketId },
    select: {
      id: true,
      source: true,
      itemId: true,
      locationId: true,
      resellerId: true,
      resellerName: true,
      quantity: true,
      notes: true,
      deductedAt: true,
      item: { select: { name: true, unit: true } },
      location: { select: { name: true } },
    },
  });

  const existingById = new Map(existing.map((usage) => [usage.id, usage]));
  const existingByKey = new Map(
    existing.map((usage) => [materialUsageKey(usage), usage])
  );
  const matchedIds = new Set();
  const added = [];
  const updated = [];
  const removed = [];
  const descriptions = [];
  const seenKeys = new Set();

  for (const row of rows) {
    const normalized = normalizeMaterialRow(row);
    const key = ticketMaterialKey(normalized);
    if (seenKeys.has(key)) {
      throw new ServiceError(
        409,
        "Terdapat material sumber yang duplikat dalam daftar yang dikirim."
      );
    }
    seenKeys.add(key);

    const current =
      (normalized.id && existingById.get(normalized.id)) ||
      existingByKey.get(key) ||
      null;

    if (current) {
      matchedIds.add(current.id);
    }

    const validated = await validateTicketMaterialRow(tx, normalized);
    const resellerId =
      normalized.source === "RESELLER" ? validated.reseller?.id || null : null;
    const resellerName =
      normalized.source === "RESELLER" ? validated.resellerName || null : null;

    if (!current) {
      const usage = await tx.ticketMaterialUsage.create({
        data: buildTicketMaterialCreateData(ticketId, validated, createdById),
        select: {
          id: true,
          source: true,
          itemId: true,
          locationId: true,
          resellerId: true,
          resellerName: true,
          quantity: true,
          notes: true,
        },
      });

      added.push(serializeMaterialSnapshot(usage));
      descriptions.push(
        `tambah ${describeMaterialRow({
          ...normalized,
          item: validated.item,
          location: validated.location,
          reseller: validated.reseller,
          resellerName,
        })}`
      );
      continue;
    }

    const changed =
      normalizeMaterialSource(current.source) !== normalized.source ||
      (current.itemId || null) !== (normalized.itemId || null) ||
      (current.locationId || null) !== (normalized.locationId || null) ||
      (current.resellerId || null) !== resellerId ||
      Number(current.quantity) !== Number(normalized.quantity) ||
      (current.notes || null) !== (normalized.notes || null);

    if (!changed) {
      continue;
    }

    const updatedUsage = await tx.ticketMaterialUsage.update({
      where: { id: current.id },
      data: {
        source: normalized.source,
        itemId: normalized.itemId,
        locationId: normalized.locationId,
        partnerId: null,
        partnerName: null,
        resellerId,
        resellerName,
        materialName: null,
        unit: null,
        quantity: normalized.quantity,
        notes: normalized.notes ?? null,
      },
      select: {
        id: true,
        source: true,
        itemId: true,
        locationId: true,
        resellerId: true,
        resellerName: true,
        quantity: true,
        notes: true,
      },
    });

    updated.push({
      before: serializeMaterialSnapshot(current),
      after: serializeMaterialSnapshot(updatedUsage),
    });
    descriptions.push(
      `ubah ${current.item?.name || current.materialName || "material"} â†’ ${describeMaterialRow({
        ...normalized,
        item: validated.item,
        location: validated.location,
        reseller: validated.reseller,
        resellerName,
      })}`
    );
  }

  for (const usage of existing) {
    if (matchedIds.has(usage.id)) continue;

    await tx.ticketMaterialUsage.delete({ where: { id: usage.id } });
    removed.push(serializeMaterialSnapshot(usage));
    descriptions.push(
      `hapus ${usage.item?.name || usage.materialName || "material"} ${usage.quantity.toString()} ${usage.unit || usage.item?.unit || ""}`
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
            fromPackageId: data.fromPackageId ?? null,
            fromPackageName: data.fromPackageName ?? null,
            toPackageId: data.toPackageId ?? null,
            toPackageName: data.toPackageName ?? null,
            serviceItemId: data.serviceItemId ?? null,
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
    case "PEMELIHARAAN":
      return {
        pemeliharaan: {
          create: {
            lokasi: data.lokasi,
            alamatLengkap: data.alamatLengkap,
            objek: data.objek,
            namaObjek: data.namaObjek,
            keteranganObjek: data.keteranganObjek,
            jenisPemeliharaan: data.jenisPemeliharaan,
            uraianPekerjaan: data.uraianPekerjaan,
            kondisiAwal: data.kondisiAwal,
            prioritas: data.prioritas || "NORMAL",
            keteranganTambahan: data.keteranganTambahan,
            mapUrl: data.mapUrl ?? null,
            longitude: data.longitude,
            latitude: data.latitude,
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
  sortBy = "ticketDate",
  sortOrder = "desc",
}) {
  await carryOverUnfinishedTickets();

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

  const orderBy =
    sortBy === "ticketNumber"
      ? [
          { status: "asc" },
          { ticketNumber: sortOrder },
          { createdAt: sortOrder },
        ]
      : [
          { status: "asc" },
          { ticketDate: sortOrder },
          { createdAt: sortOrder },
        ];

  const [items, totalCount, groupedByStatus, groupedByTypeStatus] =
    await prisma.$transaction([
    prisma.ticket.findMany({
      where,
      orderBy,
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
        specialReport: { select: { layanan: true } },
        installation: { select: { layanan: true } },
        maintenance: { select: { kendala: true, jenisGangguan: true } },
        pemeliharaan: {
          select: {
            namaObjek: true,
            objek: true,
            jenisPemeliharaan: true,
            lokasi: true,
          },
        },
        termination: { select: { aktivitas: true } },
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
        activities: {
          where: { action: "SERAH_TERIMA_TIKET" },
          select: { id: true },
          take: 1,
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

  const counts = {
    BARU: 0,
    PROSES: 0,
    PENDING: 0,
    MENUNGGU_VERIFIKASI: 0,
    DITOLAK: 0,
    DONE: 0,
    DIBATALKAN: 0,
  };
  for (const row of groupedByStatus) {
    const count = row?._count?._all;
    if (typeof count === "number" && Number.isFinite(count)) {
      counts[row.status] = count;
    }
  }

  const summary = {
    total:
      counts.BARU +
      counts.PROSES +
      counts.PENDING +
      counts.MENUNGGU_VERIFIKASI +
      counts.DITOLAK +
      counts.DONE +
      counts.DIBATALKAN,
    baru: counts.BARU,
    proses: counts.PROSES,
    pending: counts.PENDING,
    menungguVerifikasi: counts.MENUNGGU_VERIFIKASI,
    ditolak: counts.DITOLAK,
    done: counts.DONE,
    dibatalkan: counts.DIBATALKAN,
  };

  const typeCounts = {};
  for (const ticketType of TICKET_TYPES) {
    typeCounts[ticketType] = {
      BARU: 0,
      PROSES: 0,
      PENDING: 0,
      MENUNGGU_VERIFIKASI: 0,
      DITOLAK: 0,
      DONE: 0,
      DIBATALKAN: 0,
    };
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
      total:
        typeCount.BARU +
        typeCount.PROSES +
        typeCount.PENDING +
        typeCount.MENUNGGU_VERIFIKASI +
        typeCount.DITOLAK +
        typeCount.DONE +
        typeCount.DIBATALKAN,
      baru: typeCount.BARU,
      proses: typeCount.PROSES,
      pending: typeCount.PENDING,
      menungguVerifikasi: typeCount.MENUNGGU_VERIFIKASI,
      ditolak: typeCount.DITOLAK,
      done: typeCount.DONE,
      dibatalkan: typeCount.DIBATALKAN,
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
    cancelledAt: serializeDate(ticket.cancelledAt),
    cancelledById: ticket.cancelledById || null,
    cancelledByName: ticket.cancelledByName || null,
    cancelledReason: ticket.cancelledReason || null,
    cancelledFromStatus: ticket.cancelledFromStatus || null,
    pendingAt: serializeDate(ticket.pendingAt),
    pendingUntil: serializeDate(ticket.pendingUntil),
    pendingReason: ticket.pendingReason || null,
    pendingById: ticket.pendingById || null,
    pendingByName: ticket.pendingByName || null,
    pendingFromStatus: ticket.pendingFromStatus || null,
      ticketDate: ticket.ticketDate.toISOString(),
      customerName: ticket.customerName,
      customerPhone: ticket.customerPhone,
      serviceSummary:
        ticket.type === "MAINTENANCE"
          ? ticket.maintenance?.kendala ||
            ticket.maintenance?.jenisGangguan ||
            null
          : ticket.type === "LAPORAN_KHUSUS"
            ? ticket.specialReport?.layanan || null
            : ticket.type === "INSTALASI"
              ? ticket.installation?.layanan || null
              : ticket.type === "TERMINASI"
              ? ticket.termination?.aktivitas || null
              : ticket.type === "PEMELIHARAAN"
                ? ticket.pemeliharaan?.namaObjek ||
                  ticket.pemeliharaan?.jenisPemeliharaan ||
                  ticket.pemeliharaan?.lokasi ||
                  null
                : null,
      technicians: ticket.assignments.map(
        (assignment) => assignment.technician.name
      ),
      technicianIds: ticket.assignments.map(
        (assignment) => assignment.technicianId
      ),
      primaryTechnician: ticket.assignments[0]?.technician.name || null,
      hasHandover: ticket.activities.length > 0,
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
    hasHandover: (ticket.activities || []).some(
      (activity) => activity.action === "SERAH_TERIMA_TIKET"
    ),
    periodKey: ticket.periodKey,
    periodLabel: getPeriodLabel(ticket.periodKey),
    type: ticket.type,
    typeLabel: TICKET_TYPE_LABELS[ticket.type] || ticket.type,
    status: ticket.status,
    statusLabel: TICKET_STATUS_LABELS[ticket.status] || ticket.status,
    broadcastEnabled: ticket.broadcastEnabled !== false,
    cancelledAt: serializeDate(ticket.cancelledAt),
    cancelledById: ticket.cancelledById || null,
    cancelledByName: ticket.cancelledByName || null,
    cancelledReason: ticket.cancelledReason || null,
    cancelledFromStatus: ticket.cancelledFromStatus || null,
    pendingAt: serializeDate(ticket.pendingAt),
    pendingUntil: serializeDate(ticket.pendingUntil),
    pendingReason: ticket.pendingReason || null,
    pendingById: ticket.pendingById || null,
    pendingByName: ticket.pendingByName || null,
    pendingFromStatus: ticket.pendingFromStatus || null,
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
    salesFeeSnapshot:
      ticket.salesFeeSnapshot !== null && ticket.salesFeeSnapshot !== undefined
        ? serializeFeeNumber(ticket.salesFeeSnapshot)
        : null,
    generalNotes: ticket.generalNotes,
    noMaterialNote: ticket.noMaterialNote || null,
    noMaterialNoteAt: serializeDate(ticket.noMaterialNoteAt),
    noMaterialNoteBy: ticket.noMaterialNoteBy
      ? { id: ticket.noMaterialNoteBy.id, name: ticket.noMaterialNoteBy.name }
      : null,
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
          housePhotoUrl: ticket.customer.housePhotoPath
            ? `/api/tickets/${ticket.id}/customer-house-photo/file${
                ticket.customer.housePhotoUpdatedAt
                  ? `?v=${encodeURIComponent(
                      ticket.customer.housePhotoUpdatedAt.toISOString()
                    )}`
                  : ""
              }`
            : null,
          housePhotoUpdatedAt: serializeDate(
            ticket.customer.housePhotoUpdatedAt
          ),
          packageId: ticket.customer.packageId || null,
          packageName:
            ticket.customer.packageName ||
            ticket.customer.servicePackage?.name ||
            null,
          servicePackage: ticket.customer.servicePackage
            ? {
                id: ticket.customer.servicePackage.id,
                name: ticket.customer.servicePackage.name,
                speedMbps: ticket.customer.servicePackage.speedMbps,
                isActive: ticket.customer.servicePackage.isActive,
              }
            : null,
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
    specialReport: ticket.specialReport
      ? {
          ...ticket.specialReport,
          packageChangedAt: serializeDate(
            ticket.specialReport.packageChangedAt
          ),
          fromPackage: ticket.specialReport.fromPackage
            ? {
                id: ticket.specialReport.fromPackage.id,
                name: ticket.specialReport.fromPackage.name,
                speedMbps: ticket.specialReport.fromPackage.speedMbps,
              }
            : null,
          toPackage: ticket.specialReport.toPackage
            ? {
                id: ticket.specialReport.toPackage.id,
                name: ticket.specialReport.toPackage.name,
                speedMbps: ticket.specialReport.toPackage.speedMbps,
              }
            : null,
          serviceItem: ticket.specialReport.serviceItem
            ? {
                id: ticket.specialReport.serviceItem.id,
                name: ticket.specialReport.serviceItem.name,
              }
            : null,
          packageChangedBy: ticket.specialReport.packageChangedBy
            ? {
                id: ticket.specialReport.packageChangedBy.id,
                name: ticket.specialReport.packageChangedBy.name,
              }
            : null,
        }
      : ticket.specialReport,
    installation: ticket.installation
      ? {
          ...ticket.installation,
          // SN MODEM otomatis dari material modem tiket ini (per tiket).
          snModem: getDerivedInstallationSnModem(ticket),
        }
      : ticket.installation,
    maintenance: ticket.maintenance
      ? {
          ...ticket.maintenance,
          // SN MODEM LAMA dari pengembalian material modem, SN MODEM BARU
          // dari pemakaian material modem pada tiket ini.
          ...getDerivedMaintenanceSnModem(ticket),
        }
      : ticket.maintenance,
    pemeliharaan: ticket.pemeliharaan
      ? {
          ...ticket.pemeliharaan,
          longitude: serializeDecimal(ticket.pemeliharaan.longitude),
          latitude: serializeDecimal(ticket.pemeliharaan.latitude),
        }
      : ticket.pemeliharaan,
    termination: ticket.termination
      ? {
          ...ticket.termination,
          longitude: serializeDecimal(ticket.termination.longitude),
          latitude: serializeDecimal(ticket.termination.latitude),
        }
      : ticket.termination,
    workActivities: (ticket.workActivities || []).map((activity) =>
      serializeTicketWorkActivity(activity)
    ),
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
      pendingAt: serializeDate(assignment.pendingAt),
      pendingTotalSeconds: assignment.pendingTotalSeconds ?? 0,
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
      source: usage.source || "GUDANG_KANTOR",
      sourceLabel:
        usage.source === "RESELLER" ? "Gudang Reseller" : "Gudang Kantor",
      itemId: usage.itemId,
      locationId: usage.locationId,
      resellerId: usage.resellerId,
      resellerName: usage.resellerName || usage.reseller?.name || null,
      createdById: usage.createdById,
      createdByName: usage.createdBy?.name || null,
      materialName: usage.materialName || usage.item?.name || null,
      unit: usage.unit || usage.item?.unit || null,
      quantity: serializeDecimal(usage.quantity),
      notes: usage.notes,
      deductedAt: serializeDate(usage.deductedAt),
      createdAt: serializeDate(usage.createdAt),
      updatedAt: serializeDate(usage.updatedAt),
      item: usage.item
        ? {
            id: usage.item.id,
            code: usage.item.code,
            name: usage.item.name,
            unit: usage.item.unit,
            categoryName: usage.item.category?.name || null,
          }
        : null,
      location: usage.location
        ? {
            id: usage.location.id,
            code: usage.location.code,
            name: usage.location.name,
            type: usage.location.type,
            resellerId: usage.location.resellerId,
          }
        : null,
      reseller: usage.reseller
        ? { id: usage.reseller.id, name: usage.reseller.name }
        : null,
    })),
    materialReturns: (ticket.materialReturns || []).map((materialReturn) => ({
      id: materialReturn.id,
      itemId: materialReturn.itemId,
      locationId: materialReturn.toLocationId,
      sourceUsageId: materialReturn.sourceUsageId || null,
      quantity: serializeDecimal(materialReturn.quantity),
      serialNumbers: Array.isArray(materialReturn.serialNumbers)
        ? materialReturn.serialNumbers.map((serial) => String(serial))
        : [],
      notes:
        materialReturn.conditionNotes || materialReturn.returnReason || null,
      conditionNotes: materialReturn.conditionNotes || null,
      returnReason: materialReturn.returnReason || null,
      inventoryTransactionId: materialReturn.inventoryTransactionId || null,
      processedAt: serializeDate(materialReturn.processedAt),
      processedById: materialReturn.processedById || null,
      processedByName: materialReturn.processedBy?.name || null,
      createdAt: serializeDate(materialReturn.createdAt),
      updatedAt: serializeDate(materialReturn.updatedAt),
      item: materialReturn.item
        ? {
            id: materialReturn.item.id,
            code: materialReturn.item.code,
            name: materialReturn.item.name,
            unit: materialReturn.item.unit,
            categoryName: materialReturn.item.category?.name || null,
          }
        : null,
      location: materialReturn.toLocation
        ? {
            id: materialReturn.toLocation.id,
            code: materialReturn.toLocation.code,
            name: materialReturn.toLocation.name,
            type: materialReturn.toLocation.type,
            resellerId: materialReturn.toLocation.resellerId,
          }
        : null,
    })),
    evidences: (ticket.evidences || []).map((evidence) =>
      serializeTicketEvidence(evidence)
    ),
  };
}

export async function getTicketDetail({ user, ticketId }) {
  await carryOverUnfinishedTickets();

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
          servicePackage: {
            select: { id: true, name: true, speedMbps: true, isActive: true },
          },
        },
      },
      servicePackage: true,
      salesPartner: true,
      executorPartner: true,
      createdBy: { select: { id: true, name: true, email: true } },
      noMaterialNoteBy: { select: { id: true, name: true } },
      specialReport: {
        include: {
          fromPackage: {
            select: { id: true, name: true, speedMbps: true },
          },
          toPackage: {
            select: { id: true, name: true, speedMbps: true },
          },
          serviceItem: { select: { id: true, name: true } },
          packageChangedBy: { select: { id: true, name: true } },
        },
      },
      installation: {
        include: {
          area: { select: { id: true, code: true, name: true } },
          reseller: { select: { id: true, name: true } },
        },
      },
      workActivities: {
        orderBy: { createdAt: "asc" },
        include: {
          createdBy: { select: { id: true, name: true } },
        },
      },
      maintenance: true,
      pemeliharaan: true,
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
              additionalRoles: {
                select: { role: { select: { name: true } } },
              },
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
              resellerId: true,
            },
          },
          reseller: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
      },
      materialReturns: {
        orderBy: { createdAt: "asc" },
        include: {
          item: {
            select: {
              id: true,
              code: true,
              name: true,
              unit: true,
              category: { select: { name: true } },
            },
          },
          toLocation: {
            select: {
              id: true,
              code: true,
              name: true,
              type: true,
              resellerId: true,
            },
          },
          processedBy: { select: { id: true, name: true } },
        },
      },
      evidences: {
        orderBy: { createdAt: "asc" },
        include: {
          uploadedBy: { select: { id: true, name: true } },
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
        (assignment.status !== "DIBATALKAN" ||
          ticket.status === "DIBATALKAN")
    );
    const hasHandedOver = ticket.activities.some(
      (activity) =>
        activity.actorId === user.id &&
        activity.action === "SERAH_TERIMA_TIKET"
    );

    if (!isAssigned && !hasHandedOver) {
      throw new ServiceError(403, "Anda tidak memiliki akses ke tiket ini.");
    }
  }

  if (ticket.type === "MAINTENANCE" && ticket.maintenance) {
    const candidates = [
      ticket.maintenance.jenisGangguan,
      ticket.maintenance.kendala,
    ]
      .filter(Boolean)
      .map((value) => String(value).trim().toLowerCase());

    if (candidates.length > 0) {
      const serviceItems = await prisma.serviceItem.findMany({
        where: { type: "MAINTENANCE" },
        select: { name: true, category: true },
      });
      const matchedItem = serviceItems.find((item) =>
        candidates.includes(item.name.trim().toLowerCase())
      );

      if (matchedItem) {
        if (matchedItem.category) {
          ticket.maintenance.kategoriGangguan = matchedItem.category;
        }
        if (!ticket.maintenance.jenisGangguan) {
          ticket.maintenance.jenisGangguan = matchedItem.name;
        }
      }
    }
  }

  const serialized = serializeTicketDetail(ticket);
  if (serialized.pemeliharaan?.objek) {
    const maintenanceObject = await prisma.maintenanceObject.findFirst({
      where: {
        code: { equals: serialized.pemeliharaan.objek, mode: "insensitive" },
      },
      select: { name: true },
    });
    if (maintenanceObject?.name) {
      serialized.pemeliharaan = {
        ...serialized.pemeliharaan,
        objekLabel: maintenanceObject.name,
      };
    }
  }
  const locationRows = await prisma.$queryRaw`
    SELECT "completionLatitude", "completionLongitude"
    FROM "Ticket"
    WHERE "id" = ${ticketId}::uuid
  `;
  const loc = locationRows?.[0] || {};
  return {
    ...serialized,
    completionLatitude:
      loc.completionLatitude != null ? Number(loc.completionLatitude) : null,
    completionLongitude:
      loc.completionLongitude != null ? Number(loc.completionLongitude) : null,
  };
}

async function resolveTicketRelations(tx, data) {
  if (data.type === "PEMELIHARAAN") {
    const rawObjek = String(data.objek || "").trim();
    const maintenanceObject = await tx.maintenanceObject.findFirst({
      where: {
        code: { equals: rawObjek, mode: "insensitive" },
        isActive: true,
      },
      select: { code: true },
    });
    if (!maintenanceObject) {
      throw new ServiceError(
        400,
        "Objek pemeliharaan tidak ditemukan atau nonaktif."
      );
    }

    const displayName =
      String(data.namaObjek || "").trim() ||
      String(data.lokasi || "").trim() ||
      "Pemeliharaan";
    return {
      ...data,
      objek: maintenanceObject.code,
      customerId: null,
      customerName: displayName,
      customerPhone: null,
      customerAddress: data.alamatLengkap ?? null,
      packageId: null,
      packageName: null,
      salesName: null,
      salesPartnerId: null,
      executorPartnerId: null,
      prioritas: data.prioritas || "NORMAL",
    };
  }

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

    if (data.packageId) {
      selectedPackage = await tx.servicePackage.findUnique({
        where: { id: data.packageId },
        select: {
          id: true,
          name: true,
          speedMbps: true,
          salesFee: true,
          isActive: true,
        },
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
    let resolvedAreaCode = "";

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
          select: { id: true, code: true },
        });

        if (!area) {
          throw new ServiceError(404, "Area tidak ditemukan.");
        }

        resolvedAreaCode = String(area.code || "").trim();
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
    const salesFeeSnapshot = selectedPackage
      ? serializeNullableFeeNumber(selectedPackage.salesFee)
      : serializeNullableFeeNumber(customer?.servicePackage?.salesFee);

    let effectiveCustomerName = data.customerName ?? customer?.name ?? null;
    if (!customer && effectiveCustomerName && resolvedAreaCode) {
      const rawName = String(effectiveCustomerName).trim();
      let baseName = rawName;
      if (rawName) {
        const knownAreas = await tx.area.findMany({
          select: { code: true },
        });
        const matchedPrefix = knownAreas
          .map((area) => String(area.code || "").trim())
          .filter(Boolean)
          .find((code) =>
            rawName.toUpperCase().startsWith(`${code.toUpperCase()} - `)
          );
        if (matchedPrefix) {
          baseName = rawName.slice(matchedPrefix.length + 3).trim();
        }
      }
      if (baseName) {
        effectiveCustomerName = `${resolvedAreaCode} - ${baseName}`;
      } else if (!rawName) {
        effectiveCustomerName = rawName;
      }
    }

    return {
      ...data,
      customerId: customer?.id ?? null,
      customerName: effectiveCustomerName,
      customerPhone: installationPhone ?? customer?.phone ?? null,
      customerAddress: data.customerAddress ?? customer?.address ?? null,
      areaId: resolvedAreaId,
      resellerId: resolvedResellerId,
      packageId,
      packageName,
      salesFeeSnapshot,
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

  let serviceItemId = null;
  let fromPackageId = null;
  let fromPackageName = null;
  let toPackageId = null;
  let toPackageName = null;

  if (data.type === "LAPORAN_KHUSUS") {
    if (data.layanan) {
      const serviceItem = await tx.serviceItem.findFirst({
        where: {
          type: "LAPORAN_KHUSUS",
          name: { equals: data.layanan, mode: "insensitive" },
        },
        select: { id: true },
      });
      serviceItemId = serviceItem?.id || null;
    }

    fromPackageId = customer.packageId ?? null;
    fromPackageName =
      customer.packageName ??
      customer.servicePackage?.name ??
      packageName ??
      null;

    if (isPackageChangeSpecialReport(data.layanan) && data.toPackageId) {
      const targetPackage = await tx.servicePackage.findUnique({
        where: { id: data.toPackageId },
        select: { id: true, name: true, isActive: true },
      });

      if (!targetPackage || !targetPackage.isActive) {
        throw new ServiceError(
          404,
          "Paket tujuan tidak ditemukan atau nonaktif."
        );
      }

      toPackageId = targetPackage.id;
      toPackageName = targetPackage.name;
    }
  }

  return {
    ...data,
    customerId: customer.id,
    customerName: customer.name,
    customerPhone: customer.phone,
    customerAddress: customer.address,
    packageId,
    packageName,
    serviceItemId,
    fromPackageId,
    fromPackageName,
    toPackageId,
    toPackageName,
  };
}

export async function createTicket({ actor, data, meta }) {
  const isTechnicianCreator = actor.roleName === ROLES.TEKNISI;

  if (isTechnicianCreator) {
    if (!canTechnicianCreateTicketType(actor, data.type)) {
      throw new ServiceError(
        403,
        "Hanya Teknisi dengan role tambahan SERPO yang dapat membuat tiket INSTALASI, TERMINASI, atau PEMELIHARAAN."
      );
    }
  } else if (!hasPermission(actor, PERMISSIONS.TICKETS_CREATE)) {
    throw new ServiceError(403, "Anda tidak memiliki izin membuat tiket.");
  }

  // Tiket yang dibuat teknisi langsung melekat ke pembuatnya
  // (status PROSES + assignment DIAMBIL) tanpa Ambil Tiket.
  const autoAssignToCreator = isTechnicianCreator;
  const broadcastEnabled =
    data.type === "TERMINASI" ? true : data.broadcastEnabled !== false;

  if (isTechnicianCreator && data.assigneeId && data.assigneeId !== actor.id) {
    throw new ServiceError(
      403,
      "Teknisi tidak dapat menugaskan tiket kepada petugas lain."
    );
  }

  if (
    data.type === "TERMINASI" &&
    Array.isArray(data.materialUsages) &&
    data.materialUsages.length > 0
  ) {
    throw new ServiceError(
      400,
      "Material tidak dapat diisi saat membuat tiket Terminasi. Tambahkan material setelah tiket dibuat melalui halaman detail tiket."
    );
  }

  if (data.type === "PEMELIHARAAN") {
    await ensureDefaultMaintenanceObjects();
  }

  await carryOverUnfinishedTickets();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const pendingPushes = [];
      const created = await prisma.$transaction(async (tx) => {
        const resolved = await resolveTicketRelations(tx, data);

        let assignedUser = null;
        if (autoAssignToCreator) {
          assignedUser = {
            id: actor.id,
            name: actor.name,
            role: { name: ROLES.TEKNISI },
          };
        } else if (data.assigneeId) {
          const assignee = await tx.user.findUnique({
            where: { id: data.assigneeId },
            select: {
              id: true,
              name: true,
              isActive: true,
              role: { select: { name: true } },
            },
          });

          if (
            !assignee ||
            !assignee.isActive ||
            ![ROLES.TEKNISI, ROLES.NOC, ROLES.HELPDESK].includes(
              assignee.role?.name
            )
          ) {
            throw new ServiceError(
              400,
              "Petugas yang dipilih pada field Ditugaskan ke harus Teknisi, NOC, atau Helpdesk aktif."
            );
          }
          assignedUser = assignee;
        }

        const now = new Date();
        const initialStatus = assignedUser ? "PROSES" : "BARU";
        const periodKey = getPeriodKey(now);
        const ticketDate =
          resolved.ticketDate instanceof Date &&
          !Number.isNaN(resolved.ticketDate.getTime())
            ? resolved.ticketDate
            : now;
        const ticketNumber = await allocateTicketNumber(tx, resolved.type);
        const detailPayload = buildDetailCreatePayload(resolved);

        const ticket = await tx.ticket.create({
          data: {
            ticketNumber,
            periodKey,
            type: resolved.type,
            status: initialStatus,
            ticketDate,
            customerName: resolved.customerName,
            customerPhone: resolved.customerPhone,
            customerAddress: resolved.customerAddress,
            customerId: resolved.customerId,
            packageId: resolved.packageId,
            packageName: resolved.packageName,
            salesName: resolved.salesName,
            ...(resolved.type === "INSTALASI"
              ? { salesFeeSnapshot: resolved.salesFeeSnapshot ?? null }
              : {}),
            salesPartnerId: resolved.salesPartnerId,
            executorPartnerId: resolved.executorPartnerId,
            generalNotes: resolved.generalNotes,
            createdById: actor.id,
            broadcastEnabled,
            createdAt: now,
            ...detailPayload,
          },
          select: { id: true, ticketNumber: true, type: true },
        });

        if (assignedUser) {
          await tx.ticketAssignment.create({
            data: {
              ticketId: ticket.id,
              technicianId: assignedUser.id,
              assignedById: autoAssignToCreator ? null : actor.id,
              status: "DIAMBIL",
              acceptedAt: now,
            },
          });

          if (
            assignedUser.role?.name === ROLES.NOC &&
            resolved.type === "MAINTENANCE"
          ) {
            await tx.ticketMaintenance.updateMany({
              where: { ticketId: ticket.id },
              data: { noc: assignedUser.name },
            });
          } else if (
            assignedUser.role?.name === ROLES.NOC &&
            resolved.type === "LAPORAN_KHUSUS"
          ) {
            await tx.ticketSpecialReport.updateMany({
              where: { ticketId: ticket.id },
              data: { noc: assignedUser.name },
            });
          }
        }

        let initialMaterial = { created: [], descriptions: [] };

        if (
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
            createdById: actor.id,
          });

          if (
            resolved.type === "INSTALASI" &&
            initialMaterial.modemSerials?.length > 0
          ) {
            await syncInstallationSnModemFromMaterials(tx, ticket.id);
          }
        }

        await tx.ticketActivity.create({
          data: {
            ticketId: ticket.id,
            actorId: actor.id,
            fromStatus: null,
            toStatus: initialStatus,
            action: "TIKET_DIBUAT",
            description: assignedUser
              ? `Tiket ${TICKET_TYPE_LABELS[ticket.type]} diterbitkan dan ditugaskan kepada ${assignedUser.name}${assignedUser.role?.name ? ` (${assignedUser.role.name})` : ""}.`
              : `Tiket ${TICKET_TYPE_LABELS[ticket.type]} diterbitkan.`,
          },
        });

        if (initialMaterial.descriptions.length > 0) {
          await tx.ticketActivity.create({
            data: {
              ticketId: ticket.id,
              actorId: actor.id,
              fromStatus: initialStatus,
              toStatus: initialStatus,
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
            status: initialStatus,
            customerId: resolved.customerId,
            customerName: resolved.customerName,
            packageId: resolved.packageId,
            ...(resolved.type === "INSTALASI"
              ? { salesFeeSnapshot: resolved.salesFeeSnapshot ?? null }
              : {}),
            broadcastEnabled,
            ...(assignedUser
              ? {
                  assignedUserId: assignedUser.id,
                  assignedRoleName: assignedUser.role?.name || null,
                }
              : {}),
          },
          ipAddress: meta?.ipAddress || null,
          userAgent: meta?.userAgent || null,
        });

        if (autoAssignToCreator) {
          const helpdeskIds = await getActiveUserIdsByRole(tx, ROLES.HELPDESK);
          await notifyUsers(
            tx,
            helpdeskIds,
            {
              ticketId: ticket.id,
              title: `Tiket ${TICKET_TYPE_LABELS[ticket.type]} Dibuat`,
              message: `${ticket.ticketNumber} · ${TICKET_TYPE_LABELS[ticket.type]} untuk ${resolved.customerName} dibuat dan langsung ditangani ${actor.name}.`,
            },
            pendingPushes
          );
        } else if (assignedUser) {
          await notifyUsers(
            tx,
            [assignedUser.id],
            {
              ticketId: ticket.id,
              title: "Ditugaskan ke Tiket",
              message: `${ticket.ticketNumber} · ${TICKET_TYPE_LABELS[ticket.type]} untuk ${resolved.customerName} ditugaskan kepada Anda oleh ${actor.name}.`,
            },
            pendingPushes
          );
        }

        return ticket;
      });

      dispatchQueuedPushes(pendingPushes);
      const detail = await getTicketDetail({ user: actor, ticketId: created.id });
      let notificationTicket = detail;
      if (
        detail.type === "MAINTENANCE" &&
        !detail.maintenance?.kategoriGangguan &&
        detail.maintenance?.kendala
      ) {
        const serviceItem = await prisma.serviceItem.findFirst({
          where: {
            type: "MAINTENANCE",
            name: { equals: detail.maintenance.kendala, mode: "insensitive" },
          },
          select: { category: true },
        });
        if (serviceItem?.category) {
          notificationTicket = {
            ...detail,
            maintenance: {
              ...detail.maintenance,
              kategoriGangguan: serviceItem.category,
            },
          };
        }
      }
      await notifyTicketAction({
        action: "Tiket Baru",
        ticket: notificationTicket,
        actor,
        // Telegram selalu menerima notifikasi Tiket Baru; opsi Gunakan
        // Broadcast hanya mengatur pengiriman broadcast WhatsApp.
        whatsappEnabled: broadcastEnabled,
        occurredAt: detail.createdAt ? new Date(detail.createdAt) : new Date(),
      });
      return detail;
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

export async function takeTicket() {
  throw new ServiceError(
    403,
    "Pengambilan tiket mandiri sudah tidak tersedia. Tiket hanya dapat dikerjakan setelah ditugaskan oleh Helpdesk."
  );
}

export async function getTicketTechnicianOptions({ search = "" } = {}) {
  const where = {
    isActive: true,
    role: { name: { in: [ROLES.TEKNISI, ROLES.HELPDESK] } },
  };

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ role: { name: "asc" } }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
    },
    take: 50,
  });

  return users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    roleName: user.role?.name || null,
  }));
}

export async function addTicketTechnician({
  actor,
  ticketId,
  technicianId,
  meta,
}) {
  const pendingPushes = [];
  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockTicketRow(tx, ticketId);
      const ticket = await tx.ticket.findUnique({
        where: { id: ticketId },
        select: {
          id: true,
          ticketNumber: true,
          customerName: true,
          status: true,
        },
      });

      if (!ticket) {
        throw new ServiceError(404, "Tiket tidak ditemukan.");
      }

      if (ticket.status === "DONE") {
        throw new ServiceError(
          409,
          "Teknisi tidak dapat ditambahkan pada tiket yang sudah DONE."
        );
      }

      if (!["BARU", "PROSES", "DITOLAK"].includes(ticket.status)) {
        throw new ServiceError(
          409,
          ticket.status === "DIBATALKAN"
            ? TICKET_CANCELLED_MESSAGE
            : "Teknisi hanya dapat ditambahkan pada tiket berstatus BARU, PROSES, atau DITOLAK."
        );
      }

      const actorAssignment = await tx.ticketAssignment.findFirst({
        where: {
          ticketId,
          technicianId: actor.id,
          status: "DIAMBIL",
        },
        select: { id: true },
      });

      const canAssign =
        actor.roleName === ROLES.SUPER_ADMIN ||
        (actor.roleName !== ROLES.TEKNISI &&
          hasPermission(actor, PERMISSIONS.TICKETS_UPDATE)) ||
        Boolean(actorAssignment);

      if (!canAssign) {
        throw new ServiceError(
          403,
          "Anda tidak memiliki izin menambahkan teknisi ke tiket ini."
        );
      }

      const technician = await tx.user.findUnique({
        where: { id: technicianId },
        select: {
          id: true,
          name: true,
          isActive: true,
          role: { select: { name: true } },
        },
      });

      if (
        !technician ||
        !technician.isActive ||
        ![ROLES.TEKNISI, ROLES.HELPDESK].includes(technician.role?.name)
      ) {
        throw new ServiceError(
          404,
          "Petugas tidak ditemukan atau nonaktif."
        );
      }

      const existingAssignment = await tx.ticketAssignment.findUnique({
        where: {
          ticketId_technicianId: { ticketId, technicianId },
        },
        select: { id: true, status: true },
      });

      if (existingAssignment && existingAssignment.status !== "DIBATALKAN") {
        throw new ServiceError(
          409,
          "Teknisi ini sudah ditugaskan ke tiket ini."
        );
      }

      const now = new Date();
      const activatesTicket = ticket.status === "BARU";
      const assignmentStatus =
        ticket.status === "PROSES" ||
        ticket.status === "DITOLAK" ||
        activatesTicket
          ? "DIAMBIL"
          : "DITUGASKAN";
      const nextStatus = activatesTicket ? "PROSES" : ticket.status;

      const assignmentData = {
        status: assignmentStatus,
        assignedById: actor.id,
        acceptedAt: assignmentStatus === "DIAMBIL" ? now : null,
        completedAt: null,
      };

      const assignment = existingAssignment
        ? await tx.ticketAssignment.update({
            where: { id: existingAssignment.id },
            data: assignmentData,
          })
        : await tx.ticketAssignment.create({
            data: {
              ticketId,
              technicianId,
              ...assignmentData,
            },
          });

      if (activatesTicket) {
        await tx.ticket.update({
          where: { id: ticketId },
          data: { status: "PROSES" },
        });
      }

      await tx.ticketActivity.create({
        data: {
          ticketId,
          actorId: actor.id,
          fromStatus: ticket.status,
          toStatus: nextStatus,
          action: "TEKNISI_DITAMBAHKAN",
          description: `${actor.name} menugaskan ${technician.name} sebagai petugas tiket ini.`,
        },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_TECHNICIAN_ADDED",
        entity: "TicketAssignment",
        entityId: assignment.id,
        newData: {
          ticketId,
          ticketNumber: ticket.ticketNumber,
          technicianId,
          technicianName: technician.name,
          assignmentStatus,
          ticketStatus: nextStatus,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      await notifyUsers(
        tx,
        [technicianId],
        {
          ticketId,
          title: "Ditugaskan ke Tiket",
          message: `Anda ditambahkan sebagai petugas pada tiket ${ticket.ticketNumber} · ${ticket.customerName} oleh ${actor.name}.`,
        },
        pendingPushes
      );

      return assignment;
    });
    dispatchQueuedPushes(pendingPushes);
    return result;
  } catch (error) {
    if (error?.code === "P2002") {
      throw new ServiceError(409, "Teknisi ini sudah ditugaskan ke tiket ini.");
    }
    throw error;
  }
}

function getHandoverTargetRoleNames(actorRoleName) {
  if (actorRoleName === ROLES.HELPDESK) {
    return [ROLES.HELPDESK, ROLES.TEKNISI];
  }
  if (actorRoleName === ROLES.NOC) {
    return [ROLES.TEKNISI];
  }
  if (actorRoleName === ROLES.TEKNISI) {
    return [ROLES.TEKNISI];
  }
  return [];
}

export async function getTicketHandoverOptions({
  search = "",
  actorRoleName = ROLES.TEKNISI,
} = {}) {
  const targetRoleNames = getHandoverTargetRoleNames(actorRoleName);
  if (targetRoleNames.length === 0) {
    return [];
  }

  const where = {
    isActive: true,
    role: {
      name: { in: targetRoleNames },
      permissions: {
        some: { permission: { key: PERMISSIONS.TICKETS_TAKE } },
      },
    },
  };

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ role: { name: "asc" } }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
    },
    take: 50,
  });

  return users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    roleName: user.role?.name || null,
  }));
}

export async function handoverTicket({
  actor,
  ticketId,
  targetUserId,
  notes,
  meta,
}) {
  if (
    actor.roleName !== ROLES.TEKNISI &&
    actor.roleName !== ROLES.HELPDESK &&
    actor.roleName !== ROLES.NOC
  ) {
    throw new ServiceError(
      403,
      "Handover tiket hanya dapat dilakukan oleh petugas dengan role TEKNISI, NOC, atau HELPDESK."
    );
  }

  if (!hasPermission(actor, PERMISSIONS.TICKETS_TAKE)) {
    throw new ServiceError(403, "Anda tidak memiliki izin serah terima tiket.");
  }

  const handoverNotes = String(notes || "").trim().slice(0, 500);

  const pendingPushes = [];
  const result = await prisma.$transaction(async (tx) => {
    await lockTicketRow(tx, ticketId);
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ticketNumber: true,
        customerName: true,
        status: true,
        assignments: {
          select: { id: true, technicianId: true, status: true },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status !== "PROSES" && ticket.status !== "DITOLAK") {
      throw new ServiceError(
        409,
        "Hanya tiket berstatus PROSES atau DITOLAK yang dapat diserahterimakan."
      );
    }

    const actorAssignment = ticket.assignments.find(
      (assignment) =>
        assignment.technicianId === actor.id && assignment.status === "DIAMBIL"
    );

    if (!actorAssignment) {
      throw new ServiceError(
        403,
        "Hanya petugas yang sedang menangani tiket ini yang dapat melakukan serah terima."
      );
    }

    if (targetUserId === actor.id) {
      throw new ServiceError(
        400,
        "Tiket tidak dapat diserahterimakan kepada diri sendiri."
      );
    }

    const target = await tx.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        name: true,
        isActive: true,
        role: {
          select: {
            name: true,
            permissions: {
              select: { permission: { select: { key: true } } },
            },
          },
        },
      },
    });

    if (!target || !target.isActive) {
      throw new ServiceError(404, "Petugas tujuan tidak ditemukan atau nonaktif.");
    }

    const allowedTargetRoles = getHandoverTargetRoleNames(actor.roleName);
    const targetCanHandle =
      allowedTargetRoles.includes(target.role?.name) &&
      target.role?.permissions.some(
        (rp) => rp.permission?.key === PERMISSIONS.TICKETS_TAKE
      );

    if (!targetCanHandle) {
      throw new ServiceError(
        400,
        actor.roleName === ROLES.HELPDESK
          ? "Handover Helpdesk hanya dapat ditujukan kepada petugas Helpdesk atau Teknisi aktif yang berwenang."
          : actor.roleName === ROLES.NOC
            ? "Handover NOC hanya dapat ditujukan kepada Teknisi aktif yang berwenang."
            : "Handover Teknisi hanya dapat ditujukan kepada Teknisi aktif yang berwenang."
      );
    }

    const existingTargetAssignment = ticket.assignments.find(
      (assignment) => assignment.technicianId === target.id
    );
    const targetAssignmentRecord = existingTargetAssignment
      ? await tx.ticketAssignment.findUnique({
          where: { id: existingTargetAssignment.id },
          select: { id: true, status: true },
        })
      : null;

    if (
      targetAssignmentRecord &&
      targetAssignmentRecord.status !== "DIBATALKAN"
    ) {
      throw new ServiceError(
        409,
        "Petugas tujuan sudah tercatat sebagai pelaksana tiket ini."
      );
    }

    const now = new Date();

    // Batalkan penugasan aktif teknisi asal yang melakukan handover.
    // Teknisi pelaksana lain (jika ada) tetap aktif menangani tiket.
    const cancelled = await tx.ticketAssignment.updateMany({
      where: {
        id: actorAssignment.id,
        ticketId,
        technicianId: actor.id,
        status: "DIAMBIL",
      },
      data: { status: "DIBATALKAN" },
    });

    if (cancelled.count === 0) {
      throw new ServiceError(
        409,
        "Penugasan aktif tiket sudah berubah. Muat ulang halaman lalu coba lagi."
      );
    }

    const targetAssignmentData = {
      status: "DIAMBIL",
      assignedById: actor.id,
      acceptedAt: now,
      completedAt: null,
      notes: handoverNotes || null,
    };

    const targetAssignment = targetAssignmentRecord
      ? await tx.ticketAssignment.update({
          where: { id: targetAssignmentRecord.id },
          data: targetAssignmentData,
        })
      : await tx.ticketAssignment.create({
          data: {
            ticketId,
            technicianId: target.id,
            ...targetAssignmentData,
          },
        });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: ticket.status,
        action: "SERAH_TERIMA_TIKET",
        description: `${actor.name} menyerahkan tiket kepada ${target.name}${target.role?.name ? ` (${target.role.name})` : ""}${handoverNotes ? ` · Catatan: ${handoverNotes}` : ""}.`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_HANDED_OVER",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        ticketNumber: ticket.ticketNumber,
        assignmentId: actorAssignment.id,
        technicianId: actor.id,
        technicianName: actor.name,
      },
      newData: {
        ticketNumber: ticket.ticketNumber,
        assignmentId: targetAssignment.id,
        technicianId: target.id,
        technicianName: target.name,
        roleName: target.role?.name || null,
        notes: handoverNotes || null,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    await notifyUsers(
      tx,
      [target.id],
      {
        ticketId,
        title: "Tiket Diserahkan Kepada Anda",
        message: `${ticket.ticketNumber} · ${ticket.customerName} diserahkan oleh ${actor.name}.`,
      },
      pendingPushes
    );

    const helpdeskIds = await getActiveUserIdsByRole(tx, ROLES.HELPDESK);
    const otherHelpdeskIds = helpdeskIds.filter(
      (id) => id !== target.id && id !== actor.id
    );
    if (otherHelpdeskIds.length > 0) {
      await notifyUsers(
        tx,
        otherHelpdeskIds,
        {
          ticketId,
          title: "Serah Terima Tiket",
          message: `${ticket.ticketNumber} · ${ticket.customerName} diserahkan dari ${actor.name} kepada ${target.name}.`,
        },
        pendingPushes
      );
    }

    return {
      ticketId,
      assignmentId: targetAssignment.id,
      fromUserId: actor.id,
      toUserId: target.id,
      toUserName: target.name,
      toRoleName: target.role?.name || null,
    };
  });

  dispatchQueuedPushes(pendingPushes);
  await notifyTicketActionById({
    action: "Serah Terima Tiket",
    ticketId: result.ticketId,
    actor,
    details: [
      `Dari: ${actor.name}`,
      `Kepada: ${result.toUserName}${result.toRoleName ? ` (${result.toRoleName})` : ""}`,
      `Catatan: ${handoverNotes || "-"}`,
    ],
    occurredAt: new Date(),
  });

  return result;
}

export async function updateTicketNotes({
  actor,
  ticketId,
  generalNotes,
  correctionReason,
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
      generalNotes: true,
      assignments: {
        select: { technicianId: true, status: true },
      },
    },
  });

  if (!ticket) {
    throw new ServiceError(404, "Tiket tidak ditemukan.");
  }

  if (ticket.status === "DIBATALKAN") {
    throw new ServiceError(409, TICKET_CANCELLED_MESSAGE);
  }

  if (ticket.status === "PENDING") {
    throw new ServiceError(
      409,
      "Tiket sedang pending. Lanjutkan pekerjaan terlebih dahulu sebelum mengubah catatan."
    );
  }

  const closed = isTicketClosed(ticket);
  const reason = String(correctionReason || "").trim();

  if (ticket.status === "MENUNGGU_VERIFIKASI") {
    throw new ServiceError(
      409,
      "Tiket sedang menunggu verifikasi Helpdesk dan belum dapat diubah."
    );
  }

  if (closed) {
    if (!canCorrectClosedTicket(actor)) {
      throw new ServiceError(409, TICKET_CLOSED_MESSAGE);
    }
    if (!reason) {
      throw new ServiceError(
        400,
        "Alasan koreksi wajib diisi untuk tiket DONE."
      );
    }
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
        action: closed
          ? "TIKET_DIKOREKSI_SETELAH_DONE"
          : "CATATAN_DIPERBARUI",
        description: closed
          ? `Catatan pekerjaan dikoreksi setelah DONE. Alasan: ${reason}`
          : "Catatan pekerjaan diperbarui.",
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: closed
        ? "TICKET_NOTES_CORRECTED_AFTER_DONE"
        : "TICKET_NOTES_UPDATED",
      entity: "Ticket",
      entityId: ticketId,
      ...(closed
        ? { oldData: { generalNotes: ticket.generalNotes || null } }
        : {}),
      newData: closed
        ? { generalNotes, correctionReason: reason }
        : { generalNotes },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

const TICKET_COMPLETION_SELECT = {
  id: true,
  ticketNumber: true,
  type: true,
  customerId: true,
  customerName: true,
  customerPhone: true,
  customerAddress: true,
  packageId: true,
  packageName: true,
  salesFeeSnapshot: true,
  generalNotes: true,
  status: true,
  completionLatitude: true,
  completionLongitude: true,
  installation: {
    select: {
      layanan: true,
      nik: true,
      mapUrl: true,
      areaId: true,
      resellerId: true,
    },
  },
  specialReport: {
    select: {
      layanan: true,
      fromPackageId: true,
      fromPackageName: true,
      toPackageId: true,
      toPackageName: true,
      packageChangedAt: true,
    },
  },
  assignments: {
    select: {
      id: true,
      technicianId: true,
      status: true,
      technician: {
        select: {
          role: { select: { name: true } },
          additionalRoles: {
            select: { role: { select: { name: true } } },
          },
        },
      },
    },
  },
  evidences: {
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      category: true,
      storagePath: true,
      mimeType: true,
      latitude: true,
      longitude: true,
      mapUrl: true,
      createdAt: true,
    },
  },
  workActivities: {
    select: { id: true },
    take: 1,
  },
  materialUsages: {
    select: {
      id: true,
      source: true,
      itemId: true,
      locationId: true,
      resellerId: true,
      resellerName: true,
      materialName: true,
      unit: true,
      quantity: true,
      deductedAt: true,
      item: { select: { name: true, unit: true } },
      location: { select: { name: true } },
      reseller: { select: { id: true, name: true } },
    },
  },
};

function buildMaterialReview(materialUsages) {
  return materialUsages.map((usage) => ({
    id: usage.id,
    source: usage.source || "GUDANG_KANTOR",
    name: usage.item?.name || usage.materialName,
    resellerName:
      usage.source === "RESELLER"
        ? usage.reseller?.name || usage.resellerName
        : null,
    unit: usage.item?.unit || usage.unit || null,
    locationName: usage.location?.name || null,
    quantity: usage.quantity.toString(),
  }));
}

async function recordVerificationActivity(tx, {
  ticketId,
  actorId,
  fromStatus,
  toStatus,
  action,
  description,
}) {
  await tx.ticketActivity.create({
    data: {
      ticketId,
      actorId,
      fromStatus,
      toStatus,
      action,
      description,
    },
  });
}

export async function completeTicket({
  actor,
  ticketId,
  confirmNoMaterial = false,
  noMaterialNote,
  generalNotes,
  catatanHasilPekerjaan,
  latitude,
  longitude,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_COMPLETE)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin menyelesaikan tiket."
    );
  }

  if (
    actor.roleName === ROLES.TEKNISI &&
    (typeof latitude !== "number" || typeof longitude !== "number")
  ) {
    throw new ServiceError(
      400,
      "Ambil lokasi (GPS) terlebih dahulu sebelum mengajukan penyelesaian tiket."
    );
  }

  await carryOverUnfinishedTickets();

  const pendingPushes = [];
  await prisma.$transaction(async (tx) => {
    if (typeof latitude === "number" && typeof longitude === "number") {
      const locationAt = new Date();
      await tx.$executeRaw`
        UPDATE "Ticket"
        SET "completionLatitude" = ${latitude},
            "completionLongitude" = ${longitude},
            "completionLocationAt" = ${locationAt}
        WHERE "id" = ${ticketId}::uuid
      `;
      const mapUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
      await tx.$executeRaw`
        UPDATE "Customer"
        SET "mapUrl" = ${mapUrl}
        WHERE "id" = (SELECT "customerId" FROM "Ticket" WHERE "id" = ${ticketId}::uuid)
          AND ("mapUrl" IS NULL OR "mapUrl" = '')
      `;
    }

    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: TICKET_COMPLETION_SELECT,
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status !== "PROSES" && ticket.status !== "DITOLAK") {
      throw new ServiceError(
        409,
        "Hanya tiket berstatus PROSES atau DITOLAK yang dapat diajukan untuk verifikasi."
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
        "Hanya petugas pelaksana yang dapat mengajukan penyelesaian tiket ini."
      );
    }

    if (
      ticket.type === "TERMINASI" &&
      typeof latitude === "number" &&
      typeof longitude === "number"
    ) {
      // Simpan koordinat akhir ke detail Terminasi agar lokasi yang diambil
      // saat melengkapi/mengajukan tiket tersimpan pada data Terminasi.
      const terminationMapUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
      await tx.ticketTermination.updateMany({
        where: { ticketId },
        data: {
          latitude,
          longitude,
          mapUrl: terminationMapUrl,
        },
      });
    }

    if ((ticket.workActivities || []).length === 0) {
      throw new ServiceError(
        409,
        "Minimal 1 aktivitas pengerjaan wajib diisi sebelum mengajukan penyelesaian tiket."
      );
    }

    const requiredEvidenceCategories =
      getRequiredTicketEvidenceCategories(ticket);
    if (requiredEvidenceCategories.length > 0) {
      const existingCategories = new Set(
        (ticket.evidences || []).map((evidence) => evidence.category)
      );
      const missingCategories = requiredEvidenceCategories.filter(
        (category) => !existingCategories.has(category)
      );

      if (missingCategories.length > 0) {
        throw new ServiceError(
          409,
          `Lengkapi ${missingCategories
            .map(
              (category) =>
                TICKET_EVIDENCE_CATEGORY_LABELS[category] || category
            )
            .join(" dan ")} sebelum mengajukan penyelesaian tiket.`
        );
      }
    }

    const hasNoMaterial = ticket.materialUsages.length === 0;
    let effectiveNoMaterialNote = "";

    if (hasNoMaterial) {
      if (!confirmNoMaterial) {
        throw new ServiceError(
          409,
          "Isi pemakaian material atau konfirmasi bahwa pekerjaan tidak menggunakan material sebelum mengajukan penyelesaian tiket."
        );
      }

      // Keterangan pekerjaan tanpa material diambil dari Catatan Pekerjaan.
      effectiveNoMaterialNote = String(
        generalNotes ?? noMaterialNote ?? ticket.generalNotes ?? ""
      ).trim();

      if (!effectiveNoMaterialNote) {
        throw new ServiceError(
          400,
          "Catatan Pekerjaan wajib diisi sebagai keterangan pekerjaan tanpa material. Contoh: SPLIS ULANG."
        );
      }
    }

    const materialReview = buildMaterialReview(ticket.materialUsages);
    const now = new Date();
    const submittedNoMaterial = hasNoMaterial && confirmNoMaterial;

    const claimed = await tx.ticket.updateMany({
      where: { id: ticketId, status: { in: ["PROSES", "DITOLAK"] } },
      data: {
        status: "MENUNGGU_VERIFIKASI",
        ...(submittedNoMaterial
          ? {
              generalNotes: effectiveNoMaterialNote,
              noMaterialNote: effectiveNoMaterialNote,
              noMaterialNoteAt: now,
              noMaterialNoteById: actor.id,
            }
          : {
              noMaterialNote: null,
              noMaterialNoteAt: null,
              noMaterialNoteById: null,
            }),
      },
    });

    if (claimed.count === 0) {
      throw new ServiceError(
        409,
        "Tiket sudah diajukan atau diproses oleh permintaan lain."
      );
    }

    if (ticket.type === "PEMELIHARAAN") {
      const pemeliharaanUpdate = {};
      if (
        typeof catatanHasilPekerjaan === "string" &&
        catatanHasilPekerjaan.trim()
      ) {
        pemeliharaanUpdate.catatanHasil = catatanHasilPekerjaan.trim();
      }
      if (typeof latitude === "number" && typeof longitude === "number") {
        pemeliharaanUpdate.latitude = latitude;
        pemeliharaanUpdate.longitude = longitude;
      }
      if (Object.keys(pemeliharaanUpdate).length > 0) {
        await tx.ticketPemeliharaan.updateMany({
          where: { ticketId },
          data: pemeliharaanUpdate,
        });
      }
    }

    if (submittedNoMaterial) {
      await recordVerificationActivity(tx, {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: "MENUNGGU_VERIFIKASI",
        action: "KONFIRMASI_TANPA_MATERIAL",
        description: `Teknisi mengonfirmasi pekerjaan tidak menggunakan material. Tindakan: ${effectiveNoMaterialNote}`,
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "TICKET_NO_MATERIAL_CONFIRMED",
        entity: "Ticket",
        entityId: ticketId,
        newData: {
          confirmNoMaterial: true,
          noMaterialNote: effectiveNoMaterialNote,
          generalNotes: effectiveNoMaterialNote,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });
    }

    await recordVerificationActivity(tx, {
      ticketId,
      actorId: actor.id,
      fromStatus: ticket.status,
      toStatus: "MENUNGGU_VERIFIKASI",
      action: "PENGAJUAN_VERIFIKASI",
      description: submittedNoMaterial
        ? `Pekerjaan diajukan untuk verifikasi Helpdesk. Tindakan: ${effectiveNoMaterialNote}`
        : "Pekerjaan diajukan untuk verifikasi Helpdesk.",
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_COMPLETION_SUBMITTED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: { status: ticket.status },
      newData: {
        status: "MENUNGGU_VERIFIKASI",
        materialReview,
        ...(submittedNoMaterial
          ? { noMaterialNote: effectiveNoMaterialNote }
          : {}),
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    const verifierIds = (
      await getActiveUserIdsByPermissions(
        tx,
        [PERMISSIONS.TICKETS_VERIFY],
        { includeSuperAdmin: true }
      )
    ).filter((id) => id !== actor.id);
    if (verifierIds.length > 0) {
      await notifyUsers(
        tx,
        verifierIds,
        {
          ticketId,
          title: "Menunggu Verifikasi Tiket",
          message: `${ticket.ticketNumber} · ${ticket.customerName} diajukan untuk verifikasi Helpdesk.`,
        },
        pendingPushes
      );
    }
  });

  dispatchQueuedPushes(pendingPushes);
  const detail = await getTicketDetail({ user: actor, ticketId });
  await notifyTicketAction({
    action: "Pengajuan Verifikasi Tiket",
    ticket: detail,
    actor,
    details: [
      `Catatan: ${String(detail.generalNotes || generalNotes || "").trim() || "-"}`,
    ],
    occurredAt: new Date(),
  });
  return detail;
}

export async function verifyTicket({ actor, ticketId, note, meta }) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_VERIFY)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin memverifikasi tiket."
    );
  }

  await carryOverUnfinishedTickets();

  const pendingPushes = [];
  await prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: TICKET_COMPLETION_SELECT,
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status !== "MENUNGGU_VERIFIKASI") {
      throw new ServiceError(
        409,
        "Hanya tiket berstatus MENUNGGU_VERIFIKASI yang dapat diverifikasi."
      );
    }

    const latitude =
      typeof ticket.completionLatitude === "number"
        ? ticket.completionLatitude
        : null;
    const longitude =
      typeof ticket.completionLongitude === "number"
        ? ticket.completionLongitude
        : null;

    const materialReview = buildMaterialReview(ticket.materialUsages);

    let salesFeeSnapshot = null;
    if (ticket.type === "INSTALASI") {
      salesFeeSnapshot =
        ticket.salesFeeSnapshot !== null &&
        ticket.salesFeeSnapshot !== undefined
          ? serializeNullableFeeNumber(ticket.salesFeeSnapshot)
          : null;
      if (ticket.packageId) {
        const packageFee = await tx.servicePackage.findUnique({
          where: { id: ticket.packageId },
          select: { salesFee: true },
        });
        if (packageFee) {
          salesFeeSnapshot = serializeNullableFeeNumber(packageFee.salesFee);
        }
      }
    }

    const now = new Date();

    const claimed = await tx.ticket.updateMany({
      where: { id: ticketId, status: "MENUNGGU_VERIFIKASI" },
      data: {
        status: "DONE",
        completedAt: now,
        ...(ticket.type === "INSTALASI" ? { salesFeeSnapshot } : {}),
      },
    });

    if (claimed.count === 0) {
      throw new ServiceError(
        409,
        "Tiket sudah diverifikasi oleh permintaan lain."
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

      if (!linkedCustomer) {
        let areaId = ticket.installation?.areaId ?? null;
        let areaCode = "";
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
              "Reseller pada tiket tidak ditemukan. Perbaiki data tiket sebelum diverifikasi."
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
              "Area pelanggan wajib diisi pada tiket sebelum diverifikasi."
            );
          }
        }

        if (areaId) {
          const area = await tx.area.findUnique({
            where: { id: areaId },
            select: { id: true, code: true },
          });

          if (!area) {
            throw new ServiceError(
              409,
              "Area pada tiket tidak ditemukan. Perbaiki data tiket sebelum diverifikasi."
            );
          }

          areaCode = String(area.code || "").trim();
        }

        const housePhotoEvidence = (ticket.evidences || []).find(
          (evidence) =>
            evidence.category === TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER
        );
        const photoLatitude =
          housePhotoEvidence?.latitude != null
            ? Number(housePhotoEvidence.latitude)
            : null;
        const photoLongitude =
          housePhotoEvidence?.longitude != null
            ? Number(housePhotoEvidence.longitude)
            : null;
        const hasPhotoCoords =
          Number.isFinite(photoLatitude) && Number.isFinite(photoLongitude);
        const customerLatitude = hasPhotoCoords
          ? photoLatitude
          : typeof latitude === "number"
            ? latitude
            : null;
        const customerLongitude = hasPhotoCoords
          ? photoLongitude
          : typeof longitude === "number"
            ? longitude
            : null;
        const customerMapUrl =
          housePhotoEvidence?.mapUrl ||
          ticket.installation?.mapUrl ||
          (typeof latitude === "number" && typeof longitude === "number"
            ? `https://www.google.com/maps?q=${latitude},${longitude}`
            : null);

        const rawCustomerName = String(ticket.customerName || "").trim();
        const customerName = areaCode
          ? rawCustomerName.startsWith(`${areaCode} - `)
            ? rawCustomerName
            : rawCustomerName
              ? `${areaCode} - ${rawCustomerName}`
              : areaCode
          : rawCustomerName;

        linkedCustomer = await tx.customer.create({
          data: {
            name: customerName,
            phone: ticket.customerPhone
              ? normalizeWhatsappNumber(ticket.customerPhone)
              : null,
            nik: ticket.installation?.nik ?? null,
            address: ticket.customerAddress ?? null,
            mapUrl: customerMapUrl,
            longitude: customerLongitude,
            latitude: customerLatitude,
            housePhotoPath: housePhotoEvidence?.storagePath ?? null,
            housePhotoMimeType: housePhotoEvidence?.mimeType ?? null,
            housePhotoUpdatedAt: housePhotoEvidence?.createdAt ?? null,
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
            latitude: customerLatitude,
            longitude: customerLongitude,
            mapUrl: customerMapUrl,
            hasHousePhoto: Boolean(housePhotoEvidence),
            source: "INSTALASI_DONE",
            ticketId,
          },
          ipAddress: meta?.ipAddress || null,
          userAgent: meta?.userAgent || null,
        });

        await recordVerificationActivity(tx, {
          ticketId,
          actorId: actor.id,
          fromStatus: "MENUNGGU_VERIFIKASI",
          toStatus: "DONE",
          action: "PELANGGAN_DIBUAT",
          description: "Data pelanggan baru dibuat dari tiket Instalasi.",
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

    // Terapkan perubahan paket pelanggan untuk Upgrade/Downgrade tepat
    // sekali saat tiket diverifikasi selesai; paket pada data pelanggan
    // mengikuti paket tujuan yang dipilih pada tiket.
    if (
      ticket.type === "LAPORAN_KHUSUS" &&
      ticket.customerId &&
      ticket.specialReport?.toPackageId &&
      !ticket.specialReport.packageChangedAt
    ) {
      const fromPackageName =
        ticket.specialReport.fromPackageName || ticket.packageName || "-";
      const toPackageName =
        ticket.specialReport.toPackageName || ticket.packageName || "-";

      await tx.customer.update({
        where: { id: ticket.customerId },
        data: {
          packageId: ticket.specialReport.toPackageId,
          packageName: ticket.specialReport.toPackageName,
        },
      });

      await tx.ticketSpecialReport.updateMany({
        where: { ticketId },
        data: { packageChangedAt: now, packageChangedById: actor.id },
      });

      await recordVerificationActivity(tx, {
        ticketId,
        actorId: actor.id,
        fromStatus: "MENUNGGU_VERIFIKASI",
        toStatus: "DONE",
        action: "PAKET_PELANGGAN_DIUBAH",
        description: `Paket pelanggan berubah dari ${fromPackageName} ke ${toPackageName}.`,
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "CUSTOMER_PACKAGE_CHANGED",
        entity: "Customer",
        entityId: ticket.customerId,
        oldData: {
          packageId: ticket.packageId,
          packageName: ticket.packageName,
        },
        newData: {
          packageId: ticket.specialReport.toPackageId,
          packageName: ticket.specialReport.toPackageName,
          ticketId,
          ticketNumber: ticket.ticketNumber,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });
    }

    for (const usage of ticket.materialUsages) {
      if (normalizeMaterialSource(usage.source) !== "GUDANG_KANTOR") continue;
      if (usage.deductedAt) continue;

      const usageClaimed = await tx.ticketMaterialUsage.updateMany({
        where: { id: usage.id, deductedAt: null },
        data: { deductedAt: now },
      });

      if (usageClaimed.count === 0) {
        continue;
      }

      await deductOfficeMaterialStock(tx, {
        ticketId,
        ticketNumber: ticket.ticketNumber,
        usageId: usage.id,
        itemId: usage.itemId,
        locationId: usage.locationId,
        quantity: usage.quantity,
        itemName: usage.item?.name,
        actor,
        meta,
      });
    }

    await tx.ticketAssignment.updateMany({
      where: { ticketId, status: "DIAMBIL" },
      data: { status: "SELESAI", completedAt: now },
    });

    const verificationNote = String(note || "").trim();
    await recordVerificationActivity(tx, {
      ticketId,
      actorId: actor.id,
      fromStatus: "MENUNGGU_VERIFIKASI",
      toStatus: "DONE",
      action: "TIKET_DIVERIFIKASI",
      description: verificationNote
        ? `Verifikasi Helpdesk disetujui; tiket dinyatakan selesai. Catatan: ${verificationNote}`
        : "Verifikasi Helpdesk disetujui; tiket dinyatakan selesai.",
    });

    await recordVerificationActivity(tx, {
      ticketId,
      actorId: actor.id,
      fromStatus: "MENUNGGU_VERIFIKASI",
      toStatus: "DONE",
      action: "TIKET_SELESAI",
      description: "Pekerjaan tiket dinyatakan selesai.",
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_COMPLETED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: { status: "MENUNGGU_VERIFIKASI" },
      newData: {
        status: "DONE",
        verifiedById: actor.id,
        ...(verificationNote ? { verificationNote } : {}),
        materialReview,
        ...(ticket.type === "INSTALASI"
          ? { salesFeeSnapshot: salesFeeSnapshot ?? 0 }
          : {}),
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    const technicianIds = ticket.assignments
      .filter((assignment) => assignment.status !== "DIBATALKAN")
      .map((assignment) => assignment.technicianId);
    await notifyUsers(
      tx,
      technicianIds,
      {
        ticketId,
        title: "Tiket Diverifikasi",
        message: `${ticket.ticketNumber} · ${ticket.customerName} telah diverifikasi Helpdesk dan dinyatakan selesai.`,
      },
      pendingPushes
    );
  });

  dispatchQueuedPushes(pendingPushes);
  const detail = await getTicketDetail({ user: actor, ticketId });
  await notifyTicketAction({
    action: "Tiket Diverifikasi",
    ticket: detail,
    actor,
    details: [
      String(note || "").trim()
        ? `Catatan verifikasi: ${String(note).trim()}`
        : "Tiket telah diverifikasi dan dinyatakan selesai.",
    ],
    occurredAt: new Date(),
  });
  return detail;
}

export async function rejectTicketVerification({
  actor,
  ticketId,
  reason,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_VERIFY)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin menolak verifikasi tiket."
    );
  }

  const trimmedReason = String(reason || "").trim();
  if (!trimmedReason) {
    throw new ServiceError(
      400,
      "Catatan alasan penolakan verifikasi wajib diisi."
    );
  }

  await carryOverUnfinishedTickets();

  const pendingPushes = [];
  await prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ticketNumber: true,
        customerName: true,
        status: true,
        assignments: {
          where: { status: { not: "DIBATALKAN" } },
          select: { technicianId: true },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (ticket.status !== "MENUNGGU_VERIFIKASI") {
      throw new ServiceError(
        409,
        "Hanya tiket berstatus MENUNGGU_VERIFIKASI yang dapat ditolak verifikasinya."
      );
    }

    const claimed = await tx.ticket.updateMany({
      where: { id: ticketId, status: "MENUNGGU_VERIFIKASI" },
      data: { status: "DITOLAK" },
    });

    if (claimed.count === 0) {
      throw new ServiceError(
        409,
        "Tiket sudah diproses oleh permintaan lain."
      );
    }

    await recordVerificationActivity(tx, {
      ticketId,
      actorId: actor.id,
      fromStatus: "MENUNGGU_VERIFIKASI",
      toStatus: "DITOLAK",
      action: "VERIFIKASI_DITOLAK",
      description: `Verifikasi ditolak Helpdesk. Alasan: ${trimmedReason}`,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_VERIFICATION_REJECTED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: { status: "MENUNGGU_VERIFIKASI" },
      newData: { status: "DITOLAK", reason: trimmedReason },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    const technicianIds = ticket.assignments.map(
      (assignment) => assignment.technicianId
    );
    await notifyUsers(
      tx,
      technicianIds,
      {
        ticketId,
        title: "Verifikasi Tiket Ditolak",
        message: `${ticket.ticketNumber} · ${ticket.customerName} ditolak Helpdesk. Alasan: ${trimmedReason}`,
      },
      pendingPushes
    );
  });

  dispatchQueuedPushes(pendingPushes);
  const detail = await getTicketDetail({ user: actor, ticketId });
  await notifyTicketAction({
    action: "Verifikasi Tiket Ditolak",
    ticket: detail,
    actor,
    details: [`Alasan: ${trimmedReason}`],
    occurredAt: new Date(),
  });
  return detail;
}

export async function getTicketSalesNameOptions() {
  const rows = await prisma.ticket.findMany({
    where: {
      type: "INSTALASI",
      salesName: { not: null },
    },
    distinct: ["salesName"],
    orderBy: { salesName: "asc" },
    take: 500,
    select: { salesName: true },
  });

  const names = new Map();
  for (const row of rows) {
    const name = String(row.salesName || "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!names.has(key)) names.set(key, name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, "id"));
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
    assignees,
    salesNames,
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
      prisma.user.findMany({
        where: {
          isActive: true,
          role: {
            name: { in: [ROLES.TEKNISI, ROLES.NOC, ROLES.HELPDESK] },
          },
        },
        orderBy: [{ role: { name: "asc" } }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          email: true,
          role: { select: { name: true } },
        },
      }),
      getTicketSalesNameOptions(),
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
    assignees: assignees.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      roleName: user.role?.name || null,
    })),
    salesNames,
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
        fromPackageId: data.fromPackageId ?? null,
        fromPackageName: data.fromPackageName ?? null,
        toPackageId: data.toPackageId ?? null,
        toPackageName: data.toPackageName ?? null,
        serviceItemId: data.serviceItemId ?? null,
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
    case "PEMELIHARAAN": {
      const detail = {
        lokasi: data.lokasi,
        alamatLengkap: data.alamatLengkap,
        objek: data.objek,
        namaObjek: data.namaObjek,
        keteranganObjek: data.keteranganObjek,
        jenisPemeliharaan: data.jenisPemeliharaan,
        uraianPekerjaan: data.uraianPekerjaan,
        kondisiAwal: data.kondisiAwal,
        prioritas: data.prioritas || "NORMAL",
        keteranganTambahan: data.keteranganTambahan,
        mapUrl: data.mapUrl ?? null,
        longitude: data.longitude,
        latitude: data.latitude,
      };
      return { pemeliharaan: { upsert: { create: detail, update: detail } } };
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
    ticket.pemeliharaan ||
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
    toPackageId: detail.toPackageId,
    fromPackageName: detail.fromPackageName,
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
    lokasi: detail.lokasi,
    alamatLengkap: detail.alamatLengkap,
    objek: detail.objek,
    namaObjek: detail.namaObjek,
    keteranganObjek: detail.keteranganObjek,
    jenisPemeliharaan: detail.jenisPemeliharaan,
    uraianPekerjaan: detail.uraianPekerjaan,
    kondisiAwal: detail.kondisiAwal,
    prioritas: detail.prioritas,
    keteranganTambahan: detail.keteranganTambahan,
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

  if (ticket.status === "MENUNGGU_VERIFIKASI" || ticket.status === "PENDING") {
    return false;
  }

  if (ticket.status === "DIBATALKAN") {
    return false;
  }

  if (isTicketClosed(ticket)) {
    return canCorrectClosedTicket(user);
  }

  if (user.roleName !== ROLES.TEKNISI) {
    return true;
  }

  const isAssigned = ticket.assignments?.some(
    (assignment) =>
      assignment.technicianId === user.id &&
      assignment.status !== "DIBATALKAN"
  );

  return Boolean(isAssigned);
}

export async function updateTicket({ actor, ticketId, data, meta }) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_UPDATE)) {
    throw new ServiceError(403, "Anda tidak memiliki izin mengedit tiket.");
  }

  await carryOverUnfinishedTickets();

  const existing = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      specialReport: true,
      installation: true,
      maintenance: true,
      pemeliharaan: true,
      termination: true,
      assignments: {
        select: { id: true, technicianId: true, status: true },
      },
    },
  });

  if (!existing) {
    throw new ServiceError(404, "Tiket tidak ditemukan.");
  }

  if (existing.status === "DIBATALKAN") {
    throw new ServiceError(409, TICKET_CANCELLED_MESSAGE);
  }

  const closed = isTicketClosed(existing);
  const correctionReason = String(data.correctionReason || "").trim();

  let requestedTechnicianIds = null;
  if (closed) {
    if (Array.isArray(data.technicianIds)) {
      requestedTechnicianIds = [
        ...new Set(
          data.technicianIds
            .map((value) => String(value || "").trim())
            .filter(Boolean)
        ),
      ];
    } else if (
      typeof data.assigneeId === "string" &&
      data.assigneeId.trim()
    ) {
      requestedTechnicianIds = [data.assigneeId.trim()];
    }
  }

  if (existing.status === "MENUNGGU_VERIFIKASI") {
    throw new ServiceError(
      409,
      "Tiket sedang menunggu verifikasi Helpdesk dan belum dapat diubah."
    );
  }

  if (existing.status === "PENDING") {
    throw new ServiceError(
      409,
      "Tiket sedang pending. Lanjutkan pekerjaan terlebih dahulu sebelum mengedit tiket."
    );
  }

  if (closed) {
    if (!canCorrectClosedTicket(actor)) {
      throw new ServiceError(409, TICKET_CLOSED_MESSAGE);
    }
    if (!correctionReason) {
      throw new ServiceError(
        400,
        "Alasan koreksi wajib diisi untuk tiket DONE."
      );
    }
  }

  if (existing.type !== data.type) {
    throw new ServiceError(400, "Jenis tiket tidak dapat diubah.");
  }

  if (data.type === "PEMELIHARAAN") {
    await ensureDefaultMaintenanceObjects();
  }

  if (requestedTechnicianIds !== null && requestedTechnicianIds.length === 0) {
    throw new ServiceError(
      400,
      "Pilih minimal satu petugas pada field Ditugaskan ke."
    );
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
  }

  const oldSnapshot = buildEditableSnapshot(existing);
  let changedFieldLabels = [];

  await prisma.$transaction(async (tx) => {
    // Saat mengedit tiket INSTALASI yang belum memiliki pelanggan baru,
    // areaId/resellerId boleh tidak dikirim oleh klien. Pertahankan nilai
    // yang sudah tersimpan pada detail instalasi agar tidak terhilang.
    let updateData = data;
    if (existing.type === "INSTALASI") {
      if (
        (updateData.areaId === undefined || updateData.areaId === null) &&
        existing.installation?.areaId
      ) {
        updateData = { ...updateData, areaId: existing.installation.areaId };
      }
      if (
        (updateData.resellerId === undefined || updateData.resellerId === null) &&
        existing.installation?.resellerId
      ) {
        updateData = { ...updateData, resellerId: existing.installation.resellerId };
      }
    }

    const resolved = await resolveTicketRelations(tx, updateData);

    // Paket yang sudah diterapkan saat tiket DONE tidak boleh diubah lagi
    // melalui edit tiket; data pelanggan mengikuti nilai yang diterapkan.
    if (
      resolved.type === "LAPORAN_KHUSUS" &&
      existing.specialReport?.packageChangedAt
    ) {
      resolved.fromPackageId = existing.specialReport.fromPackageId;
      resolved.fromPackageName = existing.specialReport.fromPackageName;
      resolved.toPackageId = existing.specialReport.toPackageId;
      resolved.toPackageName = existing.specialReport.toPackageName;
      resolved.serviceItemId = existing.specialReport.serviceItemId;
    }

    // Tiket DONE yang dikoreksi mempertahankan snapshot fee historisnya,
    // kecuali paket tiket diubah maka snapshot mengikuti fee paket baru.
    const packageChanged =
      (existing.packageId ?? null) !== (resolved.packageId ?? null) ||
      (existing.packageName ?? null) !== (resolved.packageName ?? null);

    if (resolved.type === "INSTALASI" && closed && !packageChanged) {
      resolved.salesFeeSnapshot =
        existing.salesFeeSnapshot !== null &&
        existing.salesFeeSnapshot !== undefined
          ? serializeFeeNumber(existing.salesFeeSnapshot)
          : resolved.salesFeeSnapshot;
    }

    const newSnapshot = {
      ...resolved,
      ticketDate: resolved.ticketDate ? resolved.ticketDate.toISOString() : null,
    };
    changedFieldLabels = getChangedFieldLabels(oldSnapshot, newSnapshot);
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
        ...(resolved.type === "INSTALASI"
          ? { salesFeeSnapshot: resolved.salesFeeSnapshot ?? null }
          : {}),
        salesPartnerId: resolved.salesPartnerId,
        executorPartnerId: resolved.executorPartnerId,
        generalNotes: resolved.generalNotes,
        ticketDate: resolved.ticketDate,
        ...detailPayload,
      },
    });

    let technicianSync = null;

    if (requestedTechnicianIds !== null) {
      const existingActive = existing.assignments.filter(
        (assignment) => assignment.status !== "DIBATALKAN"
      );
      const existingActiveIds = existingActive.map(
        (assignment) => assignment.technicianId
      );
      const sameTechnicians =
        existingActiveIds.length === requestedTechnicianIds.length &&
        requestedTechnicianIds.every((id) => existingActiveIds.includes(id));

      if (!sameTechnicians) {
        const newTechnicianIds = requestedTechnicianIds.filter(
          (id) => !existingActiveIds.includes(id)
        );

        if (newTechnicianIds.length > 0) {
          const assignees = await tx.user.findMany({
            where: { id: { in: newTechnicianIds } },
            select: {
              id: true,
              name: true,
              isActive: true,
              role: { select: { name: true } },
            },
          });
          const validAssigneeIds = new Set(
            assignees
              .filter(
                (assignee) =>
                  assignee.isActive &&
                  [ROLES.TEKNISI, ROLES.NOC, ROLES.HELPDESK].includes(
                    assignee.role?.name
                  )
              )
              .map((assignee) => assignee.id)
          );

          if (
            newTechnicianIds.some((id) => !validAssigneeIds.has(id))
          ) {
            throw new ServiceError(
              400,
              "Petugas yang dipilih pada field Ditugaskan ke harus Teknisi, NOC, atau Helpdesk aktif."
            );
          }
        }

        const removedAssignments = existingActive.filter(
          (assignment) =>
            !requestedTechnicianIds.includes(assignment.technicianId)
        );
        if (removedAssignments.length > 0) {
          await tx.ticketAssignment.deleteMany({
            where: {
              ticketId,
              id: { in: removedAssignments.map((assignment) => assignment.id) },
            },
          });
        }

        const now = new Date();
        for (const technicianId of newTechnicianIds) {
          const existingAssignment = await tx.ticketAssignment.findUnique({
            where: { ticketId_technicianId: { ticketId, technicianId } },
            select: { id: true },
          });
          const assignmentData = {
            status: "SELESAI",
            assignedById: actor.id,
            acceptedAt: now,
            completedAt: now,
          };
          if (existingAssignment) {
            await tx.ticketAssignment.update({
              where: { id: existingAssignment.id },
              data: assignmentData,
            });
          } else {
            await tx.ticketAssignment.create({
              data: { ticketId, technicianId, ...assignmentData },
            });
          }
        }

        technicianSync = {
          previousTechnicianIds: existingActiveIds,
          technicianIds: requestedTechnicianIds,
          added: newTechnicianIds,
          removedCount: removedAssignments.length,
        };
        changedFieldLabels = [...changedFieldLabels, "TEKNISI"];
      }
    }

    let materialSync = null;

    if (
      !closed &&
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
        createdById: actor.id,
      });
    }

    const changedDescription =
      changedFieldLabels.length > 0
        ? `Perubahan: ${changedFieldLabels.join(", ")}.`
        : "Data tiket diperbarui.";

    if (technicianSync) {
      await tx.ticketActivity.create({
        data: {
          ticketId,
          actorId: actor.id,
          fromStatus: existing.status,
          toStatus: existing.status,
          action: "TEKNISI_DIPERBARUI",
          description: `Penugasan teknisi dikoreksi setelah DONE (${technicianSync.removedCount} dihapus, ${technicianSync.added.length} ditambahkan). Alasan: ${correctionReason}`,
        },
      });
    }

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: existing.status,
        toStatus: existing.status,
        action: closed ? "TIKET_DIKOREKSI_SETELAH_DONE" : "TIKET_DIPERBARUI",
        description: closed
          ? `Koreksi tiket setelah DONE. ${changedDescription} Alasan: ${correctionReason}`
          : changedDescription,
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
      action: closed ? "TICKET_CORRECTED_AFTER_DONE" : "TICKET_UPDATED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        ...oldSnapshot,
        ...(technicianSync
          ? { technicianIds: technicianSync.previousTechnicianIds }
          : {}),
      },
      newData: closed
        ? {
            ...newSnapshot,
            correctionReason,
            changedFields: changedFieldLabels,
            ...(technicianSync
              ? {
                  technicianIds: technicianSync.technicianIds,
                  technicianSync,
                }
              : {}),
          }
        : newSnapshot,
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function updateTicketLocation({
  actor,
  ticketId,
  latitude,
  longitude,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_UPDATE)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin memperbarui lokasi tiket."
    );
  }

  const existing = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      assignments: {
        select: { technicianId: true, status: true },
      },
    },
  });

  if (!existing) {
    throw new ServiceError(404, "Tiket tidak ditemukan.");
  }

  if (existing.status === "DIBATALKAN") {
    throw new ServiceError(409, TICKET_CANCELLED_MESSAGE);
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
        "Anda hanya dapat memperbarui lokasi tiket yang menjadi tanggung jawab Anda."
      );
    }
  }

  if (existing.status === "DONE") {
    throw new ServiceError(
      409,
      "Lokasi tiket tidak dapat diubah karena tiket sudah selesai (DONE)."
    );
  }

  if (existing.status === "MENUNGGU_VERIFIKASI") {
    throw new ServiceError(
      409,
      "Lokasi tiket tidak dapat diubah karena tiket sedang menunggu verifikasi Helpdesk."
    );
  }

  if (existing.status === "PENDING") {
    throw new ServiceError(
      409,
      "Lokasi tiket tidak dapat diubah karena tiket sedang pending."
    );
  }

  const now = new Date();
  const mapUrl = `https://maps.google.com/?q=${latitude},${longitude}`;

  await prisma.$transaction(async (tx) => {
    await tx.ticket.update({
      where: { id: ticketId },
      data: {
        completionLatitude: latitude,
        completionLongitude: longitude,
        completionLocationAt: now,
      },
    });

    if (existing.type === "TERMINASI") {
      await tx.ticketTermination.updateMany({
        where: { ticketId },
        data: {
          latitude,
          longitude,
          mapUrl,
        },
      });
    } else if (existing.type === "PEMELIHARAAN") {
      await tx.ticketPemeliharaan.updateMany({
        where: { ticketId },
        data: { latitude, longitude },
      });
    } else if (existing.customerId) {
      await tx.customer.updateMany({
        where: {
          id: existing.customerId,
          OR: [{ mapUrl: null }, { mapUrl: "" }],
        },
        data: { mapUrl },
      });
    }

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: existing.status,
        toStatus: existing.status,
        action: "TIKET_DIPERBARUI",
        description: "Lokasi (GPS) tiket diperbarui.",
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_LOCATION_UPDATED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        completionLatitude: existing.completionLatitude,
        completionLongitude: existing.completionLongitude,
      },
      newData: { latitude, longitude, mapUrl },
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
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        resellerId: true,
        reseller: { select: { id: true, name: true } },
      },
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
    locations: locations.map((location) => ({
      id: location.id,
      code: location.code,
      name: location.name,
      type: location.type,
      resellerId: location.resellerId,
      resellerName: location.reseller?.name || null,
    })),
    balances: balances.map((balance) => ({
      itemId: balance.itemId,
      locationId: balance.locationId,
      quantity: balance.quantity.toString(),
      safetyStock: balance.safetyStock.toString(),
    })),
  };
}

function isSuperAdmin(actor) {
  return actor?.roleName === ROLES.SUPER_ADMIN;
}

const MATERIAL_USAGE_SELECT = {
  id: true,
  ticketId: true,
  source: true,
  itemId: true,
  locationId: true,
  resellerId: true,
  resellerName: true,
  createdById: true,
  quantity: true,
  notes: true,
  deductedAt: true,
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
      resellerId: true,
      reseller: { select: { id: true, name: true } },
    },
  },
  reseller: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
};

const MATERIAL_RETURN_SELECT = {
  id: true,
  ticketId: true,
  itemId: true,
  toLocationId: true,
  sourceUsageId: true,
  quantity: true,
  serialNumbers: true,
  conditionNotes: true,
  returnReason: true,
  idempotencyKey: true,
  inventoryTransactionId: true,
  processedAt: true,
  processedById: true,
  createdAt: true,
  updatedAt: true,
  item: {
    select: {
      id: true,
      code: true,
      name: true,
      unit: true,
      category: { select: { name: true } },
    },
  },
  toLocation: {
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      resellerId: true,
    },
  },
  processedBy: { select: { id: true, name: true } },
};

function serializeMaterialReturnSnapshot(materialReturn) {
  return {
    id: materialReturn.id,
    ticketId: materialReturn.ticketId,
    itemId: materialReturn.itemId || null,
    itemName: materialReturn.item?.name || null,
    toLocationId: materialReturn.toLocationId || null,
    toLocationName: materialReturn.toLocation?.name || null,
    sourceUsageId: materialReturn.sourceUsageId || null,
    quantity:
      materialReturn.quantity?.toString?.() ?? String(materialReturn.quantity),
    serialNumbers: Array.isArray(materialReturn.serialNumbers)
      ? materialReturn.serialNumbers.map((serial) => String(serial))
      : [],
    conditionNotes: materialReturn.conditionNotes || null,
    returnReason: materialReturn.returnReason || null,
    inventoryTransactionId: materialReturn.inventoryTransactionId || null,
    processedAt: materialReturn.processedAt
      ? serializeDate(materialReturn.processedAt)
      : null,
    processedById: materialReturn.processedById || null,
  };
}

async function recordInventoryTransactionAudit(
  tx,
  { actor, meta, transaction }
) {
  if (!actor?.id) return;

  await recordAuditLog(tx, {
    userId: actor.id,
    action: "INVENTORY_STOCK_MUTATED",
    entity: "InventoryTransaction",
    entityId: transaction.id,
    newData: {
      itemId: transaction.itemId,
      itemName: transaction.itemName || null,
      type: transaction.type,
      quantity:
        transaction.quantity === null || transaction.quantity === undefined
          ? null
          : String(transaction.quantity),
      fromLocationId: transaction.fromLocationId ?? null,
      toLocationId: transaction.toLocationId ?? null,
      notes: transaction.notes ?? null,
    },
    ipAddress: meta?.ipAddress || null,
    userAgent: meta?.userAgent || null,
  });
}

async function lockTicketForMaterialChange(tx, ticketId) {
  const rows = await tx.$queryRaw`
    SELECT "id", "status", "ticketNumber"
    FROM "Ticket"
    WHERE "id" = ${ticketId}::uuid
    FOR UPDATE
  `;

  const ticket = rows[0];
  if (!ticket) {
    throw new ServiceError(404, "Tiket tidak ditemukan.");
  }
  return ticket;
}

async function assertTicketMaterialPermission(tx, { actor, ticket }) {
  if (ticket.status === "PROSES" || ticket.status === "DITOLAK") {
    const assignments = await tx.ticketAssignment.findMany({
      where: { ticketId: ticket.id, status: "DIAMBIL" },
      select: { technicianId: true },
    });

    const isAssigned = assignments.some(
      (assignment) => assignment.technicianId === actor.id
    );

    if (!isAssigned && !isSuperAdmin(actor)) {
      throw new ServiceError(
        403,
        "Hanya teknisi pelaksana yang dapat mencatat material tiket ini."
      );
    }
    return;
  }

  if (ticket.status === "DONE") {
    throw new ServiceError(
      409,
      "Tiket sudah DONE dan ditutup buku, material tidak dapat diubah lagi."
    );
  }

  if (ticket.status === "PENDING") {
    throw new ServiceError(
      409,
      "Tiket sedang pending. Material tidak dapat diubah sampai pekerjaan dilanjutkan."
    );
  }

  throw new ServiceError(
    409,
    "Material tiket hanya dapat dicatat pada tiket berstatus PROSES atau DITOLAK."
  );
}

async function assertWarehouseStockAvailable(tx, { itemId, locationId, quantity, itemName }) {
  const [item, location, balance] = await Promise.all([
    tx.inventoryItem.findUnique({
      where: { id: itemId },
      select: { id: true, name: true, unit: true, isActive: true },
    }),
    tx.stockLocation.findUnique({
      where: { id: locationId },
      select: { id: true, name: true, isActive: true, type: true },
    }),
    tx.inventoryBalance.findUnique({
      where: { itemId_locationId: { itemId, locationId } },
      select: { quantity: true },
    }),
  ]);

  if (!item || !item.isActive) {
    throw new ServiceError(404, "Material tidak ditemukan atau nonaktif.");
  }
  if (!location || !location.isActive) {
    throw new ServiceError(404, "Gudang stock tidak ditemukan atau nonaktif.");
  }
  if (location.type !== "KANTOR") {
    throw new ServiceError(
      400,
      "Gudang reseller tidak memiliki saldo stok kantor."
    );
  }

  const available = balance ? Number(balance.quantity) : 0;
  if (available < Number(quantity)) {
    throw new ServiceError(
      409,
      `Stok ${item.name || itemName || ""} di gudang ${location.name} tidak mencukupi (tersedia: ${available} ${item.unit}).`
    );
  }

  return { item, location };
}

async function deductOfficeMaterialStock(
  tx,
  {
    ticketId,
    ticketNumber,
    usageId,
    itemId,
    locationId,
    quantity,
    itemName,
    type = "PEMAKAIAN_TIKET",
    notes,
    actor,
    meta,
  }
) {
  const { item, location } = await assertWarehouseStockAvailable(tx, {
    itemId,
    locationId,
    quantity,
    itemName,
  });

  const decremented = await tx.inventoryBalance.updateMany({
    where: {
      itemId,
      locationId,
      quantity: { gte: quantity },
    },
    data: { quantity: { decrement: quantity } },
  });

  if (decremented.count === 0) {
    throw new ServiceError(
      409,
      `Stok ${item.name} di gudang ${location.name} tidak mencukupi untuk menyelesaikan tiket.`
    );
  }

  const transaction = await tx.inventoryTransaction.create({
    data: {
      itemId,
      type,
      quantity,
      fromLocationId: locationId,
      ticketId,
      ticketUsageId: usageId,
      createdById: actor?.id || null,
      notes:
        notes ||
        (type === "PEMAKAIAN_TIKET"
          ? `Pemakaian material untuk tiket ${ticketNumber}.`
          : `Penyesuaian material untuk tiket ${ticketNumber}.`),
    },
  });

  await recordInventoryTransactionAudit(tx, {
    actor,
    meta,
    transaction: {
      id: transaction.id,
      itemId,
      itemName: item.name,
      type,
      quantity,
      fromLocationId: locationId,
      toLocationId: null,
      notes: transaction.notes,
    },
  });

  return transaction;
}

async function restoreOfficeMaterialStock(
  tx,
  {
    ticketId,
    usageId,
    itemId,
    locationId,
    quantity,
    ticketNumber,
    notes,
    actor,
    meta,
  }
) {
  await tx.inventoryBalance.upsert({
    where: { itemId_locationId: { itemId, locationId } },
    update: { quantity: { increment: quantity } },
    create: { itemId, locationId, quantity },
  });

  const item = await tx.inventoryItem.findUnique({
    where: { id: itemId },
    select: { id: true, name: true },
  });

  const transaction = await tx.inventoryTransaction.create({
    data: {
      itemId,
      type: "PENYESUAIAN_MASUK",
      quantity,
      toLocationId: locationId,
      ...(ticketId ? { ticketId } : {}),
      ...(usageId ? { ticketUsageId: usageId } : {}),
      createdById: actor?.id || null,
      notes:
        notes ||
        `Pengembalian stok material tiket ${ticketNumber}.`,
    },
  });

  await recordInventoryTransactionAudit(tx, {
    actor,
    meta,
    transaction: {
      id: transaction.id,
      itemId,
      itemName: item?.name || null,
      type: "PENYESUAIAN_MASUK",
      quantity,
      fromLocationId: null,
      toLocationId: locationId,
      notes: transaction.notes,
    },
  });

  return transaction;
}

async function createMaterialUsageRecord(
  tx,
  { ticketId, row, reseller, resellerName, location, createdById }
) {
  const validated = { row, reseller, resellerName, location };
  return tx.ticketMaterialUsage.create({
    data: buildTicketMaterialCreateData(ticketId, validated, createdById),
    select: MATERIAL_USAGE_SELECT,
  });
}

export async function addTicketMaterial({
  actor,
  ticketId,
  itemId,
  locationId,
  quantity,
  notes,
  reason,
  items,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin mencatat pemakaian material."
    );
  }

  const requestedItems =
    Array.isArray(items) && items.length > 0
      ? items
      : [{ itemId, locationId, quantity, notes }];

  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicketForMaterialChange(tx, ticketId);
    await assertTicketMaterialPermission(tx, { actor, ticket });

    if (ticket.status === "DONE" && !String(reason || "").trim()) {
      throw new ServiceError(
        400,
        "Alasan koreksi material setelah DONE wajib diisi."
      );
    }

    const existing = await tx.ticketMaterialUsage.findMany({
      where: { ticketId },
      select: { source: true, itemId: true, locationId: true },
    });
    const existingKeys = new Set(
      existing.map((usage) => ticketMaterialKey(usage))
    );

    const createdUsages = [];
    const descriptions = [];
    const seenKeys = new Set();
    let touchesModem = false;
    const now = new Date();

    for (const rawRow of requestedItems) {
      const row = normalizeMaterialRow(rawRow);
      const key = ticketMaterialKey(row);

      if (seenKeys.has(key) || existingKeys.has(key)) {
        throw new ServiceError(
          409,
          "Material sumber tersebut sudah tercatat di tiket ini."
        );
      }
      seenKeys.add(key);

      const validated = await validateTicketMaterialRow(tx, row);

      if (isModemItem(validated.item)) {
        touchesModem = true;
      }

      if (validated.row.source === "GUDANG_KANTOR") {
        await assertWarehouseStockAvailable(tx, {
          itemId: validated.row.itemId,
          locationId: validated.row.locationId,
          quantity: validated.row.quantity,
        });
      }

      const usage = await createMaterialUsageRecord(tx, {
        ticketId,
        row: validated.row,
        reseller: validated.reseller,
        resellerName: validated.resellerName,
        location: validated.location,
        createdById: actor.id,
      });

      if (ticket.status === "DONE" && row.source === "GUDANG_KANTOR") {
        await deductOfficeMaterialStock(tx, {
          ticketId,
          ticketNumber: ticket.ticketNumber,
          usageId: usage.id,
          itemId: row.itemId,
          locationId: row.locationId,
          quantity: row.quantity,
          type: "PENYESUAIAN_KELUAR",
          notes: `Penambahan material setelah DONE untuk tiket ${ticket.ticketNumber}.`,
          actor,
          meta,
        });
        await tx.ticketMaterialUsage.update({
          where: { id: usage.id },
          data: { deductedAt: now },
        });
      }

      existingKeys.add(key);
      createdUsages.push(serializeMaterialSnapshot(usage));
      descriptions.push(
        describeMaterialRow({
          ...row,
          reseller: validated.reseller,
          resellerName: validated.resellerName,
          item: usage.item,
          location: usage.location,
        })
      );
    }

    const corrected = ticket.status === "DONE";

    if (touchesModem) {
      await syncInstallationSnModemFromMaterials(tx, ticketId);
    }

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: ticket.status,
        action: corrected ? "MATERIAL_DIKOREKSI" : "MATERIAL_DITAMBAHKAN",
        description: corrected
          ? `SUPER ADMIN menambahkan material setelah DONE: ${descriptions.join(", ")}. Alasan: ${reason || "-"}.`
          : `Material ditambahkan: ${descriptions.join(", ")}.`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: corrected ? "TICKET_MATERIAL_CORRECTED_ADD" : "TICKET_MATERIAL_ADDED",
      entity: "Ticket",
      entityId: ticketId,
      newData: {
        items: createdUsages,
        ...(corrected ? { reason: reason || null } : {}),
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function updateTicketMaterial({
  actor,
  ticketId,
  usageId,
  data,
  reason,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin mengubah pemakaian material."
    );
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicketForMaterialChange(tx, ticketId);
    await assertTicketMaterialPermission(tx, { actor, ticket });

    if (ticket.status === "DONE" && !String(reason || "").trim()) {
      throw new ServiceError(
        400,
        "Alasan koreksi material setelah DONE wajib diisi."
      );
    }

    const current = await tx.ticketMaterialUsage.findUnique({
      where: { id: usageId },
      select: MATERIAL_USAGE_SELECT,
    });

    if (!current || current.ticketId !== ticketId) {
      throw new ServiceError(404, "Pemakaian material tidak ditemukan.");
    }

    if (current.deductedAt && !isSuperAdmin(actor)) {
      throw new ServiceError(
        409,
        "Material yang sudah mengurangi stok tidak dapat diubah."
      );
    }
    if (ticket.status === "DONE" && !isSuperAdmin(actor)) {
      throw new ServiceError(
        403,
        "Hanya SUPER ADMIN yang dapat mengubah material tiket yang sudah DONE."
      );
    }

    const row = normalizeMaterialRow(data);
    const wasDeducted = Boolean(current.deductedAt);
    const isOffice = row.source === "GUDANG_KANTOR";
    const sameStock =
      current.itemId === row.itemId && current.locationId === row.locationId;
    const canRestoreCurrent = Boolean(current.itemId && current.locationId);

    const validated = await validateTicketMaterialRow(tx, row);
    const resellerId = isOffice ? null : validated.reseller?.id || null;
    const resellerName = isOffice ? null : validated.resellerName || null;

    if (isOffice) {
      const stockToCheck =
        ticket.status === "DONE" && wasDeducted && sameStock
          ? Math.max(Number(row.quantity) - Number(current.quantity), 0)
          : row.quantity;
      await assertWarehouseStockAvailable(tx, {
        itemId: row.itemId,
        locationId: row.locationId,
        quantity: stockToCheck,
      });
    }

    if (ticket.status === "DONE" && wasDeducted && isOffice) {
      if (sameStock) {
        const diff = Number(row.quantity) - Number(current.quantity);
        if (diff > 0) {
          await deductOfficeMaterialStock(tx, {
            ticketId,
            ticketNumber: ticket.ticketNumber,
            usageId: current.id,
            itemId: row.itemId,
            locationId: row.locationId,
            quantity: diff,
            type: "PENYESUAIAN_KELUAR",
            notes: `Koreksi penambahan jumlah material tiket ${ticket.ticketNumber}.`,
            actor,
            meta,
          });
        } else if (diff < 0) {
          await restoreOfficeMaterialStock(tx, {
            ticketId,
            usageId: current.id,
            itemId: row.itemId,
            locationId: row.locationId,
            quantity: -diff,
            ticketNumber: ticket.ticketNumber,
            notes: `Koreksi pengurangan material tiket ${ticket.ticketNumber}.`,
            actor,
            meta,
          });
        }
      } else {
        if (canRestoreCurrent) {
          await restoreOfficeMaterialStock(tx, {
            ticketId,
            usageId: current.id,
            itemId: current.itemId,
            locationId: current.locationId,
            quantity: current.quantity,
            ticketNumber: ticket.ticketNumber,
            notes: `Pembatalan pemakaian material tiket ${ticket.ticketNumber} karena koreksi.`,
            actor,
            meta,
          });
        }
        await deductOfficeMaterialStock(tx, {
          ticketId,
          ticketNumber: ticket.ticketNumber,
          usageId: current.id,
          itemId: row.itemId,
          locationId: row.locationId,
          quantity: row.quantity,
          type: "PENYESUAIAN_KELUAR",
          notes: `Koreksi pemakaian material tiket ${ticket.ticketNumber}.`,
          actor,
          meta,
        });
      }
    } else if (ticket.status === "DONE" && wasDeducted && !isOffice && canRestoreCurrent) {
      await restoreOfficeMaterialStock(tx, {
        ticketId,
        usageId: current.id,
        itemId: current.itemId,
        locationId: current.locationId,
        quantity: current.quantity,
        ticketNumber: ticket.ticketNumber,
        notes: `Pembatalan pemakaian material tiket ${ticket.ticketNumber} karena koreksi sumber material.`,
        actor,
        meta,
      });
    } else if (ticket.status === "DONE" && !wasDeducted && isOffice) {
      await deductOfficeMaterialStock(tx, {
        ticketId,
        ticketNumber: ticket.ticketNumber,
        usageId: current.id,
        itemId: row.itemId,
        locationId: row.locationId,
        quantity: row.quantity,
        type: "PENYESUAIAN_KELUAR",
        notes: `Koreksi material tiket ${ticket.ticketNumber}.`,
        actor,
        meta,
      });
    }

    const updated = await tx.ticketMaterialUsage.update({
      where: { id: current.id },
      data: {
        source: row.source,
        itemId: row.itemId,
        locationId: row.locationId,
        partnerId: null,
        partnerName: null,
        resellerId,
        resellerName,
        materialName: null,
        unit: null,
        quantity: row.quantity,
        notes: row.notes ?? null,
        deductedAt:
          ticket.status === "DONE"
            ? isOffice
              ? current.deductedAt || new Date()
              : null
            : current.deductedAt,
      },
      select: MATERIAL_USAGE_SELECT,
    });

    const corrected = ticket.status === "DONE";

    if (isModemMaterialUsage(current) || isModemItem(validated.item)) {
      await syncInstallationSnModemFromMaterials(tx, ticketId);
    }

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: ticket.status,
        action: corrected ? "MATERIAL_DIKOREKSI" : "MATERIAL_DIPERBARUI",
        description: corrected
          ? `SUPER ADMIN mengoreksi material setelah DONE: ${describeMaterialRow({
              ...row,
              reseller: validated.reseller,
              resellerName,
              item: updated.item,
              location: updated.location,
            })}. Alasan: ${reason || "-"}.`
          : `Material diperbarui menjadi ${describeMaterialRow({
              ...row,
              reseller: validated.reseller,
              resellerName,
              item: updated.item,
              location: updated.location,
            })}.`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: corrected
        ? "TICKET_MATERIAL_CORRECTED_UPDATE"
        : "TICKET_MATERIAL_UPDATED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: serializeMaterialSnapshot(current),
      newData: {
        ...serializeMaterialSnapshot(updated),
        ...(corrected ? { reason: reason || null } : {}),
      },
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
  reason,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin menghapus pemakaian material."
    );
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicketForMaterialChange(tx, ticketId);
    await assertTicketMaterialPermission(tx, { actor, ticket });

    if (ticket.status === "DONE" && !String(reason || "").trim()) {
      throw new ServiceError(
        400,
        "Alasan koreksi material setelah DONE wajib diisi."
      );
    }

    const usage = await tx.ticketMaterialUsage.findUnique({
      where: { id: usageId },
      select: MATERIAL_USAGE_SELECT,
    });

    if (!usage || usage.ticketId !== ticketId) {
      throw new ServiceError(404, "Pemakaian material tidak ditemukan.");
    }

    const corrected = ticket.status === "DONE";

    if (corrected && !isSuperAdmin(actor)) {
      throw new ServiceError(
        403,
        "Hanya SUPER ADMIN yang dapat menghapus material tiket yang sudah DONE."
      );
    }

    if (usage.deductedAt && !isSuperAdmin(actor)) {
      throw new ServiceError(
        409,
        "Material yang sudah mengurangi stok tidak dapat dihapus."
      );
    }

    if (corrected && usage.deductedAt && usage.source === "GUDANG_KANTOR") {
      await restoreOfficeMaterialStock(tx, {
        ticketId,
        usageId: usage.id,
        itemId: usage.itemId,
        locationId: usage.locationId,
        quantity: usage.quantity,
        ticketNumber: ticket.ticketNumber,
        notes: `Pembatalan pemakaian material tiket ${ticket.ticketNumber} karena koreksi.`,
        actor,
        meta,
      });
    }

    await tx.ticketMaterialUsage.delete({ where: { id: usageId } });

    if (isModemMaterialUsage(usage)) {
      await syncInstallationSnModemFromMaterials(tx, ticketId);
    }

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: ticket.status,
        action: corrected ? "MATERIAL_DIKOREKSI" : "MATERIAL_DIHAPUS",
        description: corrected
          ? `SUPER ADMIN menghapus material setelah DONE: ${describeMaterialRow(
              usage
            )}. Alasan: ${reason || "-"}.`
          : `Pemakaian material dihapus: ${describeMaterialRow(usage)}.`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: corrected
        ? "TICKET_MATERIAL_CORRECTED_REMOVE"
        : "TICKET_MATERIAL_REMOVED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        ...serializeMaterialSnapshot(usage),
        ...(corrected ? { reason: reason || null } : {}),
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function addTicketMaterialReturn({
  actor,
  ticketId,
  itemId,
  locationId,
  sourceUsageId,
  quantity,
  notes,
  returnReason,
  idempotencyKey,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin mencatat pengembalian material."
    );
  }

  const returnQuantity = Number(quantity);
  if (!Number.isFinite(returnQuantity) || returnQuantity <= 0) {
    throw new ServiceError(400, "Jumlah material harus lebih dari 0.");
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicketForMaterialChange(tx, ticketId);
    await assertTicketMaterialPermission(tx, { actor, ticket });

    if (sourceUsageId) {
      const sourceUsage = await tx.ticketMaterialUsage.findUnique({
        where: { id: sourceUsageId },
        select: { id: true, ticketId: true },
      });
      if (!sourceUsage || sourceUsage.ticketId !== ticketId) {
        throw new ServiceError(
          404,
          "Pemakaian material asal pengembalian tidak ditemukan pada tiket ini."
        );
      }
    }

    const [item, location] = await Promise.all([
      tx.inventoryItem.findUnique({
        where: { id: itemId },
        select: {
          id: true,
          name: true,
          unit: true,
          isActive: true,
          category: { select: { name: true } },
        },
      }),
      tx.stockLocation.findUnique({
        where: { id: locationId },
        select: {
          id: true,
          name: true,
          isActive: true,
          type: true,
        },
      }),
    ]);

    if (!item || !item.isActive) {
      throw new ServiceError(404, "Material tidak ditemukan atau nonaktif.");
    }
    if (!location || !location.isActive) {
      throw new ServiceError(404, "Gudang stock tidak ditemukan atau nonaktif.");
    }
    if (location.type !== "KANTOR") {
      throw new ServiceError(
        400,
        "Pengembalian material harus ke gudang kantor."
      );
    }

    let serialNumbers = null;
    if (isModemItem(item)) {
      if (!Number.isInteger(returnQuantity) || returnQuantity < 1) {
        throw new ServiceError(
          400,
          "Jumlah material modem harus bilangan bulat (unit)."
        );
      }
      const serials = parseModemSerials(notes);
      if (serials.length !== returnQuantity) {
        throw new ServiceError(
          400,
          `SN modem wajib diisi untuk setiap unit (${returnQuantity} unit, SN terisi ${serials.length}).`
        );
      }
      serialNumbers = serials;
    }

    const now = new Date();
    const created = await tx.ticketMaterialReturn.create({
      data: {
        ticketId,
        itemId: item.id,
        toLocationId: location.id,
        sourceUsageId: sourceUsageId || null,
        quantity: returnQuantity,
        serialNumbers: serialNumbers || undefined,
        conditionNotes: serialNumbers
          ? null
          : typeof notes === "string"
            ? notes.trim() || null
            : null,
        returnReason: returnReason || null,
        idempotencyKey: idempotencyKey || null,
        processedAt: now,
        processedById: actor.id,
      },
      select: MATERIAL_RETURN_SELECT,
    });

    await tx.inventoryBalance.upsert({
      where: { itemId_locationId: { itemId: item.id, locationId: location.id } },
      update: { quantity: { increment: returnQuantity } },
      create: { itemId: item.id, locationId: location.id, quantity: returnQuantity },
    });

    const transaction = await tx.inventoryTransaction.create({
      data: {
        itemId: item.id,
        type: "STOK_MASUK",
        quantity: returnQuantity,
        toLocationId: location.id,
        ticketId,
        notes: `Pengembalian material dari tiket ${ticket.ticketNumber} ke ${location.name}.`,
        createdById: actor.id,
      },
      select: { id: true },
    });

    await recordInventoryTransactionAudit(tx, {
      actor,
      meta,
      transaction: {
        id: transaction.id,
        itemId: item.id,
        itemName: item.name,
        type: "STOK_MASUK",
        quantity: returnQuantity,
        fromLocationId: null,
        toLocationId: location.id,
        notes: `Pengembalian material dari tiket ${ticket.ticketNumber} ke ${location.name}.`,
      },
    });

    const updated = await tx.ticketMaterialReturn.update({
      where: { id: created.id },
      data: { inventoryTransactionId: transaction.id },
      select: MATERIAL_RETURN_SELECT,
    });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: ticket.status,
        action: "MATERIAL_DIKEMBALIKAN",
        description: `Material dikembalikan ke gudang: ${item.name} (${returnQuantity} ${item.unit} ke ${location.name})${serialNumbers ? ` SN: ${serialNumbers.join(", ")}` : ""}.`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_MATERIAL_RETURNED",
      entity: "Ticket",
      entityId: ticketId,
      newData: serializeMaterialReturnSnapshot(updated),
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function removeTicketMaterialReturn({
  actor,
  ticketId,
  returnId,
  meta,
}) {
  if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin membatalkan pengembalian material."
    );
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicketForMaterialChange(tx, ticketId);
    await assertTicketMaterialPermission(tx, { actor, ticket });

    const materialReturn = await tx.ticketMaterialReturn.findUnique({
      where: { id: returnId },
      select: MATERIAL_RETURN_SELECT,
    });

    if (!materialReturn || materialReturn.ticketId !== ticketId) {
      throw new ServiceError(404, "Pengembalian material tidak ditemukan.");
    }
    if (!materialReturn.itemId || !materialReturn.toLocationId) {
      throw new ServiceError(
        400,
        "Data material pengembalian tidak lengkap untuk dibatalkan."
      );
    }

    const decremented = await tx.inventoryBalance.updateMany({
      where: {
        itemId: materialReturn.itemId,
        locationId: materialReturn.toLocationId,
        quantity: { gte: materialReturn.quantity },
      },
      data: { quantity: { decrement: materialReturn.quantity } },
    });
    if (decremented.count === 0) {
      throw new ServiceError(
        409,
        "Saldo gudang tidak mencukupi untuk membatalkan pengembalian material ini."
      );
    }

    const transaction = await tx.inventoryTransaction.create({
      data: {
        itemId: materialReturn.itemId,
        type: "PENYESUAIAN_KELUAR",
        quantity: materialReturn.quantity,
        fromLocationId: materialReturn.toLocationId,
        ticketId,
        notes: `Pembatalan pengembalian material tiket ${ticket.ticketNumber}.`,
        createdById: actor.id,
      },
    });

    await recordInventoryTransactionAudit(tx, {
      actor,
      meta,
      transaction: {
        id: transaction.id,
        itemId: materialReturn.itemId,
        itemName: materialReturn.item?.name || null,
        type: "PENYESUAIAN_KELUAR",
        quantity: materialReturn.quantity,
        fromLocationId: materialReturn.toLocationId,
        toLocationId: null,
        notes: `Pembatalan pengembalian material tiket ${ticket.ticketNumber}.`,
      },
    });

    await tx.ticketMaterialReturn.delete({ where: { id: returnId } });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: ticket.status,
        toStatus: ticket.status,
        action: "MATERIAL_PENGEMBALIAN_DIBATALKAN",
        description: `Pengembalian material dibatalkan: ${materialReturn.item?.name || "Material"} (${materialReturn.quantity?.toString?.() ?? materialReturn.quantity} ${materialReturn.item?.unit || ""} dari ${materialReturn.toLocation?.name || "gudang"}).`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_MATERIAL_RETURN_REMOVED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: serializeMaterialReturnSnapshot(materialReturn),
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

export async function updateTicketNoMaterialNote({
  actor,
  ticketId,
  note,
  reason,
  meta,
}) {
  if (!isSuperAdmin(actor)) {
    throw new ServiceError(
      403,
      "Hanya SUPER ADMIN yang dapat mengubah catatan tanpa material setelah DONE."
    );
  }
  if (!hasPermission(actor, PERMISSIONS.INVENTORY_USE_TICKET)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin mengoreksi material tiket."
    );
  }

  const trimmedNote = typeof note === "string" ? note.trim() : "";
  if (!trimmedNote) {
    throw new ServiceError(400, "Catatan tindakan tanpa material wajib diisi.");
  }
  const trimmedReason = String(reason || "").trim();
  if (!trimmedReason) {
    throw new ServiceError(
      400,
      "Alasan koreksi catatan tanpa material wajib diisi."
    );
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicketForMaterialChange(tx, ticketId);

    if (ticket.status !== "DONE") {
      throw new ServiceError(
        409,
        "Catatan tanpa material hanya dapat dikoreksi pada tiket DONE."
      );
    }

    const before = await tx.ticket.findUnique({
      where: { id: ticketId },
      select: { noMaterialNote: true, generalNotes: true },
    });
    if (!String(before?.noMaterialNote || "").trim()) {
      throw new ServiceError(
        409,
        "Tiket ini tidak memiliki catatan tanpa material untuk dikoreksi."
      );
    }
    const now = new Date();

    await tx.ticket.update({
      where: { id: ticketId },
      data: {
        noMaterialNote: trimmedNote,
        generalNotes: trimmedNote,
        noMaterialNoteAt: now,
        noMaterialNoteById: actor.id,
      },
    });

    await tx.ticketActivity.create({
      data: {
        ticketId,
        actorId: actor.id,
        fromStatus: "DONE",
        toStatus: "DONE",
        action: "CATATAN_TANPA_MATERIAL_DIKOREKSI",
        description: `Catatan tanpa material dikoreksi setelah DONE. Alasan: ${trimmedReason}`,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_NO_MATERIAL_NOTE_CORRECTED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        noMaterialNote: before?.noMaterialNote || null,
        generalNotes: before?.generalNotes || null,
      },
      newData: {
        noMaterialNote: trimmedNote,
        correctionReason: trimmedReason,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return getTicketDetail({ user: actor, ticketId });
}

function resolveEvidenceStorageAbsolutePath(storagePath) {
  const root = path.resolve(process.cwd(), "storage");
  const absolute = path.resolve(root, String(storagePath || ""));
  const relative = path.relative(root, absolute);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }
  return absolute;
}

export async function forceDeleteTicket({ actor, ticketId, meta }) {
  if (!hasPermission(actor, PERMISSIONS.TICKETS_UPDATE)) {
    throw new ServiceError(
      403,
      "Anda tidak memiliki izin menghapus tiket."
    );
  }

  let deletedTicketSnapshot = null;
  let evidencePathsToRemove = [];
  let workActivityPathsToRemove = [];
  const result = await prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId },
      include: {
        materialUsages: {
          include: {
            item: { select: { name: true, unit: true } },
          },
        },
        evidences: {
          select: { storagePath: true },
        },
        workActivities: {
          select: { photoPath: true, photos: true },
        },
      },
    });

    if (!ticket) {
      throw new ServiceError(404, "Tiket tidak ditemukan.");
    }

    if (isTicketClosed(ticket)) {
      throw new ServiceError(409, TICKET_CLOSED_MESSAGE);
    }

    if (ticket.status === "MENUNGGU_VERIFIKASI") {
      throw new ServiceError(
        409,
        "Tiket sedang menunggu verifikasi Helpdesk dan tidak dapat dihapus."
      );
    }

    if (ticket.status === "DIBATALKAN") {
      throw new ServiceError(
        409,
        "Tiket yang sudah DIBATALKAN tidak dapat dihapus."
      );
    }

    deletedTicketSnapshot =
      (await getTicketNotificationSnapshot(ticketId, tx)) || {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        type: ticket.type,
        customerName: ticket.customerName,
        status: ticket.status,
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt,
      };

    const restoredMaterials = [];

    for (const usage of ticket.materialUsages) {
      if (!usage.deductedAt) continue;
      if (
        normalizeMaterialSource(usage.source) !== "GUDANG_KANTOR" ||
        !usage.itemId ||
        !usage.locationId
      ) {
        continue;
      }

      await tx.inventoryBalance.upsert({
        where: {
          itemId_locationId: {
            itemId: usage.itemId,
            locationId: usage.locationId,
          },
        },
        update: {
          quantity: { increment: usage.quantity },
        },
        create: {
          itemId: usage.itemId,
          locationId: usage.locationId,
          quantity: usage.quantity,
        },
      });

      const transaction = await tx.inventoryTransaction.create({
        data: {
          itemId: usage.itemId,
          type: "PENYESUAIAN_MASUK",
          quantity: usage.quantity,
          toLocationId: usage.locationId,
          createdById: actor.id,
          notes: `Pengembalian stok dari hapus paksa tiket ${ticket.ticketNumber}.`,
        },
      });

      await recordInventoryTransactionAudit(tx, {
        actor,
        meta,
        transaction: {
          id: transaction.id,
          itemId: usage.itemId,
          itemName: usage.item?.name || null,
          type: "PENYESUAIAN_MASUK",
          quantity: usage.quantity,
          fromLocationId: null,
          toLocationId: usage.locationId,
          notes: `Pengembalian stok dari hapus paksa tiket ${ticket.ticketNumber}.`,
        },
      });

      restoredMaterials.push({
        itemId: usage.itemId,
        locationId: usage.locationId,
        quantity: usage.quantity.toString(),
        name: usage.item?.name || null,
      });
    }

    await tx.inventoryTransaction.updateMany({
      where: { ticketId },
      data: { ticketId: null, ticketUsageId: null },
    });

    await tx.notification.updateMany({
      where: { ticketId },
      data: { ticketId: null },
    });

    evidencePathsToRemove = (ticket.evidences || [])
      .map((evidence) => evidence.storagePath)
      .filter(Boolean);
    workActivityPathsToRemove = (ticket.workActivities || [])
      .flatMap((activity) => {
        const paths = [];
        if (activity.photoPath) paths.push(activity.photoPath);
        if (Array.isArray(activity.photos)) {
          for (const photo of activity.photos) {
            if (photo?.storagePath) paths.push(photo.storagePath);
          }
        }
        return paths;
      })
      .filter(Boolean);

    if (ticket.customerId && evidencePathsToRemove.length > 0) {
      const customer = await tx.customer.findUnique({
        where: { id: ticket.customerId },
        select: { id: true, housePhotoPath: true },
      });
      if (
        customer?.housePhotoPath &&
        evidencePathsToRemove.includes(customer.housePhotoPath)
      ) {
        const fallback = await tx.ticketEvidence.findFirst({
          where: {
            ticketId: { not: ticketId },
            category: TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
            ticket: { customerId: ticket.customerId },
          },
          orderBy: { createdAt: "desc" },
          select: {
            storagePath: true,
            mimeType: true,
            createdAt: true,
            latitude: true,
            longitude: true,
            mapUrl: true,
          },
        });

        await tx.customer.update({
          where: { id: ticket.customerId },
          data: fallback
            ? {
                housePhotoPath: fallback.storagePath,
                housePhotoMimeType: fallback.mimeType,
                housePhotoUpdatedAt: fallback.createdAt,
                latitude: fallback.latitude,
                longitude: fallback.longitude,
                mapUrl: fallback.mapUrl,
              }
            : {
                housePhotoPath: null,
                housePhotoMimeType: null,
                housePhotoUpdatedAt: null,
                latitude: null,
                longitude: null,
                mapUrl: null,
              },
        });
      }
    }

    await tx.ticketMaterialUsage.deleteMany({ where: { ticketId } });
    await tx.ticketActivity.deleteMany({ where: { ticketId } });
    await tx.ticketAssignment.deleteMany({ where: { ticketId } });
    await tx.ticketSpecialReport.deleteMany({ where: { ticketId } });
    await tx.ticketInstallation.deleteMany({ where: { ticketId } });
    await tx.ticketMaintenance.deleteMany({ where: { ticketId } });
    await tx.ticketPemeliharaan.deleteMany({ where: { ticketId } });
    await tx.ticketTermination.deleteMany({ where: { ticketId } });

    await tx.ticket.delete({ where: { id: ticketId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "TICKET_FORCE_DELETED",
      entity: "Ticket",
      entityId: ticketId,
      oldData: {
        ticketNumber: ticket.ticketNumber,
        type: ticket.type,
        status: ticket.status,
        customerName: ticket.customerName,
        restoredMaterials,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return {
      id: ticketId,
      ticketNumber: ticket.ticketNumber,
      restoredMaterialCount: restoredMaterials.length,
    };
  });

  const filesToRemove = [
    ...evidencePathsToRemove,
    ...workActivityPathsToRemove,
  ];
  if (filesToRemove.length > 0) {
    await Promise.all(
      filesToRemove.map(async (storagePath) => {
        const absolute = resolveEvidenceStorageAbsolutePath(storagePath);
        if (absolute) await unlink(absolute).catch(() => {});
      })
    );
  }

  await notifyTicketAction({
    action: "Tiket Dihapus",
    ticket: deletedTicketSnapshot,
    actor,
    details: [
      `Material dikembalikan ke stok: ${result.restoredMaterialCount}`,
    ],
    occurredAt: new Date(),
  });

  return result;
}
