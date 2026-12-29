import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import {
  INVENTORY_TRANSACTION_LABELS,
  INVENTORY_TRANSACTION_TYPES,
} from "@/lib/inventory-constants";
import { ServiceError } from "@/lib/service-error";

function serializeDecimal(value) {
  if (value === null || value === undefined) return "0";
  return value.toString();
}

function serializeItem(item) {
  const balances = (item.balances || []).map((b) => ({
    id: b.id,
    locationId: b.locationId,
    locationName: b.location?.name || "-",
    locationCode: b.location?.code || null,
    quantity: serializeDecimal(b.quantity),
    safetyStock: serializeDecimal(b.safetyStock),
  }));

  const totalStock = balances.reduce(
    (sum, b) => sum + Number(b.quantity || 0),
    0
  );

  return {
    id: item.id,
    code: item.code || null,
    name: item.name,
    brand: item.brand || null,
    serialNumber: item.serialNumber || null,
    unit: item.unit,
    minimumStock: serializeDecimal(item.minimumStock),
    description: item.description || null,
    categoryId: item.categoryId,
    categoryCode: item.category?.code || null,
    categoryName: item.category?.name || "-",
    isActive: item.isActive,
    balances,
    totalStock: Number(totalStock.toFixed(3)).toString(),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export async function getInventoryMasterOptions() {
  const [categories, locations] = await Promise.all([
    prisma.inventoryCategory.findMany({
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, description: true },
    }),
    prisma.stockLocation.findMany({
      where: { isActive: true, type: "KANTOR" },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, description: true, type: true },
    }),
  ]);

  return { categories, locations };
}

/**
 * Material dianggap stok menipis bila aktif dan memiliki batas minimum stok,
 * lalu belum punya saldo sama sekali atau ada saldo gudang yang menyentuh
 * batas safety stock / minimum stok.
 */
export function isLowStockInventoryItem(item) {
  if (!item?.isActive) return false;

  const minimumStock = Number(item.minimumStock || 0);
  if (minimumStock <= 0) return false;

  const balances = item.balances || [];
  if (balances.length === 0) return true;

  return balances.some((balance) => {
    const threshold = Math.max(Number(balance.safetyStock || 0), minimumStock);
    return threshold > 0 && Number(balance.quantity || 0) <= threshold;
  });
}

export async function listInventoryItems({
  search = "",
  categoryId = "all",
  locationId = "all",
  status = "all",
  lowStock = false,
  page = 1,
  limit = 15,
} = {}) {
  const where = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { code: { contains: search, mode: "insensitive" } },
      { brand: { contains: search, mode: "insensitive" } },
      { serialNumber: { contains: search, mode: "insensitive" } },
      {
        category: {
          is: {
            OR: [
              { code: { contains: search, mode: "insensitive" } },
              { name: { contains: search, mode: "insensitive" } },
            ],
          },
        },
      },
    ];
  }

  if (categoryId && categoryId !== "all") {
    where.categoryId = categoryId;
  }

  if (locationId && locationId !== "all") {
    where.balances = {
      some: {
        locationId,
        quantity: { gt: 0 },
      },
    };
  }

  if (status === "active") {
    where.isActive = true;
  } else if (status === "inactive") {
    where.isActive = false;
  }

  if (lowStock) {
    const candidates = await prisma.inventoryItem.findMany({
      where,
      select: {
        id: true,
        isActive: true,
        minimumStock: true,
        balances: { select: { quantity: true, safetyStock: true } },
      },
    });
    const lowStockIds = candidates
      .filter((item) => isLowStockInventoryItem(item))
      .map((item) => item.id);
    where.id = { in: lowStockIds };
  }

  const skip = (page - 1) * limit;

  const [items, totalCount, totalAll, activeCount, locationsCount, lowStockCandidates] =
    await prisma.$transaction([
      prisma.inventoryItem.findMany({
        where,
        orderBy: [{ name: "asc" }],
        skip,
        take: limit,
        include: {
          category: { select: { id: true, code: true, name: true } },
          balances: {
            orderBy: { location: { name: "asc" } },
            include: {
              location: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      prisma.inventoryItem.count({ where }),
      prisma.inventoryItem.count(),
      prisma.inventoryItem.count({ where: { isActive: true } }),
      prisma.stockLocation.count({ where: { isActive: true } }),
      prisma.inventoryItem.findMany({
        where: { isActive: true, minimumStock: { gt: 0 } },
        select: {
          minimumStock: true,
          balances: {
            select: { quantity: true, safetyStock: true },
          },
        },
      }),
    ]);

  // Stok menipis: material aktif berpola minimum stok yang saldonya di
  // gudang mana pun sudah menyentuh batas (quantity <= safety stock),
  // atau belum memiliki saldo sama sekali.
  const lowStockCount = lowStockCandidates.filter((item) =>
    isLowStockInventoryItem({ ...item, isActive: true })
  ).length;

  return {
    items: items.map(serializeItem),
    pagination: {
      page,
      limit,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
    summary: {
      total: totalAll,
      active: activeCount,
      totalItems: totalAll,
      activeItems: activeCount,
      locationsCount,
      lowStockCount,
    },
  };
}

async function ensureMaterialUnit(tx, unitName, currentUnit = null) {
  const unit = await tx.materialUnit.findFirst({
    where: {
      name: { equals: unitName, mode: "insensitive" },
    },
    select: { id: true, name: true, isActive: true },
  });

  if (!unit) {
    throw new ServiceError(
      400,
      "Satuan material tidak ditemukan di master Satuan Material."
    );
  }

  const isSameAsCurrent =
    currentUnit &&
    String(currentUnit).toUpperCase() === unit.name.toUpperCase();

  if (!unit.isActive && !isSameAsCurrent) {
    throw new ServiceError(400, "Satuan material tidak aktif.");
  }

  return unit;
}

async function lockMaterialCodePrefix(tx, prefix) {
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(hashtext(${`inventory-item-code-${prefix}`}))::text AS lock_result
  `;
}

async function getNextMaterialCodeSequence(tx, prefix, excludeItemId = null) {
  const existing = await tx.inventoryItem.findMany({
    where: {
      code: { startsWith: `${prefix}-`, mode: "insensitive" },
      ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
    },
    select: { code: true },
  });

  const pattern = new RegExp(`^${prefix}-(\\d+)$`, "i");
  let max = 0;
  for (const item of existing) {
    const match = pattern.exec(item.code || "");
    if (!match) continue;
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > max) {
      max = parsed;
    }
  }

  return max + 1;
}

async function generateMaterialCode(tx, categoryCode, excludeItemId = null) {
  const prefix = String(categoryCode || "").trim().toUpperCase();
  if (!prefix) {
    throw new ServiceError(
      400,
      "Kode kategori material belum diatur. Lengkapi kode kategori terlebih dahulu."
    );
  }

  await lockMaterialCodePrefix(tx, prefix);
  const sequence = await getNextMaterialCodeSequence(
    tx,
    prefix,
    excludeItemId
  );
  return `${prefix}-${String(sequence).padStart(4, "0")}`;
}

export async function createInventoryItemWithOpeningStock({
  actor,
  data,
  meta,
}) {
  const created = await prisma.$transaction(async (tx) => {
    const category = await tx.inventoryCategory.findUnique({
      where: { id: data.categoryId },
      select: { id: true, code: true, name: true },
    });
    if (!category) {
      throw new ServiceError(404, "Kategori material tidak ditemukan.");
    }

    const unit = await ensureMaterialUnit(tx, data.unit);
    const code = await generateMaterialCode(tx, category.code);
    const minimumStock = data.minimumStock ?? "0";

    const item = await tx.inventoryItem.create({
      data: {
        name: data.name,
        code,
        brand: data.brand ?? null,
        serialNumber: data.serialNumber ?? null,
        minimumStock,
        categoryId: data.categoryId,
        unit: unit.name,
        description: data.description ?? null,
        isActive: true,
      },
    });

    const initialQty =
      data.initialQuantity !== null && data.initialQuantity !== undefined
        ? Number(data.initialQuantity)
        : 0;

    if (data.initialLocationId && initialQty > 0) {
      const location = await tx.stockLocation.findUnique({
        where: { id: data.initialLocationId },
        select: { id: true, name: true, isActive: true, type: true },
      });
      if (!location || !location.isActive) {
        throw new ServiceError(404, "Gudang stock tidak ditemukan atau nonaktif.");
      }
      if (location.type !== "KANTOR") {
        throw new ServiceError(
          400,
          "Stok awal hanya dapat dicatat pada gudang kantor."
        );
      }

      await tx.inventoryBalance.create({
        data: {
          itemId: item.id,
          locationId: location.id,
          quantity: data.initialQuantity,
          safetyStock: minimumStock,
        },
      });

      const openingTransaction = await tx.inventoryTransaction.create({
        data: {
          itemId: item.id,
          type: "OPENING_STOCK",
          quantity: data.initialQuantity,
          toLocationId: location.id,
          createdById: actor.id,
          notes: data.description
            ? `Stok awal (${data.description})`
            : "Pencatatan stok awal material.",
        },
        select: { id: true },
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "INVENTORY_STOCK_MUTATED",
        entity: "InventoryTransaction",
        entityId: openingTransaction.id,
        newData: {
          itemId: item.id,
          itemName: item.name,
          type: "OPENING_STOCK",
          quantity: data.initialQuantity,
          fromLocationId: null,
          toLocationId: location.id,
          referenceNumber: null,
          notes: data.description
            ? `Stok awal (${data.description})`
            : "Pencatatan stok awal material.",
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });
    }

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "INVENTORY_ITEM_CREATED",
      entity: "InventoryItem",
      entityId: item.id,
      newData: {
        name: item.name,
        code: item.code,
        brand: item.brand,
        serialNumber: item.serialNumber,
        minimumStock: item.minimumStock.toString(),
        categoryId: item.categoryId,
        unit: item.unit,
        initialLocationId: data.initialLocationId || null,
        initialQuantity: initialQty > 0 ? data.initialQuantity : null,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return tx.inventoryItem.findUnique({
      where: { id: item.id },
      include: {
        category: { select: { id: true, code: true, name: true } },
        balances: {
          include: {
            location: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });
  });

  return serializeItem(created);
}

export async function updateInventoryItemWithAudit({
  actor,
  itemId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItem.findUnique({
      where: { id: itemId },
    });
    if (!existing) {
      throw new ServiceError(404, "Material tidak ditemukan.");
    }

    const category = await tx.inventoryCategory.findUnique({
      where: { id: data.categoryId },
      select: { id: true, code: true },
    });
    if (!category) {
      throw new ServiceError(404, "Kategori material tidak ditemukan.");
    }

    const unit = await ensureMaterialUnit(tx, data.unit, existing.unit);
    const categoryChanged = existing.categoryId !== data.categoryId;
    const code =
      !existing.code || categoryChanged
        ? await generateMaterialCode(tx, category.code, itemId)
        : existing.code;
    const minimumStock =
      data.minimumStock === null || data.minimumStock === undefined
        ? existing.minimumStock.toString()
        : data.minimumStock;

    const item = await tx.inventoryItem.update({
      where: { id: itemId },
      data: {
        name: data.name,
        code,
        brand: data.brand ?? null,
        serialNumber: data.serialNumber ?? null,
        minimumStock,
        categoryId: data.categoryId,
        unit: unit.name,
        description: data.description ?? null,
        isActive: data.isActive ?? existing.isActive,
      },
      include: {
        category: { select: { id: true, code: true, name: true } },
        balances: {
          orderBy: { location: { name: "asc" } },
          include: {
            location: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });

    if (minimumStock !== existing.minimumStock.toString()) {
      await tx.inventoryBalance.updateMany({
        where: { itemId },
        data: { safetyStock: minimumStock },
      });
    }

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "INVENTORY_ITEM_UPDATED",
      entity: "InventoryItem",
      entityId: item.id,
      oldData: {
        name: existing.name,
        code: existing.code,
        brand: existing.brand,
        serialNumber: existing.serialNumber,
        minimumStock: existing.minimumStock.toString(),
        categoryId: existing.categoryId,
        unit: existing.unit,
        description: existing.description,
        isActive: existing.isActive,
      },
      newData: {
        name: item.name,
        code: item.code,
        brand: item.brand,
        serialNumber: item.serialNumber,
        minimumStock: item.minimumStock.toString(),
        categoryId: item.categoryId,
        unit: item.unit,
        description: item.description,
        isActive: item.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return item;
  });

  return serializeItem(updated);
}

export async function deleteInventoryItemWithAudit({ actor, itemId, meta }) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItem.findUnique({
      where: { id: itemId },
      include: {
        balances: { select: { id: true, quantity: true, locationId: true } },
        _count: {
          select: {
            transactions: true,
            ticketUsages: true,
            ticketReturns: true,
          },
        },
      },
    });

    if (!existing) {
      throw new ServiceError(404, "Material tidak ditemukan.");
    }

    const usedCount =
      existing._count.transactions +
      existing._count.ticketUsages +
      existing._count.ticketReturns;
    if (usedCount > 0) {
      throw new ServiceError(
        409,
        "Material tidak dapat dihapus karena sudah memiliki riwayat transaksi atau pemakaian pada tiket. Nonaktifkan material ini melalui tombol Edit bila sudah tidak dipakai."
      );
    }

    const totalStock = existing.balances.reduce(
      (sum, b) => sum + Number(b.quantity || 0),
      0
    );
    if (totalStock > 0) {
      throw new ServiceError(
        409,
        "Material tidak dapat dihapus karena stoknya masih ada. Kurangi stok/mutasikan terlebih dahulu atau nonaktifkan material."
      );
    }

    await tx.inventoryBalance.deleteMany({ where: { itemId } });
    await tx.inventoryItem.delete({ where: { id: itemId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "INVENTORY_ITEM_DELETED",
      entity: "InventoryItem",
      entityId: itemId,
      oldData: {
        name: existing.name,
        code: existing.code,
        brand: existing.brand,
        serialNumber: existing.serialNumber,
        minimumStock: existing.minimumStock.toString(),
        categoryId: existing.categoryId,
        unit: existing.unit,
        description: existing.description,
        isActive: existing.isActive,
        balanceCount: existing.balances.length,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: itemId };
}

export async function mutateStockWithAudit({ actor, data, meta }) {
  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findUnique({
      where: { id: data.itemId },
      select: { id: true, name: true, unit: true, isActive: true },
    });
    if (!item || !item.isActive) {
      throw new ServiceError(404, "Material tidak ditemukan atau nonaktif.");
    }

    const qtyNum = Number(data.quantity);

    if (data.type === "OPENING_STOCK") {
      const existingOpening = await tx.inventoryTransaction.findFirst({
        where: {
          itemId: data.itemId,
          toLocationId: data.toLocationId,
          type: "OPENING_STOCK",
        },
        select: { id: true },
      });
      if (existingOpening) {
        throw new ServiceError(
          409,
          "Stok awal untuk kombinasi material dan gudang ini sudah pernah dicatat."
        );
      }
    }

    if (data.toLocationId) {
      const toLoc = await tx.stockLocation.findUnique({
        where: { id: data.toLocationId },
        select: { id: true, isActive: true, type: true },
      });
      if (!toLoc || !toLoc.isActive) {
        throw new ServiceError(404, "Gudang tujuan tidak ditemukan.");
      }
      if (toLoc.type !== "KANTOR") {
        throw new ServiceError(
          400,
          "Gudang reseller tidak memiliki saldo stok. Pilih gudang kantor."
        );
      }
    }
    if (data.fromLocationId) {
      const fromLoc = await tx.stockLocation.findUnique({
        where: { id: data.fromLocationId },
        select: { id: true, isActive: true, type: true },
      });
      if (!fromLoc || !fromLoc.isActive) {
        throw new ServiceError(404, "Gudang asal tidak ditemukan.");
      }
      if (fromLoc.type !== "KANTOR") {
        throw new ServiceError(
          400,
          "Gudang reseller tidak memiliki saldo stok. Pilih gudang kantor."
        );
      }
    }

    if (
      data.type === "STOK_KELUAR" ||
      data.type === "PENYESUAIAN_KELUAR" ||
      data.type === "TRANSFER"
    ) {
      const fromBalance = await tx.inventoryBalance.findUnique({
        where: {
          itemId_locationId: {
            itemId: data.itemId,
            locationId: data.fromLocationId,
          },
        },
      });

      if (!fromBalance || Number(fromBalance.quantity) < qtyNum) {
        throw new ServiceError(
          409,
          "Stok pada gudang asal tidak mencukupi untuk transaksi ini."
        );
      }

      await tx.inventoryBalance.update({
        where: { id: fromBalance.id },
        data: { quantity: { decrement: data.quantity } },
      });
    }

    if (
      data.type === "OPENING_STOCK" ||
      data.type === "STOK_MASUK" ||
      data.type === "PENYESUAIAN_MASUK" ||
      data.type === "TRANSFER"
    ) {
      await tx.inventoryBalance.upsert({
        where: {
          itemId_locationId: {
            itemId: data.itemId,
            locationId: data.toLocationId,
          },
        },
        update: {
          quantity: { increment: data.quantity },
        },
        create: {
          itemId: data.itemId,
          locationId: data.toLocationId,
          quantity: data.quantity,
        },
      });
    }

    const transaction = await tx.inventoryTransaction.create({
      data: {
        itemId: data.itemId,
        type: data.type,
        quantity: data.quantity,
        fromLocationId: data.fromLocationId ?? null,
        toLocationId: data.toLocationId ?? null,
        referenceNumber: data.referenceNumber ?? null,
        notes: data.notes ?? null,
        createdById: actor.id,
      },
      include: {
        item: { select: { id: true, code: true, name: true, unit: true } },
        fromLocation: { select: { id: true, name: true } },
        toLocation: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "INVENTORY_STOCK_MUTATED",
      entity: "InventoryTransaction",
      entityId: transaction.id,
      newData: {
        itemId: data.itemId,
        itemName: item.name,
        type: data.type,
        quantity: data.quantity,
        fromLocationId: data.fromLocationId ?? null,
        toLocationId: data.toLocationId ?? null,
        referenceNumber: data.referenceNumber ?? null,
        notes: data.notes ?? null,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return transaction;
  });

  return {
    id: result.id,
    type: result.type,
    typeLabel: INVENTORY_TRANSACTION_LABELS[result.type] || result.type,
    quantity: serializeDecimal(result.quantity),
    referenceNumber: result.referenceNumber,
    notes: result.notes,
    createdAt: result.createdAt.toISOString(),
    item: result.item,
    fromLocation: result.fromLocation,
    toLocation: result.toLocation,
    createdBy: result.createdBy,
  };
}

export async function listInventoryTransactions({
  search = "",
  type = "all",
  itemId = "all",
  locationId = "all",
  page = 1,
  limit = 15,
} = {}) {
  const conditions = [];

  if (type && type !== "all") {
    if (!INVENTORY_TRANSACTION_TYPES.includes(type)) {
      throw new ServiceError(400, "Jenis transaksi stok tidak valid.");
    }
    conditions.push({ type });
  }

  if (itemId && itemId !== "all") {
    conditions.push({ itemId });
  }

  if (locationId && locationId !== "all") {
    conditions.push({
      OR: [{ fromLocationId: locationId }, { toLocationId: locationId }],
    });
  }

  if (search) {
    conditions.push({
      OR: [
        { item: { name: { contains: search, mode: "insensitive" } } },
        { item: { code: { contains: search, mode: "insensitive" } } },
        { referenceNumber: { contains: search, mode: "insensitive" } },
        { notes: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  const where = conditions.length > 0 ? { AND: conditions } : {};

  const skip = (page - 1) * limit;

  const [items, totalCount] = await prisma.$transaction([
    prisma.inventoryTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        item: { select: { id: true, code: true, name: true, unit: true } },
        fromLocation: { select: { id: true, name: true } },
        toLocation: { select: { id: true, name: true } },
        ticket: { select: { id: true, ticketNumber: true } },
        createdBy: { select: { id: true, name: true } },
      },
    }),
    prisma.inventoryTransaction.count({ where }),
  ]);

  return {
    items: items.map((tx) => ({
      id: tx.id,
      type: tx.type,
      typeLabel: INVENTORY_TRANSACTION_LABELS[tx.type] || tx.type,
      quantity: serializeDecimal(tx.quantity),
      referenceNumber: tx.referenceNumber,
      notes: tx.notes,
      createdAt: tx.createdAt.toISOString(),
      item: tx.item,
      fromLocation: tx.fromLocation,
      toLocation: tx.toLocation,
      ticket: tx.ticket,
      createdBy: tx.createdBy,
    })),
    pagination: {
      page,
      limit,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
  };
}

export async function updateInventoryCategoryWithAudit({ actor, categoryId, data, meta }) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryCategory.findUnique({ where: { id: categoryId } });
    if (!existing) throw new ServiceError(404, "Kategori tidak ditemukan.");

    const dupName = await tx.inventoryCategory.findFirst({
      where: {
        id: { not: categoryId },
        name: { equals: data.name, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (dupName) throw new ServiceError(409, "Nama kategori sudah terdaftar.");

    const dupCode = await tx.inventoryCategory.findFirst({
      where: {
        id: { not: categoryId },
        code: { equals: data.code, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (dupCode) throw new ServiceError(409, "Kode kategori sudah digunakan.");

    const updated = await tx.inventoryCategory.update({
      where: { id: categoryId },
      data: {
        code: data.code,
        name: data.name,
        description: data.description ?? null,
      },
    });

    if (existing.code !== updated.code) {
      const items = await tx.inventoryItem.findMany({
        where: { categoryId },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });

      if (items.length > 0) {
        await lockMaterialCodePrefix(tx, updated.code);
        const existingWithNewPrefix = await tx.inventoryItem.findMany({
          where: {
            code: { startsWith: `${updated.code}-`, mode: "insensitive" },
          },
          select: { code: true },
        });
        const pattern = new RegExp(`^${updated.code}-(\\d+)$`, "i");
        let sequence = existingWithNewPrefix.reduce((max, item) => {
          const match = pattern.exec(item.code || "");
          const parsed = match ? Number.parseInt(match[1], 10) : 0;
          return Number.isFinite(parsed) && parsed > max ? parsed : max;
        }, 0);

        for (const item of items) {
          sequence += 1;
          await tx.inventoryItem.update({
            where: { id: item.id },
            data: {
              code: `${updated.code}-${String(sequence).padStart(4, "0")}`,
            },
          });
        }
      }
    }

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "INVENTORY_CATEGORY_UPDATED",
      entity: "InventoryCategory",
      entityId: updated.id,
      oldData: {
        code: existing.code,
        name: existing.name,
        description: existing.description,
      },
      newData: {
        code: updated.code,
        name: updated.name,
        description: updated.description,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
    return updated;
  });
}

export async function deleteInventoryCategoryWithAudit({ actor, categoryId, meta }) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryCategory.findUnique({
      where: { id: categoryId },
      include: { _count: { select: { items: true } } },
    });
    if (!existing) throw new ServiceError(404, "Kategori material tidak ditemukan.");
    if (existing._count.items > 0) {
      throw new ServiceError(
        409,
        `Kategori material tidak dapat dihapus karena masih digunakan oleh ${existing._count.items} material. Pindahkan material tersebut ke kategori lain terlebih dahulu.`
      );
    }
    await tx.inventoryCategory.delete({ where: { id: categoryId } });
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "INVENTORY_CATEGORY_DELETED",
      entity: "InventoryCategory",
      entityId: existing.id,
      oldData: {
        code: existing.code,
        name: existing.name,
        description: existing.description,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });
  return { id: categoryId };
}

export async function deleteStockLocationWithAudit({ actor, locationId, meta }) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.stockLocation.findUnique({
      where: { id: locationId },
      include: {
        _count: {
          select: {
            balances: true,
            transactionsFrom: true,
            transactionsTo: true,
            ticketMaterialUsages: true,
            ticketMaterialReturns: true,
          },
        },
      },
    });
    if (!existing) throw new ServiceError(404, "Gudang stock tidak ditemukan.");

    const usedCount =
      existing._count.balances +
      existing._count.transactionsFrom +
      existing._count.transactionsTo +
      existing._count.ticketMaterialUsages +
      existing._count.ticketMaterialReturns;
    if (usedCount > 0) {
      throw new ServiceError(
        409,
        "Gudang stock tidak dapat dihapus karena masih memiliki saldo, riwayat transaksi, atau pemakaian pada tiket. Nonaktifkan gudang ini melalui tombol Edit bila sudah tidak dipakai."
      );
    }

    await tx.stockLocation.delete({ where: { id: locationId } });
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "STOCK_LOCATION_DELETED",
      entity: "StockLocation",
      entityId: existing.id,
      oldData: {
        code: existing.code,
        name: existing.name,
        type: existing.type,
        resellerId: existing.resellerId,
        isActive: existing.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });
  return { id: locationId };
}

export async function updateStockLocationWithAudit({ actor, locationId, data, meta }) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.stockLocation.findUnique({
      where: { id: locationId },
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        resellerId: true,
        isActive: true,
        _count: { select: { balances: true, transactionsFrom: true, transactionsTo: true } },
      },
    });
    if (!existing) throw new ServiceError(404, "Gudang stock tidak ditemukan.");

    const type = data.type || existing.type;
    const reseller = await resolveLocationReseller(tx, {
      type,
      resellerId: data.resellerId ?? null,
    });

    const hasStockActivity =
      existing._count.balances > 0 ||
      existing._count.transactionsFrom > 0 ||
      existing._count.transactionsTo > 0;

    if (existing.type === "KANTOR" && type === "RESELLER" && hasStockActivity) {
      throw new ServiceError(
        409,
        "Jenis gudang tidak dapat diubah menjadi reseller karena gudang ini masih memiliki saldo atau riwayat transaksi stok."
      );
    }

    if (data.code) {
      const dupCode = await tx.stockLocation.findFirst({
        where: {
          id: { not: locationId },
          code: { equals: data.code, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (dupCode) throw new ServiceError(409, "Kode gudang sudah terdaftar.");
    }

    const updated = await tx.stockLocation.update({
      where: { id: locationId },
      data: {
        code: data.code ?? existing.code,
        name: data.name,
        description: data.description ?? null,
        type,
        resellerId: reseller?.id ?? null,
        isActive: data.isActive ?? existing.isActive,
      },
    });
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "STOCK_LOCATION_UPDATED",
      entity: "StockLocation",
      entityId: updated.id,
      oldData: {
        name: existing.name,
        type: existing.type,
        resellerId: existing.resellerId,
        isActive: existing.isActive,
      },
      newData: {
        name: updated.name,
        type: updated.type,
        resellerId: updated.resellerId,
        isActive: updated.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
    return updated;
  });
}

export async function updateSafetyStockWithAudit({ actor, data, meta }) {
  return prisma.$transaction(async (tx) => {
    const location = await tx.stockLocation.findUnique({
      where: { id: data.locationId },
      select: { id: true, isActive: true, type: true },
    });
    if (!location || !location.isActive) {
      throw new ServiceError(404, "Gudang stock tidak ditemukan atau nonaktif.");
    }
    if (location.type !== "KANTOR") {
      throw new ServiceError(
        400,
        "Safety stock hanya berlaku untuk gudang kantor."
      );
    }

    const balance = await tx.inventoryBalance.upsert({
      where: {
        itemId_locationId: { itemId: data.itemId, locationId: data.locationId },
      },
      update: { safetyStock: data.safetyStock ?? "0" },
      create: {
        itemId: data.itemId,
        locationId: data.locationId,
        quantity: "0",
        safetyStock: data.safetyStock ?? "0",
      },
    });
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "INVENTORY_SAFETY_STOCK_UPDATED",
      entity: "InventoryBalance",
      entityId: balance.id,
      newData: { itemId: data.itemId, locationId: data.locationId, safetyStock: data.safetyStock ?? "0" },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
    return balance;
  });
}

export const createInventoryItemWithAudit = createInventoryItemWithOpeningStock;
export const createInventoryMutationWithAudit = mutateStockWithAudit;

export async function listInventoryCategories() {
  const categories = await prisma.inventoryCategory.findMany({
    orderBy: [{ code: "asc" }, { name: "asc" }],
    include: { _count: { select: { items: true } } },
  });
  return categories.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    description: c.description,
    itemsCount: c._count.items,
    createdAt: c.createdAt.toISOString(),
  }));
}

export async function createInventoryCategoryWithAudit({ actor, data, meta }) {
  return prisma.$transaction(async (tx) => {
    const dupName = await tx.inventoryCategory.findFirst({
      where: { name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    });
    if (dupName) throw new ServiceError(409, "Nama kategori sudah terdaftar.");

    const dupCode = await tx.inventoryCategory.findFirst({
      where: { code: { equals: data.code, mode: "insensitive" } },
      select: { id: true },
    });
    if (dupCode) throw new ServiceError(409, "Kode kategori sudah digunakan.");

    const created = await tx.inventoryCategory.create({
      data: {
        code: data.code,
        name: data.name,
        description: data.description ?? null,
      },
    });
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "INVENTORY_CATEGORY_CREATED",
      entity: "InventoryCategory",
      entityId: created.id,
      newData: {
        code: created.code,
        name: created.name,
        description: created.description,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
    return created;
  });
}

export async function listStockLocations() {
  const locations = await prisma.stockLocation.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: { select: { balances: true } },
      reseller: { select: { id: true, name: true } },
    },
  });
  return locations.map((l) => ({
    id: l.id,
    code: l.code,
    name: l.name,
    description: l.description,
    type: l.type,
    typeLabel: l.type === "RESELLER" ? "Reseller" : "Kantor",
    resellerId: l.resellerId,
    resellerName: l.reseller?.name || null,
    isActive: l.isActive,
    balancesCount: l._count.balances,
    createdAt: l.createdAt.toISOString(),
  }));
}

async function resolveLocationReseller(tx, { type, resellerId }) {
  if (type !== "RESELLER") {
    return null;
  }

  if (!resellerId) {
    throw new ServiceError(
      400,
      "Reseller wajib dipilih untuk gudang reseller."
    );
  }

  const reseller = await tx.reseller.findUnique({
    where: { id: resellerId },
    select: { id: true, name: true },
  });

  if (!reseller) {
    throw new ServiceError(404, "Reseller tidak ditemukan.");
  }

  return reseller;
}

export async function createStockLocationWithAudit({ actor, data, meta }) {
  return prisma.$transaction(async (tx) => {
    if (data.code) {
      const dupCode = await tx.stockLocation.findFirst({
        where: { code: { equals: data.code, mode: "insensitive" } },
        select: { id: true },
      });
      if (dupCode) throw new ServiceError(409, "Kode gudang sudah terdaftar.");
    }

    const type = data.type || "KANTOR";
    const reseller = await resolveLocationReseller(tx, {
      type,
      resellerId: data.resellerId ?? null,
    });

    const created = await tx.stockLocation.create({
      data: {
        code: data.code ?? null,
        name: data.name,
        description: data.description ?? null,
        type,
        resellerId: reseller?.id ?? null,
        isActive: data.isActive ?? true,
      },
    });
    await recordAuditLog(tx, {
      userId: actor.id,
      action: "STOCK_LOCATION_CREATED",
      entity: "StockLocation",
      entityId: created.id,
      newData: {
        code: created.code,
        name: created.name,
        type: created.type,
        resellerId: created.resellerId,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
    return created;
  });
}

export async function getInventoryFormOptions() {
  const [categories, locations, units, items, balances] = await Promise.all([
    prisma.inventoryCategory.findMany({
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.stockLocation.findMany({
      where: { isActive: true, type: "KANTOR" },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, type: true },
    }),
    prisma.materialUnit.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.inventoryItem.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        categoryId: true,
        category: { select: { name: true } },
      },
    }),
    prisma.inventoryBalance.findMany({
      select: { itemId: true, locationId: true, quantity: true, safetyStock: true },
    }),
  ]);

  return {
    categories,
    locations,
    units,
    items: items.map((item) => ({
      id: item.id,
      code: item.code || null,
      name: item.name,
      unit: item.unit,
      categoryId: item.categoryId,
      categoryName: item.category?.name || "-",
    })),
    balances: balances.map((b) => ({
      itemId: b.itemId,
      locationId: b.locationId,
      quantity: serializeDecimal(b.quantity),
      safetyStock: serializeDecimal(b.safetyStock),
    })),
  };
}

function serializeMaterialUnit(unit, itemsCount = 0) {
  return {
    id: unit.id,
    name: unit.name,
    description: unit.description,
    isActive: unit.isActive,
    itemsCount,
    createdAt: unit.createdAt.toISOString(),
    updatedAt: unit.updatedAt.toISOString(),
  };
}

async function getMaterialUnitItemCounts() {
  const items = await prisma.inventoryItem.findMany({
    select: { unit: true },
  });

  const counts = new Map();
  for (const item of items) {
    const key = String(item.unit || "").toUpperCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return counts;
}

export async function listMaterialUnits({ search = "" } = {}) {
  const where = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const [units, counts] = await Promise.all([
    prisma.materialUnit.findMany({
      where,
      orderBy: [{ name: "asc" }],
    }),
    getMaterialUnitItemCounts(),
  ]);

  return units.map((unit) =>
    serializeMaterialUnit(unit, counts.get(unit.name.toUpperCase()) || 0)
  );
}

export async function listMaterialUnitOptions() {
  return prisma.materialUnit.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true },
  });
}

export async function createMaterialUnitWithAudit({ actor, data, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.materialUnit.findFirst({
      where: { name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(409, "Nama satuan material sudah terdaftar.");
    }

    const unit = await tx.materialUnit.create({
      data: {
        name: data.name,
        description: data.description ?? null,
        isActive: data.isActive ?? true,
      },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "MATERIAL_UNIT_CREATED",
      entity: "MaterialUnit",
      entityId: unit.id,
      newData: {
        name: unit.name,
        description: unit.description,
        isActive: unit.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return unit;
  });

  return serializeMaterialUnit(created);
}

export async function updateMaterialUnitWithAudit({
  actor,
  unitId,
  data,
  meta,
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.materialUnit.findUnique({
      where: { id: unitId },
    });

    if (!existing) {
      throw new ServiceError(404, "Satuan material tidak ditemukan.");
    }

    const duplicate = await tx.materialUnit.findFirst({
      where: {
        id: { not: unitId },
        name: { equals: data.name, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(409, "Nama satuan material sudah terdaftar.");
    }

    const unit = await tx.materialUnit.update({
      where: { id: unitId },
      data: {
        name: data.name,
        description: data.description ?? null,
        isActive: data.isActive ?? existing.isActive,
      },
    });

    if (unit.name !== existing.name) {
      await tx.inventoryItem.updateMany({
        where: { unit: { equals: existing.name, mode: "insensitive" } },
        data: { unit: unit.name },
      });
    }

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "MATERIAL_UNIT_UPDATED",
      entity: "MaterialUnit",
      entityId: unit.id,
      oldData: {
        name: existing.name,
        description: existing.description,
        isActive: existing.isActive,
      },
      newData: {
        name: unit.name,
        description: unit.description,
        isActive: unit.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return unit;
  });

  const counts = await getMaterialUnitItemCounts();
  return serializeMaterialUnit(
    updated,
    counts.get(updated.name.toUpperCase()) || 0
  );
}

export async function deleteMaterialUnitWithAudit({
  actor,
  unitId,
  meta,
}) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.materialUnit.findUnique({
      where: { id: unitId },
    });

    if (!existing) {
      throw new ServiceError(404, "Satuan material tidak ditemukan.");
    }

    const used = await tx.inventoryItem.count({
      where: { unit: { equals: existing.name, mode: "insensitive" } },
    });

    if (used > 0) {
      throw new ServiceError(
        409,
        "Satuan material tidak dapat dihapus karena masih digunakan oleh material."
      );
    }

    await tx.materialUnit.delete({ where: { id: unitId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "MATERIAL_UNIT_DELETED",
      entity: "MaterialUnit",
      entityId: existing.id,
      oldData: {
        name: existing.name,
        description: existing.description,
        isActive: existing.isActive,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: unitId };
}
