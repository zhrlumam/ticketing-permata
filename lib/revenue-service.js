import ExcelJS from "exceljs";
import { recordAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/service-error";
import {
  getPeriodLabel,
  isValidPeriodKey,
} from "@/lib/ticket-period";

export const REVENUE_MAX_ROWS = 5000;
export const REVENUE_MAX_FILE_SIZE = 5 * 1024 * 1024;

const HEADER_KEYS = {
  no: "no",
  name: "name",
  nik: "nik",
  username: "username",
  reseller: "reseller",
  paket: "package",
  profile: "package",
  hargajual: "amount",
  harga: "amount",
  amount: "amount",
  area: "area",
  kodearea: "area",
  areacode: "area",
  wilayah: "area",
  kodewilayah: "area",
  rayon: "area",
  region: "area",
  address: "address",
};

const REQUIRED_HEADERS = ["name", "reseller", "amount"];

const HEADER_LABELS = {
  name: "Name",
  reseller: "Reseller",
  amount: "Harga Jual",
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

function getCellAmount(cell) {
  const value = cell?.value;

  if (typeof value === "number" && Number.isFinite(value)) return value;

  const text = getCellText(cell).replace(/rp/gi, "").trim();
  if (!text) return NaN;

  // Format Indonesia: 125.000 / 125.000,50 — titik pemisah ribuan.
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) {
    return Number(text.replace(/\./g, "").replace(",", "."));
  }
  if (/^-?\d+,\d+$/.test(text)) {
    return Number(text.replace(",", "."));
  }
  return Number(text.replace(/[^\d.-]/g, ""));
}

// Kode area dari prefix nama pelanggan billing, mis. "RAM - JIJAH" -> "RAM".
// Export billing omset nyata tidak selalu mengisi kolom Area, tetapi kode
// area selalu menjadi prefix nama ("<KODE> - <Nama>").
export function extractAreaCodeFromName(name) {
  const match = String(name || "")
    .trim()
    .match(/^([A-Za-z0-9]{2,10})\s+[-–—]\s+\S/);
  return match ? match[1].toUpperCase() : null;
}

export function deriveRevenueAreaCode({
  area,
  name,
  username,
  knownAreaCodes,
  customerAreaByName,
} = {}) {
  const explicit = String(area || "").trim().toUpperCase();
  if (explicit) return explicit;

  const displayName = String(name || "").trim() || String(username || "").trim();

  const prefix = extractAreaCodeFromName(displayName);
  if (prefix) {
    const known = knownAreaCodes
      ? new Set([...knownAreaCodes].map((code) => String(code).toUpperCase()))
      : null;
    // Prefix yang dikenal master dipakai apa adanya; prefix yang belum ada
    // di master (mis. MOD) tetap diterima karena format "KODE - Nama" khas billing.
    if (!known || known.has(prefix) || /^[A-Z0-9]{2,10}$/.test(prefix)) {
      return prefix;
    }
  }

  const lookupName = displayName.toLowerCase().replace(/\s+/g, " ");
  const fromCustomer = customerAreaByName?.get(lookupName);
  return fromCustomer || null;
}

export function normalizeResellerKey(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
}

function isFooterRow(raw) {
  // Baris total dari billing: kolom No berisi teks (mis. "No"/"Total"),
  // nama kosong, tetapi kolom harga berisi angka total.
  const hasName = raw.name.length > 0;
  const noIsText = raw.no.length > 0 && Number.isNaN(Number(raw.no));
  return !hasName && noIsText && Number.isFinite(raw.amount);
}

export async function parseRevenueFile(buffer) {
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
        .join(", ")}. File omset harus export billing dengan kolom Name, Username, Reseller, Paket, Harga Jual, Area.`
    );
  }

  const lastRow = Math.max(sheet.actualRowCount || 0, sheet.rowCount || 0);
  const rows = [];
  let skippedFooter = 0;

  for (let rowNumber = 2; rowNumber <= lastRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const raw = {
      rowNumber,
      no: headerColumns.no
        ? getCellText(row.getCell(headerColumns.no))
        : "",
      name: getCellText(row.getCell(headerColumns.name)),
      username: headerColumns.username
        ? getCellText(row.getCell(headerColumns.username))
        : "",
      reseller: getCellText(row.getCell(headerColumns.reseller)),
      packageName: headerColumns.package
        ? getCellText(row.getCell(headerColumns.package))
        : "",
      area: headerColumns.area
        ? getCellText(row.getCell(headerColumns.area))
        : "",
      amount: getCellAmount(row.getCell(headerColumns.amount)),
    };

    const hasContent =
      raw.name.length > 0 ||
      raw.reseller.length > 0 ||
      Number.isFinite(raw.amount);
    if (!hasContent) continue;

    if (isFooterRow(raw)) {
      skippedFooter += 1;
      continue;
    }

    rows.push(raw);

    if (rows.length > REVENUE_MAX_ROWS) {
      throw new ServiceError(
        400,
        `Jumlah baris melebihi batas maksimal ${REVENUE_MAX_ROWS} baris.`
      );
    }
  }

  return { rows, sheetName: sheet.name, skippedFooter };
}

export async function analyzeRevenueRows({ db, rows }) {
  const [resellers, packages, areas, customers] = await Promise.all([
    db.reseller.findMany({ select: { id: true, name: true } }),
    db.servicePackage.findMany({ select: { id: true, name: true } }),
    db.area?.findMany
      ? db.area.findMany({ select: { code: true } })
      : Promise.resolve([]),
    db.customer?.findMany
      ? db.customer.findMany({
          select: {
            name: true,
            area: { select: { code: true } },
            reseller: { select: { id: true, name: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const knownAreaCodes = new Set(
    (areas || []).map((area) => String(area.code || "").toUpperCase()).filter(Boolean)
  );
  const customerAreaByName = new Map();
  const customerResellerByName = new Map();
  for (const customer of customers || []) {
    const key = String(customer.name || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!key) continue;
    const code = customer.area?.code;
    if (code && !customerAreaByName.has(key)) {
      customerAreaByName.set(key, String(code).toUpperCase());
    }
    if (customer.reseller?.id && !customerResellerByName.has(key)) {
      customerResellerByName.set(key, customer.reseller);
    }
  }

  const resellerMap = new Map(
    resellers.map((reseller) => [normalizeResellerKey(reseller.name), reseller])
  );
  const packageNames = new Set(
    packages.map((pkg) => pkg.name.trim().toUpperCase())
  );

  const seenUsernames = new Map();
  const validRows = [];
  const resultRows = [];
  const unknownResellers = new Map();

  for (const raw of rows) {
    const errors = [];
    const warnings = [];

    const customerName = raw.name.trim();
    const username = raw.username.trim();
    const resellerName = raw.reseller.trim();
    const packageName = raw.packageName.trim();
    const areaCode = deriveRevenueAreaCode({
      area: raw.area,
      name: customerName,
      username,
      knownAreaCodes,
      customerAreaByName,
    });
    const amount = raw.amount;

    if (!customerName && !username) {
      errors.push("Nama dan Username pelanggan kosong.");
    }
    if (!resellerName) errors.push("Reseller wajib diisi.");
    if (!Number.isFinite(amount)) {
      errors.push("Harga Jual tidak valid.");
    } else if (amount <= 0) {
      errors.push("Harga Jual harus lebih dari 0.");
    }

    const usernameKey = username.toLowerCase();
    const isDuplicateUsername = Boolean(
      usernameKey && seenUsernames.has(usernameKey)
    );
    if (usernameKey && !seenUsernames.has(usernameKey)) {
      seenUsernames.set(usernameKey, raw.rowNumber);
    }
    if (isDuplicateUsername) {
      warnings.push(
        `Username duplikat dengan baris ${seenUsernames.get(usernameKey)} — tercatat sebagai layanan terpisah (pelanggan bayar dobel) dan tetap dihitung.`
      );
    }

    // Reseller disesuaikan ke master Reseller (menu Reseller): nama yang
    // cocok ditulis persis seperti nama master, beda kapital/spasi diabaikan.
    // Nama yang tidak ada di master dicari lewat master pelanggan; bila tetap
    // tidak ketemu, nama snapshot dari file dipertahankan dan ditandai.
    let reseller = resellerName
      ? resellerMap.get(normalizeResellerKey(resellerName)) || null
      : null;
    let resolvedResellerName = reseller?.name || resellerName;
    if (resellerName && !reseller) {
      const lookupKey = (customerName || username)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      const customerReseller = lookupKey
        ? customerResellerByName.get(lookupKey)
        : null;
      if (customerReseller) {
        reseller = customerReseller;
        resolvedResellerName = customerReseller.name;
        warnings.push(
          `Reseller "${resellerName}" tidak ada di master Reseller — disesuaikan ke "${customerReseller.name}" berdasarkan master pelanggan.`
        );
      } else {
        warnings.push(`Reseller "${resellerName}" belum ada di master Reseller.`);
        unknownResellers.set(
          normalizeResellerKey(resellerName),
          resellerName
        );
      }
    }

    if (
      packageName &&
      !packageNames.has(packageName.toUpperCase()) &&
      !packageNames.has(packageName.toUpperCase().replace(/^PAKET\s+/, ""))
    ) {
      warnings.push(`Paket "${packageName}" tidak dikenal di master paket.`);
    }

    const status = errors.length > 0 ? "ERROR" : "VALID";

    if (status === "VALID") {
      validRows.push({
        rowNumber: raw.rowNumber,
        customerName: customerName || username,
        username: username || null,
        resellerName: resolvedResellerName,
        resellerId: reseller?.id || null,
        packageName: packageName || null,
        areaCode: areaCode || null,
        amount,
        isDuplicateUsername,
      });
    }

    resultRows.push({
      rowNumber: raw.rowNumber,
      customerName: customerName || null,
      username: username || null,
      resellerName: resolvedResellerName || null,
      packageName: packageName || null,
      areaCode: areaCode || null,
      amount: Number.isFinite(amount) ? amount : null,
      isDuplicateUsername,
      status,
      messages: [...errors, ...warnings],
    });
  }

  const totalAmount = validRows.reduce((sum, row) => sum + row.amount, 0);

  return {
    summary: {
      totalRows: rows.length,
      valid: validRows.length,
      errors: resultRows.filter((row) => row.status === "ERROR").length,
      duplicates: validRows.filter((row) => row.isDuplicateUsername).length,
      duplicateUsernames: [
        ...new Set(
          validRows
            .filter((row) => row.isDuplicateUsername)
            .map((row) => row.username)
            .filter(Boolean)
        ),
      ].sort(),
      totalAmount,
      unknownResellers: [...unknownResellers.values()].sort(),
    },
    rows: resultRows,
    validRows,
  };
}

export async function importRevenueFromExcel({
  actor,
  buffer,
  fileName,
  periodKey,
  meta,
}) {
  if (!isValidPeriodKey(periodKey)) {
    throw new ServiceError(400, "Periode tidak valid. Gunakan format YYYY-MM.");
  }

  const parsed = await parseRevenueFile(buffer);

  return prisma.$transaction(
    async (tx) => {
      const analysis = await analyzeRevenueRows({ db: tx, rows: parsed.rows });
      const { summary, rows, validRows } = analysis;

      if (validRows.length === 0) {
        throw new ServiceError(
          400,
          "Tidak ada baris valid pada file. Periksa kembali export dari billing."
        );
      }

      const existing = await tx.revenueImport.findUnique({
        where: { periodKey },
        select: {
          id: true,
          fileName: true,
          totalAmount: true,
          entryCount: true,
        },
      });

      if (existing) {
        await tx.revenueImport.delete({ where: { id: existing.id } });
      }

      const created = await tx.revenueImport.create({
        data: {
          periodKey,
          fileName,
          totalAmount: summary.totalAmount,
          entryCount: validRows.length,
          duplicateCount: summary.duplicates,
          errorCount: summary.errors,
          skippedCount: parsed.skippedFooter,
          uploadedById: actor.id,
        },
        select: { id: true },
      });

      await tx.revenueEntry.createMany({
        data: validRows.map((row) => ({
          importId: created.id,
          rowNumber: row.rowNumber,
          customerName: row.customerName,
          username: row.username,
          resellerName: row.resellerName,
          resellerId: row.resellerId,
          packageName: row.packageName,
          areaCode: row.areaCode,
          amount: row.amount,
          isDuplicateUsername: row.isDuplicateUsername,
        })),
      });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: existing ? "REVENUE_PERIOD_REPLACED" : "REVENUE_IMPORTED",
        entity: "RevenueImport",
        entityId: created.id,
        oldData: existing
          ? {
              periodKey,
              fileName: existing.fileName,
              totalAmount: Number(existing.totalAmount),
              entryCount: existing.entryCount,
            }
          : null,
        newData: {
          periodKey,
          fileName,
          totalRows: summary.totalRows,
          imported: validRows.length,
          errors: summary.errors,
          duplicates: summary.duplicates,
          skippedFooter: parsed.skippedFooter,
          totalAmount: summary.totalAmount,
          unknownResellers: summary.unknownResellers,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      return {
        replaced: Boolean(existing),
        replacedSummary: existing
          ? {
              fileName: existing.fileName,
              totalAmount: Number(existing.totalAmount),
              entryCount: existing.entryCount,
            }
          : null,
        summary: {
          ...summary,
          skippedFooter: parsed.skippedFooter,
          imported: validRows.length,
          periodKey,
          periodLabel: getPeriodLabel(periodKey),
        },
        rows,
      };
    },
    { timeout: 60000, maxWait: 10000 }
  );
}

function toNumber(value) {
  if (value === null || value === undefined) return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function addDelta(rows, previousRows) {
  if (!previousRows) {
    return rows.map((row) => ({ ...row, deltaAmount: null, deltaPercent: null }));
  }
  const prevByName = new Map(previousRows.map((row) => [row.name, row.total]));
  const currentNames = new Set(rows.map((row) => row.name));
  const withDelta = rows.map((row) => {
    const prevTotal = prevByName.get(row.name) || 0;
    return {
      ...row,
      deltaAmount: row.total - prevTotal,
      deltaPercent:
        prevTotal > 0 ? ((row.total - prevTotal) / prevTotal) * 100 : null,
    };
  });
  // Baris yang hilang total pada periode ini tetap ditampilkan (omset 0)
  // agar jumlah delta per baris sama dengan delta total.
  const dropped = previousRows
    .filter((row) => !currentNames.has(row.name))
    .map((row) => ({
      name: row.name,
      count: 0,
      total: 0,
      deltaAmount: -row.total,
      deltaPercent: -100,
    }));
  return [...withDelta, ...dropped];
}

function customerKey(entry) {
  const username = String(entry.username || "").trim().toLowerCase();
  if (username) return username;
  return String(entry.customerName || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function aggregateCustomers(entries) {
  const map = new Map();
  for (const entry of entries) {
    const key = customerKey(entry);
    if (!key) continue;
    const current = map.get(key) || {
      customerName: entry.customerName,
      username: entry.username || null,
      resellerName: entry.resellerName,
      resellerId: entry.resellerId || null,
      packageName: entry.packageName || null,
      areaCode: entry.areaCode || "Tanpa Data",
      amount: 0,
      count: 0,
    };
    if (!current.resellerId && entry.resellerId) {
      current.resellerId = entry.resellerId;
    }
    current.amount += toNumber(entry.amount);
    current.count += 1;
    map.set(key, current);
  }
  return map;
}

export function compareRevenueCustomers(currentEntries, previousEntries) {
  const current = aggregateCustomers(currentEntries);
  const previous = aggregateCustomers(previousEntries);

  const lostCustomers = [];
  const retainedKeys = [];
  for (const [key, customer] of previous) {
    if (current.has(key)) retainedKeys.push(key);
    else lostCustomers.push(customer);
  }
  const newCustomers = [];
  for (const [key, customer] of current) {
    if (!previous.has(key)) newCustomers.push(customer);
  }

  lostCustomers.sort((a, b) => b.amount - a.amount);
  newCustomers.sort((a, b) => b.amount - a.amount);

  return {
    lostCustomers,
    newCustomers,
    lostCount: lostCustomers.length,
    lostAmount: lostCustomers.reduce((sum, c) => sum + c.amount, 0),
    newCount: newCustomers.length,
    newAmount: newCustomers.reduce((sum, c) => sum + c.amount, 0),
    retainedCount: retainedKeys.length,
    retainedAmount: retainedKeys.reduce(
      (sum, key) => sum + (current.get(key)?.amount || 0),
      0
    ),
  };
}

function findMissingPeriods(periodKeys) {
  if (periodKeys.length < 2) return [];
  const sorted = [...periodKeys].sort();
  const present = new Set(sorted);
  const [startYear, startMonth] = sorted[0].split("-").map(Number);
  const [endYear, endMonth] = sorted[sorted.length - 1].split("-").map(Number);
  const missing = [];
  let year = startYear;
  let month = startMonth;
  const totalMonths = (endYear - startYear) * 12 + (endMonth - startMonth);
  // Batasi iterasi agar aman dari data periode yang sangat panjang.
  for (let i = 0; i < Math.min(totalMonths, 1200); i += 1) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    if (year > endYear || (year === endYear && month >= endMonth)) break;
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (!present.has(key)) {
      missing.push({ periodKey: key, periodLabel: getPeriodLabel(key) });
    }
  }
  return missing;
}

function aggregateBy(entries, keyFn) {
  const map = new Map();
  for (const entry of entries) {
    const key = keyFn(entry) || "Tanpa Data";
    const current = map.get(key) || { name: key, count: 0, total: 0 };
    current.count += 1;
    current.total += toNumber(entry.amount);
    map.set(key, current);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

function normalizeCustomerMatchKey(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Melengkapi pelanggan hilang dengan nomor WhatsApp dari master Customer.
 * Pencocokan: username billing -> customerCode, lalu nama pelanggan
 * (diprioritaskan reseller yang sama). Hanya menambah field `phone`;
 * perhitungan comparison tidak diubah.
 */
async function enrichLostCustomersWithPhone(lostCustomers) {
  if (!lostCustomers?.length) return lostCustomers;

  const names = [...new Set(lostCustomers.map((c) => c.customerName).filter(Boolean))];
  const codes = [...new Set(lostCustomers.map((c) => c.username).filter(Boolean))];
  if (names.length === 0 && codes.length === 0) {
    return lostCustomers.map((customer) => ({ ...customer, phone: null }));
  }

  const matchedCustomers = await prisma.customer.findMany({
    where: {
      OR: [
        ...(names.length ? [{ name: { in: names, mode: "insensitive" } }] : []),
        ...(codes.length ? [{ customerCode: { in: codes, mode: "insensitive" } }] : []),
      ],
    },
    select: { id: true, name: true, phone: true, customerCode: true, resellerId: true },
    orderBy: { name: "asc" },
  });

  const byCode = new Map();
  const byName = new Map();
  for (const customer of matchedCustomers) {
    const codeKey = normalizeCustomerMatchKey(customer.customerCode);
    if (codeKey && !byCode.has(codeKey)) byCode.set(codeKey, customer);
    const nameKey = normalizeCustomerMatchKey(customer.name);
    const existing = byName.get(nameKey) || [];
    existing.push(customer);
    byName.set(nameKey, existing);
  }

  return lostCustomers.map((customer) => {
    let match = byCode.get(normalizeCustomerMatchKey(customer.username)) || null;

    if (!match) {
      const candidates = byName.get(normalizeCustomerMatchKey(customer.customerName)) || [];
      if (candidates.length === 1) {
        match = candidates[0];
      } else if (candidates.length > 1) {
        match =
          candidates.find(
            (candidate) => customer.resellerId && candidate.resellerId === customer.resellerId
          ) ||
          candidates.find((candidate) => candidate.phone) ||
          candidates[0];
      }
    }

    return {
      ...customer,
      phone: match?.phone?.trim() ? match.phone.trim() : null,
    };
  });
}

export async function getRevenueReport({ periodKey } = {}) {
  const normalizedPeriod = isValidPeriodKey(periodKey) ? periodKey : null;

  const imports = await prisma.revenueImport.findMany({
    select: {
      id: true,
      periodKey: true,
      fileName: true,
      totalAmount: true,
      entryCount: true,
      duplicateCount: true,
      errorCount: true,
      skippedCount: true,
      uploadedBy: { select: { name: true } },
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { periodKey: "desc" },
  });

  const trend = [...imports]
    .reverse()
    .map((item) => ({
      periodKey: item.periodKey,
      periodLabel: getPeriodLabel(item.periodKey),
      totalAmount: toNumber(item.totalAmount),
      entryCount: item.entryCount,
    }));

  const periodOptions = imports.map((item) => ({
    value: item.periodKey,
    label: getPeriodLabel(item.periodKey),
  }));

  const selectedPeriod =
    normalizedPeriod && imports.some((item) => item.periodKey === normalizedPeriod)
      ? normalizedPeriod
      : imports[0]?.periodKey || null;

  const base = {
    periodKey: selectedPeriod,
    periodLabel: selectedPeriod ? getPeriodLabel(selectedPeriod) : null,
    periodOptions,
    trend,
    hasData: false,
    import: null,
    summary: {
      totalAmount: 0,
      entryCount: 0,
      averageAmount: 0,
      duplicateCount: 0,
      errorCount: 0,
      skippedCount: 0,
      resellerCount: 0,
    },
    comparison: null,
    byReseller: [],
    byPackage: [],
    byArea: [],
    entries: [],
    missingPeriods: findMissingPeriods(imports.map((item) => item.periodKey)),
    customerComparison: null,
    duplicateUsernames: [],
    unknownResellers: [],
  };

  if (!selectedPeriod) return base;

  const record = imports.find((item) => item.periodKey === selectedPeriod);
  const entries = await prisma.revenueEntry.findMany({
    where: { importId: record.id },
    select: {
      rowNumber: true,
      customerName: true,
      username: true,
      resellerName: true,
      resellerId: true,
      packageName: true,
      areaCode: true,
      amount: true,
      isDuplicateUsername: true,
    },
  });

  const previous = trend
    .filter((item) => item.periodKey < selectedPeriod)
    .pop();

  let previousEntries = null;
  if (previous) {
    const prevRecord = imports.find((item) => item.periodKey === previous.periodKey);
    previousEntries = await prisma.revenueEntry.findMany({
      where: { importId: prevRecord.id },
      select: {
        customerName: true,
        username: true,
        resellerName: true,
        resellerId: true,
        packageName: true,
        areaCode: true,
        amount: true,
        isDuplicateUsername: true,
      },
    });
  }

  const total = entries.reduce((sum, entry) => sum + toNumber(entry.amount), 0);
  const withShare = (rows) =>
    rows.map((row) => ({
      ...row,
      share: total > 0 ? (row.total / total) * 100 : 0,
    }));
  const byReseller = withShare(
    addDelta(
      aggregateBy(entries, (entry) => entry.resellerName),
      previousEntries
        ? aggregateBy(previousEntries, (entry) => entry.resellerName)
        : null
    )
  );
  const byPackage = withShare(
    addDelta(
      aggregateBy(entries, (entry) => entry.packageName),
      previousEntries
        ? aggregateBy(previousEntries, (entry) => entry.packageName)
        : null
    )
  );
  const byArea = withShare(
    addDelta(
      aggregateBy(entries, (entry) => entry.areaCode),
      previousEntries
        ? aggregateBy(previousEntries, (entry) => entry.areaCode)
        : null
    )
  );
  let customerComparison = null;
  if (previousEntries) {
    customerComparison = {
      previousPeriodKey: previous.periodKey,
      previousPeriodLabel: previous.periodLabel,
      ...compareRevenueCustomers(entries, previousEntries),
    };
    customerComparison.lostCustomers = await enrichLostCustomersWithPhone(
      customerComparison.lostCustomers
    );
  }

  return {
    ...base,
    hasData: true,
    import: {
      fileName: record.fileName,
      uploadedByName: record.uploadedBy?.name || "-",
      uploadedAt: record.updatedAt,
      skippedCount: record.skippedCount,
    },
    summary: {
      totalAmount: total,
      entryCount: entries.length,
      averageAmount: entries.length ? total / entries.length : 0,
      duplicateCount: record.duplicateCount,
      errorCount: record.errorCount,
      skippedCount: record.skippedCount,
      resellerCount: byReseller.length,
    },
    comparison: previous
      ? {
          periodKey: previous.periodKey,
          periodLabel: previous.periodLabel,
          totalAmount: previous.totalAmount,
          deltaAmount: total - previous.totalAmount,
          deltaPercent:
            previous.totalAmount > 0
              ? ((total - previous.totalAmount) / previous.totalAmount) * 100
              : null,
        }
      : null,
    byReseller,
    byPackage,
    byArea,
    entries: [...entries]
      .sort((a, b) => a.rowNumber - b.rowNumber)
      .map((entry) => ({
        rowNumber: entry.rowNumber,
        customerName: entry.customerName,
        username: entry.username || null,
        resellerName: entry.resellerName,
        packageName: entry.packageName || null,
        areaCode: entry.areaCode || null,
        amount: toNumber(entry.amount),
        isDuplicateUsername: Boolean(entry.isDuplicateUsername),
      })),
    customerComparison,
    duplicateUsernames: [
      ...new Set(
        entries
          .filter((entry) => entry.isDuplicateUsername)
          .map((entry) => entry.username)
          .filter(Boolean)
      ),
    ].sort(),
    unknownResellers: [...new Set(
      entries.filter((entry) => !entry.resellerId).map((entry) => entry.resellerName)
    )].sort(),
  };
}

export async function deleteRevenuePeriod({ actor, periodKey, meta }) {
  if (!isValidPeriodKey(periodKey)) {
    throw new ServiceError(400, "Periode tidak valid. Gunakan format YYYY-MM.");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.revenueImport.findUnique({
      where: { periodKey },
      select: {
        id: true,
        fileName: true,
        totalAmount: true,
        entryCount: true,
      },
    });

    if (!existing) {
      throw new ServiceError(
        404,
        `Data omset periode ${getPeriodLabel(periodKey)} tidak ditemukan.`
      );
    }

    const summary = {
      periodKey,
      periodLabel: getPeriodLabel(periodKey),
      fileName: existing.fileName,
      entryCount: existing.entryCount,
      totalAmount: Number(existing.totalAmount),
    };

    await tx.revenueImport.delete({ where: { id: existing.id } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "REVENUE_PERIOD_DELETED",
      entity: "RevenueImport",
      entityId: existing.id,
      oldData: summary,
      newData: null,
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return summary;
  });
}

export async function getRevenueEntriesForExport(periodKey) {
  const record = await prisma.revenueImport.findUnique({
    where: { periodKey },
    select: { id: true, fileName: true },
  });
  if (!record) return null;

  const entries = await prisma.revenueEntry.findMany({
    where: { importId: record.id },
    select: {
      rowNumber: true,
      customerName: true,
      username: true,
      resellerName: true,
      packageName: true,
      areaCode: true,
      amount: true,
      isDuplicateUsername: true,
    },
    orderBy: [{ resellerName: "asc" }, { rowNumber: "asc" }],
  });

  return entries;
}
