import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";

export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_FILE_SIZE = 5 * 1024 * 1024;

const HEADER_KEYS = {
  no: "no",
  name: "name",
  profile: "profile",
  reseller: "reseller",
  whatsapp: "whatsapp",
  nik: "nik",
  area: "area",
  address: "address",
};

const REQUIRED_HEADERS = ["name", "profile", "reseller", "whatsapp", "area"];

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

function stripLeadingMark(value) {
  return String(value || "")
    .replace(/^[`'’]+/, "")
    .trim();
}

export function normalizeImportPhone(value) {
  return stripLeadingMark(value).replace(/\D/g, "");
}

export function normalizeImportNik(value) {
  return stripLeadingMark(value).replace(/\D/g, "");
}

export function normalizeImportAreaCode(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
}

export function normalizeImportProfile(value) {
  let normalized = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");

  normalized = normalized.replace(/^PAKET\s+/, "");
  normalized = normalized.replace(/(\d)\s*MBPS\b/, "$1 MBPS");

  return normalized;
}

export function normalizeCustomerName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export async function parseCustomerImportFile(buffer) {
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
    const labelMap = {
      name: "Name",
      profile: "Profile",
      reseller: "Reseller",
      whatsapp: "Whatsapp",
      area: "Area",
    };
    throw new ServiceError(
      400,
      `Kolom wajib tidak ditemukan: ${missingHeaders
        .map((key) => labelMap[key] || key)
        .join(", ")}.`
    );
  }

  const lastRow = Math.max(sheet.actualRowCount || 0, sheet.rowCount || 0);
  const rows = [];

  for (let rowNumber = 2; rowNumber <= lastRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const raw = {
      rowNumber,
      no: getCellText(row.getCell(headerColumns.no || 1)),
      name: getCellText(row.getCell(headerColumns.name)),
      profile: getCellText(row.getCell(headerColumns.profile)),
      reseller: getCellText(row.getCell(headerColumns.reseller)),
      whatsapp: getCellText(row.getCell(headerColumns.whatsapp)),
      nik: headerColumns.nik
        ? getCellText(row.getCell(headerColumns.nik))
        : "",
      area: getCellText(row.getCell(headerColumns.area)),
      address: headerColumns.address
        ? getCellText(row.getCell(headerColumns.address))
        : "",
    };

    const hasContent = [
      raw.name,
      raw.profile,
      raw.reseller,
      raw.whatsapp,
      raw.nik,
      raw.area,
      raw.address,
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

export async function analyzeCustomerImport({ db, rows }) {
  const [packages, customers, areas, resellers] = await Promise.all([
    db.servicePackage.findMany({
      select: { id: true, name: true, isActive: true },
    }),
    db.customer.findMany({
      select: { id: true, name: true },
    }),
    db.area.findMany({
      select: { id: true, code: true, name: true },
    }),
    db.reseller.findMany({
      select: {
        id: true,
        name: true,
        areas: { select: { areaId: true } },
      },
    }),
  ]);

  const packageMap = new Map();
  for (const pkg of packages) {
    packageMap.set(normalizeImportProfile(pkg.name), pkg);
  }

  const nameMap = new Map();
  for (const customer of customers) {
    const nameKey = normalizeCustomerName(customer.name);
    if (nameKey && !nameMap.has(nameKey)) {
      nameMap.set(nameKey, customer);
    }
  }

  const areaMap = new Map();
  for (const area of areas) {
    areaMap.set(area.code.toUpperCase(), area);
  }

  const resellerMap = new Map();
  for (const reseller of resellers) {
    resellerMap.set(reseller.name.toUpperCase(), reseller);
  }

  const seenNames = new Map();
  const newAreaCodes = new Set();
  const newResellerNames = new Map();
  const resultRows = [];
  const validRows = [];

  for (const raw of rows) {
    const errors = [];
    const skipReasons = [];
    const warnings = [];

    const name = raw.name.trim();
    const profileRaw = raw.profile.trim();
    const profile = normalizeImportProfile(profileRaw);
    const resellerName = raw.reseller.trim();
    const areaCode = normalizeImportAreaCode(raw.area);
    const phone = normalizeImportPhone(raw.whatsapp);
    const nik = normalizeImportNik(raw.nik);
    const address = raw.address.trim();

    if (!name) {
      errors.push("Nama pelanggan wajib diisi.");
    } else if (name.length < 2) {
      errors.push("Nama pelanggan minimal 2 karakter.");
    } else if (name.length > 150) {
      errors.push("Nama pelanggan maksimal 150 karakter.");
    }

    if (!profileRaw) {
      errors.push("Profile/paket wajib diisi.");
    }

    const pkg = profile ? packageMap.get(profile) : null;
    if (profileRaw && !pkg) {
      errors.push(
        `Paket "${profileRaw}" tidak ditemukan di master Paket Internet.`
      );
    } else if (pkg && !pkg.isActive) {
      warnings.push("Paket yang dipilih sedang nonaktif.");
    }

    if (!resellerName) {
      errors.push("Reseller wajib diisi.");
    } else if (resellerName.length > 150) {
      errors.push("Nama reseller maksimal 150 karakter.");
    }

    if (!areaCode) {
      errors.push("Area wajib diisi.");
    } else if (areaCode.length > 30) {
      errors.push("Kode area maksimal 30 karakter.");
    }

    if (phone && phone.length > 30) {
      errors.push("Nomor WhatsApp maksimal 30 karakter.");
    } else if (nik && nik.length > 50) {
      errors.push("NIK maksimal 50 karakter.");
    }

    if (address.length > 500) {
      errors.push("Alamat maksimal 500 karakter.");
    }

    if (errors.length === 0) {
      const nameKey = normalizeCustomerName(name);
      const existingByName = nameMap.get(nameKey);
      const duplicateRow = seenNames.get(nameKey);

      if (existingByName) {
        skipReasons.push(
          `Nama sudah terdaftar pada pelanggan "${existingByName.name}".`
        );
      } else if (duplicateRow) {
        skipReasons.push(
          `Nama duplikat dengan baris ${duplicateRow} pada file.`
        );
      } else {
        seenNames.set(nameKey, raw.rowNumber);
      }
    }

    const status =
      errors.length > 0 ? "ERROR" : skipReasons.length > 0 ? "SKIP" : "VALID";

    if (status === "VALID") {
      if (!areaMap.has(areaCode)) {
        newAreaCodes.add(areaCode);
      }
      const resellerKey = resellerName.toUpperCase();
      if (!resellerMap.has(resellerKey)) {
        newResellerNames.set(resellerKey, resellerName);
      }

      validRows.push({
        rowNumber: raw.rowNumber,
        name,
        phone: phone || null,
        nik: nik || null,
        address: address || null,
        areaCode,
        resellerName,
        packageId: pkg.id,
        packageName: pkg.name,
      });
    }

    resultRows.push({
      rowNumber: raw.rowNumber,
      name: name || null,
      profile: profileRaw || null,
      packageName: pkg?.name || null,
      areaCode: areaCode || null,
      resellerName: resellerName || null,
      phone: phone || null,
      nik: nik || null,
      address: address || null,
      status,
      messages: [...errors, ...skipReasons, ...warnings],
    });
  }

  const duplicates = resultRows.filter(
    (row) => row.status === "SKIP"
  ).length;

  const summary = {
    totalRows: resultRows.length,
    valid: validRows.length,
    skipped: duplicates,
    duplicates,
    errors: resultRows.filter((row) => row.status === "ERROR").length,
    newAreas: [...newAreaCodes].sort(),
    newResellers: [...newResellerNames.values()].sort(),
  };

  return {
    summary,
    rows: resultRows,
    validRows,
    context: { packageMap, areaMap, resellerMap },
  };
}

export async function importCustomersFromExcel({
  actor,
  buffer,
  fileName,
  meta,
}) {
  const parsed = await parseCustomerImportFile(buffer);

  return prisma.$transaction(
    async (tx) => {
      const analysis = await analyzeCustomerImport({
        db: tx,
        rows: parsed.rows,
      });

      const { summary, rows, validRows, context } = analysis;

      if (validRows.length === 0) {
        return {
          summary: {
            ...summary,
            imported: 0,
            createdAreas: 0,
            createdResellers: 0,
            createdAreaLinks: 0,
          },
          rows,
        };
      }

      const areaByCode = new Map(context.areaMap);
      for (const code of summary.newAreas) {
        const area = await tx.area.create({
          data: { code, name: code },
        });
        areaByCode.set(code, area);
      }

      const resellerByName = new Map(context.resellerMap);
      for (const name of summary.newResellers) {
        const reseller = await tx.reseller.create({
          data: { name },
        });
        resellerByName.set(name.toUpperCase(), { ...reseller, areas: [] });
      }

      const existingLinks = new Set();
      for (const reseller of context.resellerMap.values()) {
        for (const link of reseller.areas) {
          existingLinks.add(`${reseller.id}:${link.areaId}`);
        }
      }

      const newLinks = [];
      for (const row of validRows) {
        const reseller = resellerByName.get(row.resellerName.toUpperCase());
        const area = areaByCode.get(row.areaCode);
        const key = `${reseller.id}:${area.id}`;

        if (!existingLinks.has(key)) {
          existingLinks.add(key);
          newLinks.push({ resellerId: reseller.id, areaId: area.id });
        }
      }

      if (newLinks.length > 0) {
        await tx.resellerArea.createMany({
          data: newLinks,
          skipDuplicates: true,
        });
      }

      const customerData = validRows.map((row) => ({
        name: row.name,
        phone: row.phone,
        nik: row.nik,
        address: row.address,
        packageId: row.packageId,
        packageName: row.packageName,
        areaId: areaByCode.get(row.areaCode).id,
        resellerId: resellerByName.get(row.resellerName.toUpperCase()).id,
      }));

      const created = await tx.customer.createMany({ data: customerData });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "CUSTOMERS_IMPORTED",
        entity: "Customer",
        newData: {
          fileName,
          totalRows: summary.totalRows,
          imported: created.count,
          skipped: summary.skipped,
          errors: summary.errors,
          createdAreas: summary.newAreas,
          createdResellers: summary.newResellers,
          createdAreaLinks: newLinks.length,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      return {
        summary: {
          ...summary,
          imported: created.count,
          createdAreas: summary.newAreas.length,
          createdResellers: summary.newResellers.length,
          createdAreaLinks: newLinks.length,
        },
        rows,
      };
    },
    { timeout: 30000, maxWait: 10000 }
  );
}
