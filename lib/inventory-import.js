import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_FILE_SIZE = 5 * 1024 * 1024;

const HEADER_KEYS = {
  kategori: "category",
  category: "category",
  kodekategori: "category",
  categorycode: "category",
  namamaterial: "name",
  nama: "name",
  namabarang: "name",
  name: "name",
  satuan: "unit",
  unit: "unit",
  saldoawal: "openingStock",
  saldo: "openingStock",
  stokawal: "openingStock",
  stok: "openingStock",
  openingstock: "openingStock",
};

const REQUIRED_HEADERS = ["category", "name", "unit", "openingStock"];

const HEADER_LABELS = {
  category: "Kategori",
  name: "Nama Material",
  unit: "Satuan",
  openingStock: "Saldo Awal",
};

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function getCellText(cell) {
  const value = cell?.value;

  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (value instanceof Date) return value.toISOString();

  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text || "").join("").trim();
    }
    if (value.text !== undefined) return String(value.text).trim();
    if (value.result !== undefined && value.result !== null) {
      return String(value.result).trim();
    }
    if (value.hyperlink !== undefined) return String(value.hyperlink).trim();
  }

  return String(value).trim();
}

export function normalizeImportCategory(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

export function normalizeImportMaterialName(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

export function normalizeImportUnitName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toUpperCase();
}

export function parseImportOpeningStock(value) {
  const raw = String(value ?? "").trim();

  if (!raw) {
    return { value: "0", warning: "Saldo awal kosong dianggap 0." };
  }

  const normalized = raw.replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(normalized)) {
    return {
      value: null,
      error: "Saldo awal harus berupa angka 0 atau lebih (maksimal 3 desimal).",
    };
  }

  const numeric = Number(normalized);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return {
      value: null,
      error: "Saldo awal harus berupa angka 0 atau lebih (maksimal 3 desimal).",
    };
  }

  return { value: String(numeric) };
}

function materialDuplicateKey(name, unit) {
  return `${normalizeImportMaterialName(name).toLowerCase()}|${normalizeImportUnitName(unit)}`;
}

export async function parseInventoryImportFile(buffer) {
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new ServiceError(
      400,
      "File Excel tidak dapat dibaca. Pastikan format file .xlsx valid."
    );
  }

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new ServiceError(400, "File Excel tidak memiliki sheet data.");
  }

  const headerRow = sheet.getRow(1);
  const headerColumns = {};

  headerRow.eachCell({ includeEmpty: false }, (cell, columnNumber) => {
    const key = HEADER_KEYS[normalizeHeader(getCellText(cell))];
    if (key && !headerColumns[key]) {
      headerColumns[key] = columnNumber;
    }
  });

  const missingHeaders = REQUIRED_HEADERS.filter(
    (key) => !headerColumns[key]
  );

  if (missingHeaders.length > 0) {
    throw new ServiceError(
      400,
      `Kolom wajib tidak ditemukan: ${missingHeaders
        .map((key) => HEADER_LABELS[key] || key)
        .join(", ")}.`
    );
  }

  const lastRow = Math.max(sheet.actualRowCount || 0, sheet.rowCount || 0);
  const rows = [];

  for (let rowNumber = 2; rowNumber <= lastRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const raw = {
      rowNumber,
      category: getCellText(row.getCell(headerColumns.category)),
      name: getCellText(row.getCell(headerColumns.name)),
      unit: getCellText(row.getCell(headerColumns.unit)),
      openingStock: getCellText(row.getCell(headerColumns.openingStock)),
    };

    const hasContent = [
      raw.category,
      raw.name,
      raw.unit,
      raw.openingStock,
    ].some((value) => value.length > 0);

    if (!hasContent) continue;

    rows.push(raw);

    if (rows.length > IMPORT_MAX_ROWS) {
      throw new ServiceError(
        400,
        `Jumlah baris melebihi batas maksimal ${IMPORT_MAX_ROWS} baris.`
      );
    }
  }

  return { rows, sheetName: sheet.name };
}

function allocateCode(prefix, sequenceMap) {
  const current = sequenceMap.get(prefix) || 0;
  const next = current + 1;
  sequenceMap.set(prefix, next);
  return `${prefix}-${String(next).padStart(4, "0")}`;
}

export async function analyzeInventoryImport({ db, rows, locationId = null }) {
  const [categories, units, existingItems, location] = await Promise.all([
    db.inventoryCategory.findMany({
      select: { id: true, code: true, name: true },
    }),
    db.materialUnit.findMany({
      select: { id: true, name: true, isActive: true },
    }),
    db.inventoryItem.findMany({
      select: { code: true, name: true, unit: true },
    }),
    locationId
      ? db.stockLocation.findUnique({
          where: { id: locationId },
          select: { id: true, code: true, name: true, isActive: true, type: true },
        })
      : Promise.resolve(null),
  ]);

  if (locationId) {
    if (!location || !location.isActive) {
      throw new ServiceError(
        404,
        "Gudang stock tidak ditemukan atau nonaktif."
      );
    }
    if (location.type !== "KANTOR") {
      throw new ServiceError(
        400,
        "Stok awal hanya dapat dicatat pada gudang kantor."
      );
    }
  }

  const categoryMap = new Map();
  for (const category of categories) {
    // Kategori pada file boleh berupa kode (AP) maupun nama (Access Point).
    if (category.code) {
      categoryMap.set(normalizeImportCategory(category.code), category);
    }
    if (category.name) {
      const nameKey = normalizeImportCategory(category.name);
      if (!categoryMap.has(nameKey)) {
        categoryMap.set(nameKey, category);
      }
    }
  }

  const unitMap = new Map();
  for (const unit of units) {
    unitMap.set(normalizeImportUnitName(unit.name), unit);
  }

  const existingItemByKey = new Map();
  const sequenceMap = new Map();
  for (const item of existingItems) {
    const key = materialDuplicateKey(item.name, item.unit);
    if (!existingItemByKey.has(key)) {
      existingItemByKey.set(key, item);
    }

    const match = /^([A-Z]+)-(\d+)$/i.exec(item.code || "");
    if (match) {
      const prefix = match[1].toUpperCase();
      const sequence = Number.parseInt(match[2], 10);
      if (
        Number.isFinite(sequence) &&
        sequence > (sequenceMap.get(prefix) || 0)
      ) {
        sequenceMap.set(prefix, sequence);
      }
    }
  }

  const seenKeys = new Map();
  const newUnits = new Set();
  const resultRows = [];
  const validRows = [];
  let openingStockTotal = 0;

  for (const raw of rows) {
    const errors = [];
    const skipReasons = [];
    const warnings = [];

    const categoryInput = normalizeImportCategory(raw.category);
    const name = normalizeImportMaterialName(raw.name);
    const rawUnit = normalizeImportMaterialName(raw.unit);
    const unitKey = normalizeImportUnitName(raw.unit);
    const stockResult = parseImportOpeningStock(raw.openingStock);

    const category = categoryInput ? categoryMap.get(categoryInput) : null;
    const unitMaster = unitKey ? unitMap.get(unitKey) : null;
    const resolvedUnit = unitMaster?.name || unitKey;

    if (!categoryInput) {
      errors.push("Kategori wajib diisi.");
    } else if (!category) {
      errors.push(`Kategori "${categoryInput}" tidak ditemukan.`);
    } else if (!category.code) {
      errors.push(
        `Kategori "${category.name}" belum memiliki kode kategori sehingga kode material tidak dapat dibuat otomatis.`
      );
    }

    if (!name) {
      errors.push("Nama material wajib diisi.");
    } else if (name.length < 2) {
      errors.push("Nama material minimal 2 karakter.");
    } else if (name.length > 150) {
      errors.push("Nama material maksimal 150 karakter.");
    }

    if (!rawUnit) {
      errors.push("Satuan wajib diisi.");
    } else if (rawUnit.length > 30) {
      errors.push("Satuan maksimal 30 karakter.");
    } else if (unitMaster && !unitMaster.isActive) {
      errors.push(`Satuan "${unitMaster.name}" sedang nonaktif.`);
    }

    if (stockResult.error) {
      errors.push(stockResult.error);
    }
    if (stockResult.warning) {
      warnings.push(stockResult.warning);
    }

    let itemCode = null;

    if (errors.length === 0) {
      const duplicateKey = materialDuplicateKey(name, resolvedUnit);
      const existingItem = existingItemByKey.get(duplicateKey);
      const duplicateRow = seenKeys.get(duplicateKey);

      if (existingItem) {
        skipReasons.push(
          `Material dengan nama dan satuan yang sama sudah terdaftar${
            existingItem.code ? ` (kode ${existingItem.code})` : ""
          }.`
        );
      } else if (duplicateRow) {
        skipReasons.push(
          `Duplikat dengan baris ${duplicateRow} pada file.`
        );
      } else {
        seenKeys.set(duplicateKey, raw.rowNumber);
        itemCode = allocateCode(category.code.toUpperCase(), sequenceMap);

        if (!unitMaster) {
          newUnits.add(resolvedUnit);
        }

        const openingStock = stockResult.value;
        openingStockTotal += Number(openingStock);

        validRows.push({
          rowNumber: raw.rowNumber,
          code: itemCode,
          categoryId: category.id,
          categoryCode: category.code,
          categoryName: category.name,
          name,
          unit: resolvedUnit,
          openingStock,
        });
      }
    }

    const status =
      errors.length > 0 ? "ERROR" : skipReasons.length > 0 ? "SKIP" : "VALID";

    resultRows.push({
      rowNumber: raw.rowNumber,
      code: itemCode,
      categoryCode: category?.code || categoryInput || null,
      categoryName: category?.name || null,
      name: name || null,
      unit: resolvedUnit || null,
      openingStock: stockResult.value ?? (raw.openingStock || null),
      status,
      messages: [...errors, ...skipReasons, ...warnings],
    });
  }

  const skipped = resultRows.filter((row) => row.status === "SKIP").length;

  const summary = {
    totalRows: resultRows.length,
    valid: validRows.length,
    skipped,
    duplicates: skipped,
    errors: resultRows.filter((row) => row.status === "ERROR").length,
    newUnits: [...newUnits].sort(),
    openingStockTotal: String(Number(openingStockTotal.toFixed(3))),
    location: location
      ? { id: location.id, code: location.code, name: location.name }
      : null,
  };

  return {
    summary,
    rows: resultRows,
    validRows,
  };
}

export async function importInventoryItemsFromExcel({
  actor,
  buffer,
  fileName,
  locationId,
  meta,
}) {
  if (!locationId) {
    throw new ServiceError(400, "Gudang stock tujuan wajib dipilih.");
  }

  const parsed = await parseInventoryImportFile(buffer);

  return prisma.$transaction(
    async (tx) => {
      const analysis = await analyzeInventoryImport({
        db: tx,
        rows: parsed.rows,
        locationId,
      });

      const { summary, rows, validRows } = analysis;
      const location = summary.location;

      if (validRows.length === 0) {
        return {
          summary: {
            ...summary,
            imported: 0,
            createdUnits: 0,
            openingTransactions: 0,
          },
          rows,
          location,
        };
      }

      for (const unitName of summary.newUnits) {
        await tx.materialUnit.create({
          data: { name: unitName, isActive: true },
        });
      }

      await tx.inventoryItem.createMany({
        data: validRows.map((row) => ({
          code: row.code,
          name: row.name,
          unit: row.unit,
          minimumStock: "0",
          categoryId: row.categoryId,
          isActive: true,
        })),
      });

      const createdItems = await tx.inventoryItem.findMany({
        where: { code: { in: validRows.map((row) => row.code) } },
        select: { id: true, code: true },
      });
      const itemIdByCode = new Map(
        createdItems.map((item) => [item.code, item.id])
      );

      const rowsWithStock = validRows.filter(
        (row) => Number(row.openingStock) > 0
      );

      if (rowsWithStock.length > 0) {
        await tx.inventoryBalance.createMany({
          data: rowsWithStock.map((row) => ({
            itemId: itemIdByCode.get(row.code),
            locationId,
            quantity: row.openingStock,
            safetyStock: "0",
          })),
        });

        await tx.inventoryTransaction.createMany({
          data: rowsWithStock.map((row) => ({
            itemId: itemIdByCode.get(row.code),
            type: "OPENING_STOCK",
            quantity: row.openingStock,
            toLocationId: locationId,
            createdById: actor.id,
            notes: `Stok awal dari import material (${fileName}).`,
          })),
        });
      }

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "INVENTORY_ITEMS_IMPORTED",
        entity: "InventoryItem",
        newData: {
          fileName,
          locationId,
          locationName: location?.name || null,
          imported: validRows.length,
          skipped: summary.skipped,
          errors: summary.errors,
          newUnits: summary.newUnits,
          openingStockRows: rowsWithStock.length,
          totalOpeningStock: summary.openingStockTotal,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      return {
        summary: {
          ...summary,
          imported: validRows.length,
          createdUnits: summary.newUnits.length,
          openingTransactions: rowsWithStock.length,
        },
        rows,
        location,
      };
    },
    { timeout: 60000, maxWait: 10000 }
  );
}
