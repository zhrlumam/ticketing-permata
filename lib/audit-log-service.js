import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

export const AUDIT_ACTION_LABELS = {
  LOGIN_SUCCEEDED: "Login berhasil",
  LOGIN_FAILED: "Login gagal",
  LOGIN_SUSPICIOUS_ATTEMPT: "Percobaan login mencurigakan",
  LOGOUT_SUCCEEDED: "Logout",
  ACCESS_DENIED: "Akses ditolak (permission)",
  AUDIT_LOGS_DELETED: "Audit log dihapus per tanggal",
  OPERATIONAL_REPORT_EXPORTED: "Laporan operasional diexport",
  MATERIAL_USAGE_EXPORTED: "Laporan material diexport",
  PERIOD_RECAP_EXPORTED: "Rekap periode diexport",
  PAGE_NOT_FOUND: "Halaman tidak ditemukan dibuka",
  CLIENT_ERROR: "Error dari browser pengguna (bug)",
  APP_ERROR: "Error aplikasi (bug)",
  API_ERROR: "Error API (bug)",
  AREA_CREATED: "Area dibuat",
  AREA_UPDATED: "Area diperbarui",
  AREA_DELETED: "Area dihapus",
  CUSTOMER_CREATED: "Pelanggan dibuat",
  CUSTOMER_UPDATED: "Pelanggan diperbarui",
  CUSTOMER_PACKAGE_CHANGED: "Paket pelanggan diubah",
  CUSTOMER_HOUSE_PHOTO_UPDATED: "Foto rumah pelanggan diperbarui",
  CUSTOMER_DELETED: "Pelanggan dihapus",
  CUSTOMERS_IMPORTED: "Pelanggan diimpor",
  INVENTORY_CATEGORY_CREATED: "Kategori material dibuat",
  INVENTORY_CATEGORY_UPDATED: "Kategori material diperbarui",
  INVENTORY_CATEGORY_DELETED: "Kategori material dihapus",
  INVENTORY_ITEM_CREATED: "Material dibuat",
  INVENTORY_ITEM_UPDATED: "Material diperbarui",
  INVENTORY_ITEM_DELETED: "Material dihapus",
  INVENTORY_STOCK_MUTATED: "Stok dimutasi",
  INVENTORY_MATERIAL_EXPORTED: "Data material didownload",
  MATERIAL_UNIT_CREATED: "Satuan material dibuat",
  MATERIAL_UNIT_UPDATED: "Satuan material diperbarui",
  MATERIAL_UNIT_DELETED: "Satuan material dihapus",
  ODP_TYPE_CREATED: "Tipe ODP dibuat",
  ODP_TYPE_UPDATED: "Tipe ODP diperbarui",
  ODP_TYPE_DELETED: "Tipe ODP dihapus",
  RESELLER_CREATED: "Reseller dibuat",
  RESELLER_UPDATED: "Reseller diperbarui",
  RESELLER_DELETED: "Reseller dihapus",
  ROLE_CREATED: "Role dibuat",
  ROLE_UPDATED: "Role diperbarui",
  ROLE_DELETED: "Role dihapus",
  ROLE_PERMISSIONS_UPDATED: "Permission role diperbarui",
  SERVICE_ITEM_CREATED: "Layanan dibuat",
  SERVICE_ITEM_UPDATED: "Layanan diperbarui",
  SERVICE_ITEM_DELETED: "Layanan dihapus",
  SERVICE_PACKAGE_CREATED: "Paket dibuat",
  SERVICE_PACKAGE_UPDATED: "Paket diperbarui",
  SERVICE_PACKAGE_DELETED: "Paket dihapus",
  STOCK_LOCATION_CREATED: "Gudang dibuat",
  STOCK_LOCATION_UPDATED: "Gudang diperbarui",
  STOCK_LOCATION_DELETED: "Gudang dihapus",
  TICKET_CREATED: "Tiket dibuat",
  TICKET_UPDATED: "Tiket diperbarui",
  TICKET_CORRECTED_AFTER_DONE: "Tiket dikoreksi setelah DONE",
  TICKET_LOCATION_UPDATED: "Lokasi tiket diperbarui",
  TICKET_DELETED: "Tiket dihapus",
  TICKET_FORCE_DELETED: "Tiket dihapus paksa",
  TICKET_TAKEN: "Tiket diambil",
  TICKET_COMPLETED: "Tiket diselesaikan",
  TICKET_COMPLETION_SUBMITTED: "Pengajuan verifikasi tiket",
  TICKET_VERIFICATION_REJECTED: "Menolak verifikasi tiket",
  TICKET_HANGING_PERIOD: "Tiket digantung ke periode baru",
  TICKET_MATERIAL_SYNCED: "Material sinkron",
  TICKET_HANDED_OVER: "Tiket diberikan terima",
  TICKET_TECHNICIAN_ADDED: "Teknisi ditambahkan",
  TICKET_NOTES_UPDATED: "Catatan pekerjaan diperbarui",
  TICKET_NOTES_CORRECTED_AFTER_DONE: "Catatan pekerjaan dikoreksi setelah DONE",
  TICKET_NO_MATERIAL_CONFIRMED: "Konfirmasi tanpa material",
  TICKET_NO_MATERIAL_NOTE_CORRECTED: "Catatan tanpa material dikoreksi",
  TICKET_MATERIAL_ADDED: "Material ditambahkan",
  TICKET_MATERIAL_UPDATED: "Material diperbarui",
  TICKET_MATERIAL_REMOVED: "Material dihapus",
  TICKET_MATERIAL_RETURNED: "Material dikembalikan",
  TICKET_MATERIAL_RETURN_REMOVED: "Pengembalian material dibatalkan",
  TICKET_MATERIAL_CORRECTED_ADD: "Material dikoreksi (tambah)",
  TICKET_MATERIAL_CORRECTED_UPDATE: "Material dikoreksi (ubah)",
  TICKET_MATERIAL_CORRECTED_REMOVE: "Material dikoreksi (hapus)",
  TICKET_EVIDENCE_ADDED: "Foto bukti ditambahkan",
  TICKET_EVIDENCE_DELETED: "Foto bukti dihapus",
  TICKET_TERMINATION_ACTIVITY_ADDED: "Aktivitas Terminasi ditambahkan",
  TICKET_TERMINATION_ACTIVITY_DELETED: "Aktivitas Terminasi dihapus",
  TICKET_INSTALLATION_ACTIVITY_ADDED: "Aktivitas Instalasi ditambahkan",
  TICKET_INSTALLATION_ACTIVITY_DELETED: "Aktivitas Instalasi dihapus",
  TICKET_WORK_ACTIVITY_ADDED: "Aktivitas pengerjaan ditambahkan",
  TICKET_WORK_ACTIVITY_DELETED: "Aktivitas pengerjaan dihapus",
  USER_CREATED: "Pengguna dibuat",
  USER_UPDATED: "Pengguna diperbarui",
  USER_DELETED: "Pengguna dihapus",
  USER_PASSWORD_CHANGED: "Password pengguna diubah",
  USER_PASSWORD_RESET: "Password pengguna direset",
  USER_PROFILE_UPDATED: "Profil sendiri diperbarui",
  USER_SELF_PASSWORD_CHANGED: "Password sendiri diubah",
  USER_AVATAR_UPDATED: "Foto profil diperbarui",
  USER_AVATAR_REMOVED: "Foto profil dihapus",
  USER_SEEDED: "Pengguna dibuat (seed)",
};

export function getAuditActionLabel(action) {
  if (!action) return "-";
  if (AUDIT_ACTION_LABELS[action]) return AUDIT_ACTION_LABELS[action];
  return String(action)
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const ENTITY_URL_BUILDERS = {
  Ticket: (entityId) => `/dashboard/tickets/${entityId}`,
  User: (entityId) => `/dashboard/users/${entityId}`,
  Customer: (entityId) => `/dashboard/customers/${entityId}`,
};

export function serializeAuditLog(log) {
  return {
    id: log.id,
    action: log.action,
    actionLabel: getAuditActionLabel(log.action),
    entity: log.entity,
    entityId: log.entityId || null,
    entityUrl:
      log.entityId && ENTITY_URL_BUILDERS[log.entity]
        ? ENTITY_URL_BUILDERS[log.entity](log.entityId)
        : null,
    actor: log.user
      ? {
          id: log.user.id,
          name: log.user.name,
          email: log.user.email,
          roleName: log.user.role?.name || null,
        }
      : null,
    ipAddress: log.ipAddress || null,
    userAgent: log.userAgent || null,
    oldData: log.oldData ?? null,
    newData: log.newData ?? null,
    createdAt: log.createdAt.toISOString(),
  };
}

function parseJakartaDayStart(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const date = new Date(`${value}T00:00:00+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseJakartaDayEnd(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const date = new Date(`${value}T23:59:59.999+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function buildAuditLogWhere({
  from = "",
  to = "",
  userId = "",
  entity = "",
  action = "",
  search = "",
}) {
  const where = {};

  const fromDate = parseJakartaDayStart(from);
  const toDate = parseJakartaDayEnd(to);
  if (fromDate || toDate) {
    where.createdAt = {};
    if (fromDate) where.createdAt.gte = fromDate;
    if (toDate) where.createdAt.lte = toDate;
  }

  if (userId && userId !== "all") {
    where.userId = userId;
  }

  if (entity && entity !== "all") {
    where.entity = entity;
  }

  if (action && action !== "all") {
    where.action = action;
  }

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    where.OR = [
      { action: { contains: normalizedSearch, mode: "insensitive" } },
      { entityId: { contains: normalizedSearch, mode: "insensitive" } },
      {
        user: {
          OR: [
            { name: { contains: normalizedSearch, mode: "insensitive" } },
            { email: { contains: normalizedSearch, mode: "insensitive" } },
          ],
        },
      },
    ];
  }

  return where;
}

export async function listAuditLogs({
  from = "",
  to = "",
  userId = "",
  entity = "",
  action = "",
  search = "",
  page = 1,
  limit = 15,
} = {}) {
  const where = buildAuditLogWhere({ from, to, userId, entity, action, search });
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const skip = (safePage - 1) * safeLimit;

  const todayStart = parseJakartaDayStart(
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })
  );

  const [logs, total, deletedCount, actors, todayCount] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: safeLimit,
      select: {
        id: true,
        action: true,
        entity: true,
        entityId: true,
        oldData: true,
        newData: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: { select: { name: true } },
          },
        },
      },
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.count({
      where: {
        ...where,
        action: { contains: "deleted", mode: "insensitive" },
      },
    }),
    prisma.auditLog.groupBy({
      by: ["userId"],
      where,
    }),
    prisma.auditLog.count({
      where: {
        ...where,
        ...(todayStart ? { createdAt: { gte: todayStart } } : {}),
      },
    }),
  ]);

  const totalPages = Math.max(Math.ceil(total / safeLimit), 1);

  return {
    filters: {
      from,
      to,
      userId,
      entity,
      action,
      search,
    },
    items: logs.map(serializeAuditLog),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
    },
    summary: {
      total,
      today: todayCount,
      deleted: deletedCount,
      actors: actors.filter((row) => row.userId).length,
    },
  };
}

export async function getAuditLogFilterOptions() {
  const [entities, actions, users] = await Promise.all([
    prisma.auditLog.groupBy({
      by: ["entity"],
      orderBy: { entity: "asc" },
      _count: { _all: true },
    }),
    prisma.auditLog.groupBy({
      by: ["action"],
      orderBy: { action: "asc" },
      _count: { _all: true },
    }),
    prisma.user.findMany({
      where: { auditLogs: { some: {} } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: { select: { name: true } },
      },
      take: 200,
    }),
  ]);

  return {
    entities: entities.map((row) => ({
      value: row.entity,
      label: row.entity,
      count: row._count._all,
    })),
    actions: actions.map((row) => ({
      value: row.action,
      label: getAuditActionLabel(row.action),
      count: row._count._all,
    })),
    users: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      roleName: user.role?.name || null,
    })),
  };
}

/**
 * Menghapus audit log dalam rentang tanggal (inklusif, WIB).
 * Penghapusan itu sendiri dicatat sebagai satu baris audit baru
 * setelah penghapusan selesai, agar tindakan pembersihan tetap
 * terlihat di log.
 */
export async function deleteAuditLogsByDateRange({ actor, from, to, meta = {} }) {
  const fromDate = parseJakartaDayStart(from);
  const toDate = parseJakartaDayEnd(to);
  if (!fromDate || !toDate) {
    throw new ServiceError(400, "Rentang tanggal hapus wajib diisi dengan format yang benar.");
  }
  if (fromDate > toDate) {
    throw new ServiceError(400, "Tanggal mulai hapus tidak boleh setelah tanggal akhir hapus.");
  }

  const where = { createdAt: { gte: fromDate, lte: toDate } };
  const count = await prisma.auditLog.count({ where });

  return prisma.$transaction(async (tx) => {
    if (count > 0) {
      await tx.auditLog.deleteMany({ where });
    }
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "AUDIT_LOGS_DELETED",
      entity: "AuditLog",
      entityId: null,
      newData: { from, to, deleted: count },
      ipAddress: meta.ipAddress || null,
      userAgent: meta.userAgent || null,
    });
    return { deleted: count, from, to };
  });
}
