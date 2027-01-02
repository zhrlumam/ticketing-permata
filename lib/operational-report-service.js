import { prisma } from "@/lib/prisma";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";
import { SERVICE_CATEGORY_LABELS } from "@/lib/service-item-constants";
import {
  getCurrentPeriodKey,
  getJakartaDateInputValue,
  getPeriodLabel,
  getPeriodRange,
  isValidPeriodKey,
} from "@/lib/ticket-period";

import {
  PEMELIHARAAN_JOB_TYPE_LABELS,
  PEMELIHARAAN_OBJECT_LABELS,
  PEMELIHARAAN_PRIORITY_LABELS,
} from "@/lib/ticket-constants";

const REPORT_TICKET_TYPES = [
  "INSTALASI",
  "LAPORAN_KHUSUS",
  "MAINTENANCE",
  "TERMINASI",
  "PEMELIHARAAN",
];

const UNASSIGNED_ID = "__unassigned__";
const UNASSIGNED_LABEL = "Tanpa Mitra";
const UNKNOWN_LABEL = "Tidak Terdaftar";
const INSTALASI_LAYANAN_ORDER = ["Instalasi Baru", "Migrasi", "Free"];
const CATEGORY_ORDER = ["RENDAH", "SEDANG", "TINGGI"];

export const REPORT_TICKET_TYPE_LABELS = {
  INSTALASI: "Instalasi Baru",
  LAPORAN_KHUSUS: "Laporan Khusus",
  MAINTENANCE: "Gangguan",
  PEMELIHARAAN: "Pemeliharaan",
  TERMINASI: "Terminasi",
};

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Jakarta",
});

export const SALES_FEE_SCHEDULE = [
  { speedMbps: 10, fee: 35000 },
  { speedMbps: 15, fee: 35000 },
  { speedMbps: 25, fee: 50000 },
  { speedMbps: 40, fee: 70000 },
  { speedMbps: 50, fee: 75000 },
  { speedMbps: 60, fee: 80000 },
  { speedMbps: 100, fee: 120000 },
  { speedMbps: 200, fee: 150000 },
];

const SALES_FEE_BY_SPEED = new Map(
  SALES_FEE_SCHEDULE.map((item) => [item.speedMbps, item.fee])
);

const PERCENT_FORMATTER = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function parseSpeedMbps(value) {
  const match = /(\d+)/.exec(String(value ?? ""));
  return match ? Number(match[1]) : null;
}

export function getSalesFeeForSpeed(speedMbps) {
  const raw =
    typeof speedMbps === "number" ? speedMbps : parseSpeedMbps(speedMbps);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return SALES_FEE_BY_SPEED.get(raw) ?? 0;
}

export function buildSalesFeeSchedule(packages = []) {
  return packages
    .map((pkg) => ({
      id: pkg.id ?? null,
      name: displayName(pkg.name),
      speedMbps: typeof pkg.speedMbps === "number" ? pkg.speedMbps : null,
      fee: toFeeNumber(pkg.salesFee),
    }))
    .filter((item) => item.fee !== null && item.fee > 0)
    .sort((a, b) => {
      const speedA =
        typeof a.speedMbps === "number" ? a.speedMbps : Number.MAX_SAFE_INTEGER;
      const speedB =
        typeof b.speedMbps === "number" ? b.speedMbps : Number.MAX_SAFE_INTEGER;
      if (speedA !== speedB) return speedA - speedB;
      return a.name.localeCompare(b.name, "id");
    });
}

function resolveTicketSpeedMbps(ticket) {
  if (typeof ticket.servicePackage?.speedMbps === "number") {
    return ticket.servicePackage.speedMbps;
  }
  return parseSpeedMbps(ticket.packageName);
}

function toFeeNumber(value) {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getSalesFeeForTicket(ticket) {
  const snapshotFee = toFeeNumber(ticket?.salesFeeSnapshot);
  if (snapshotFee !== null) return snapshotFee;

  const packageFee = toFeeNumber(ticket?.servicePackage?.salesFee);
  if (packageFee !== null) return packageFee;

  return getSalesFeeForSpeed(resolveTicketSpeedMbps(ticket || {}));
}

function normalizeKey(value) {
  return String(value ?? "").trim().toLowerCase();
}

function displayName(value, fallback = UNKNOWN_LABEL) {
  const trimmed = String(value ?? "").trim();
  return trimmed || fallback;
}

function percentageOf(part, total) {
  const value = total > 0 ? (part / total) * 100 : 0;
  return {
    percentage: value,
    percentageLabel: `${PERCENT_FORMATTER.format(value)}%`,
  };
}

function formatPackageSpeed(row) {
  if (typeof row.speedMbps === "number") return row.speedMbps;
  const match = /(\d+)/.exec(row.name);
  if (match) return Number(match[1]);
  return Number.MAX_SAFE_INTEGER;
}

function formatOdpOrder(name) {
  const match = /(\d+)/.exec(name);
  if (match) return Number(match[1]);
  return Number.MAX_SAFE_INTEGER;
}

function normalizeCategory(value) {
  const key = String(value ?? "").trim().toUpperCase();
  return CATEGORY_ORDER.includes(key) ? key : null;
}

function buildMasterItems(serviceItems, type) {
  const map = new Map();
  for (const item of serviceItems) {
    if (item.type !== type || item.isActive === false) continue;
    const key = normalizeKey(item.name);
    if (!map.has(key)) {
      map.set(key, {
        key,
        name: item.name,
        category: item.category || null,
        count: 0,
      });
    }
  }
  return map;
}

function ensureMasterItem(map, rawName) {
  const key = normalizeKey(rawName);
  if (!map.has(key)) {
    map.set(key, {
      key,
      name: displayName(rawName),
      category: null,
      count: 0,
    });
  }
  return map.get(key);
}

function sortInstalasiStatuses(rows) {
  return rows.sort((a, b) => {
    const indexA = INSTALASI_LAYANAN_ORDER.findIndex(
      (name) => normalizeKey(name) === normalizeKey(a.name)
    );
    const indexB = INSTALASI_LAYANAN_ORDER.findIndex(
      (name) => normalizeKey(name) === normalizeKey(b.name)
    );
    const orderA = indexA === -1 ? Number.MAX_SAFE_INTEGER : indexA;
    const orderB = indexB === -1 ? Number.MAX_SAFE_INTEGER : indexB;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, "id");
  });
}

function buildInstalasiSection({ tickets, serviceItems, packages, resellers, customersWithoutReseller }) {
  const instalasiTickets = tickets.filter((ticket) => ticket.type === "INSTALASI");
  const packageMap = new Map();

  for (const pkg of packages) {
    packageMap.set(normalizeKey(pkg.name), {
      key: normalizeKey(pkg.name),
      name: pkg.name,
      speedMbps: pkg.speedMbps ?? null,
      masterFee: toFeeNumber(pkg.salesFee),
      fees: new Set(),
      count: 0,
      totalFee: 0,
    });
  }

  for (const ticket of instalasiTickets) {
    const key = normalizeKey(ticket.packageName);
    if (!packageMap.has(key)) {
      packageMap.set(key, {
        key,
        name: displayName(ticket.packageName),
        speedMbps: null,
        masterFee: null,
        fees: new Set(),
        count: 0,
        totalFee: 0,
      });
    }
    const row = packageMap.get(key);
    if (row.speedMbps == null) {
      row.speedMbps = resolveTicketSpeedMbps(ticket);
    }
    const ticketFee = getSalesFeeForTicket(ticket);
    row.fees.add(ticketFee);
    row.count += 1;
    row.totalFee += ticketFee;
  }

  const packageRows = [...packageMap.values()]
    .sort((a, b) => {
      const speedA = formatPackageSpeed(a);
      const speedB = formatPackageSpeed(b);
      if (speedA !== speedB) return speedA - speedB;
      return a.name.localeCompare(b.name, "id");
    })
    .map((row) => {
      const fees = [...row.fees];
      const feeMixed = fees.length > 1;
      let fee = null;
      if (fees.length === 1) {
        fee = fees[0];
      } else if (fees.length === 0) {
        fee =
          row.masterFee !== null
            ? row.masterFee
            : getSalesFeeForSpeed(row.speedMbps);
      }
      return {
        name: row.name,
        speedMbps: row.speedMbps ?? null,
        count: row.count,
        fee,
        feeMixed,
        totalFee: row.totalFee,
      };
    });

  const packageTotalFee = packageRows.reduce(
    (sum, row) => sum + row.totalFee,
    0
  );

  const feeSchedule = buildSalesFeeSchedule(packages);

  const speedMap = new Map();
  const ensureSpeedRow = (speedMbps) => {
    const key = speedMbps == null ? "__unknown__" : String(speedMbps);
    if (!speedMap.has(key)) {
      speedMap.set(key, {
        key,
        speedMbps: speedMbps ?? null,
        masterFees: new Set(),
        fees: new Set(),
        count: 0,
        totalFee: 0,
      });
    }
    return speedMap.get(key);
  };
  for (const item of feeSchedule) {
    if (item.speedMbps == null) continue;
    ensureSpeedRow(item.speedMbps).masterFees.add(item.fee);
  }
  for (const ticket of instalasiTickets) {
    const row = ensureSpeedRow(resolveTicketSpeedMbps(ticket));
    const ticketFee = getSalesFeeForTicket(ticket);
    row.fees.add(ticketFee);
    row.count += 1;
    row.totalFee += ticketFee;
  }
  const speedRows = [...speedMap.values()]
    .sort((a, b) => {
      const speedA =
        typeof a.speedMbps === "number" ? a.speedMbps : Number.MAX_SAFE_INTEGER;
      const speedB =
        typeof b.speedMbps === "number" ? b.speedMbps : Number.MAX_SAFE_INTEGER;
      if (speedA !== speedB) return speedA - speedB;
      return a.key.localeCompare(b.key, "id");
    })
    .map((row) => {
      const fees =
        row.fees.size > 0 ? [...row.fees] : [...row.masterFees];
      const feeMixed = fees.length > 1;
      const fee = fees.length === 1 ? fees[0] : null;
      return {
        speedMbps: row.speedMbps,
        label:
          row.speedMbps == null
            ? UNKNOWN_LABEL
            : `${row.speedMbps} Mbps`,
        fee,
        feeMixed,
        count: row.count,
        totalFee: row.totalFee,
      };
    });
  const speedTotalFee = speedRows.reduce(
    (sum, row) => sum + row.totalFee,
    0
  );

  const statusMap = buildMasterItems(serviceItems, "INSTALASI");
  for (const ticket of instalasiTickets) {
    const raw = ticket.installation?.layanan;
    ensureMasterItem(statusMap, raw).count += 1;
  }
  const statusRows = sortInstalasiStatuses([...statusMap.values()]).map((row) => ({
    name: row.name,
    count: row.count,
  }));

  const salesMap = new Map();
  for (const ticket of instalasiTickets) {
    const key = normalizeKey(ticket.salesName);
    if (!salesMap.has(key)) {
      salesMap.set(key, {
        key,
        name: displayName(ticket.salesName, "Tidak Diisi"),
        count: 0,
        totalMbps: 0,
        totalFee: 0,
      });
    }
    const row = salesMap.get(key);
    row.count += 1;
    row.totalMbps += resolveTicketSpeedMbps(ticket) ?? 0;
    row.totalFee += getSalesFeeForTicket(ticket);
  }
  const salesRows = [...salesMap.values()]
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name, "id");
    })
    .map((row) => ({
      name: row.name,
      count: row.count,
      totalMbps: row.totalMbps,
      totalFee: row.totalFee,
    }));

  const salesTotalFee = salesRows.reduce((sum, row) => sum + row.totalFee, 0);
  const salesTotalMbps = salesRows.reduce(
    (sum, row) => sum + row.totalMbps,
    0
  );

  const mitraMap = new Map();
  for (const reseller of resellers) {
    mitraMap.set(reseller.id, {
      id: reseller.id,
      name: reseller.name,
      customers: reseller._count?.customers ?? 0,
      instalasiBaru: 0,
      totalMbps: 0,
      totalFee: 0,
    });
  }

  let unassignedTickets = 0;
  for (const ticket of instalasiTickets) {
    const resellerId =
      ticket.installation?.resellerId ||
      ticket.customer?.resellerId ||
      UNASSIGNED_ID;

    if (resellerId === UNASSIGNED_ID) {
      unassignedTickets += 1;
    }

    if (!mitraMap.has(resellerId)) {
      mitraMap.set(resellerId, {
        id: resellerId,
        name: resellerId === UNASSIGNED_ID ? UNASSIGNED_LABEL : UNKNOWN_LABEL,
        customers: resellerId === UNASSIGNED_ID ? customersWithoutReseller : 0,
        instalasiBaru: 0,
        totalMbps: 0,
        totalFee: 0,
      });
    }

    const mitraRow = mitraMap.get(resellerId);
    mitraRow.totalMbps += resolveTicketSpeedMbps(ticket) ?? 0;
    mitraRow.totalFee += getSalesFeeForTicket(ticket);

    if (normalizeKey(ticket.installation?.layanan) === normalizeKey("Instalasi Baru")) {
      mitraRow.instalasiBaru += 1;
    }
  }

  if (unassignedTickets === 0 && customersWithoutReseller === 0) {
    mitraMap.delete(UNASSIGNED_ID);
  }

  const mitraRows = [...mitraMap.values()].map((row) => ({
    id: row.id,
    name: row.name,
    customers: row.customers,
    instalasiBaru: row.instalasiBaru,
    totalMbps: row.totalMbps,
    totalFee: row.totalFee,
    ...percentageOf(row.instalasiBaru, row.customers),
  }));

  const totalInstalasiBaru = mitraRows.reduce(
    (sum, row) => sum + row.instalasiBaru,
    0
  );
  const totalMbps = mitraRows.reduce((sum, row) => sum + row.totalMbps, 0);
  const totalFee = mitraRows.reduce((sum, row) => sum + row.totalFee, 0);
  const totalCustomers = mitraRows.reduce((sum, row) => sum + row.customers, 0);

  const packageColumns = packageRows.map((row) => ({
    key: normalizeKey(row.name),
    name: row.name,
    speedMbps: row.speedMbps,
  }));
  const matrixMap = new Map(
    mitraRows.map((row) => [
      row.id,
      {
        id: row.id,
        name: row.name,
        counts: {},
        fees: {},
        total: 0,
        totalFee: 0,
      },
    ])
  );
  for (const ticket of instalasiTickets) {
    if (
      normalizeKey(ticket.installation?.layanan) !==
      normalizeKey("Instalasi Baru")
    ) {
      continue;
    }
    const resellerId =
      ticket.installation?.resellerId ||
      ticket.customer?.resellerId ||
      UNASSIGNED_ID;
    if (!matrixMap.has(resellerId)) {
      matrixMap.set(resellerId, {
        id: resellerId,
        name:
          resellerId === UNASSIGNED_ID ? UNASSIGNED_LABEL : UNKNOWN_LABEL,
        counts: {},
        fees: {},
        total: 0,
        totalFee: 0,
      });
    }
    const packageName = displayName(
      ticket.packageName || ticket.servicePackage?.name,
      UNKNOWN_LABEL
    );
    const packageKey = normalizeKey(packageName);
    if (!packageColumns.some((column) => column.key === packageKey)) {
      packageColumns.push({
        key: packageKey,
        name: packageName,
        speedMbps: resolveTicketSpeedMbps(ticket),
      });
    }
    const row = matrixMap.get(resellerId);
    const ticketFee = getSalesFeeForTicket(ticket);
    row.counts[packageKey] = (row.counts[packageKey] || 0) + 1;
    row.fees[packageKey] = (row.fees[packageKey] || 0) + ticketFee;
    row.total += 1;
    row.totalFee += ticketFee;
  }
  const mitraPackageRows = [...matrixMap.values()];
  const mitraPackageTotals = {
    counts: Object.fromEntries(
      packageColumns.map((column) => [
        column.key,
        mitraPackageRows.reduce(
          (sum, row) => sum + (row.counts[column.key] || 0),
          0
        ),
      ])
    ),
    fees: Object.fromEntries(
      packageColumns.map((column) => [
        column.key,
        mitraPackageRows.reduce(
          (sum, row) => sum + (row.fees?.[column.key] || 0),
          0
        ),
      ])
    ),
    total: mitraPackageRows.reduce((sum, row) => sum + row.total, 0),
    totalFee: mitraPackageRows.reduce(
      (sum, row) => sum + (row.totalFee || 0),
      0
    ),
  };

  return {
    packages: packageRows,
    packageTotal: instalasiTickets.length,
    packageTotalFee,
    statuses: statusRows,
    statusTotal: instalasiTickets.length,
    sales: salesRows,
    salesTotal: instalasiTickets.length,
    salesTotalMbps,
    salesTotalFee,
    speeds: speedRows,
    speedTotal: instalasiTickets.length,
    speedTotalFee,
    feeSchedule,
    mitra: mitraRows,
    mitraTotal: {
      instalasiBaru: totalInstalasiBaru,
      totalMbps,
      totalFee,
      customers: totalCustomers,
      ...percentageOf(totalInstalasiBaru, totalCustomers),
    },
    mitraPackages: {
      columns: packageColumns,
      rows: mitraPackageRows,
      totals: mitraPackageTotals,
    },
    totalTickets: instalasiTickets.length,
  };
}

function buildLaporanKhususSection({ tickets, serviceItems, resellers }) {
  const lkTickets = tickets.filter((ticket) => ticket.type === "LAPORAN_KHUSUS");
  const typeMap = buildMasterItems(serviceItems, "LAPORAN_KHUSUS");

  for (const ticket of lkTickets) {
    const raw =
      ticket.specialReport?.serviceItem?.name || ticket.specialReport?.layanan;
    ensureMasterItem(typeMap, raw).count += 1;
  }

  const types = [...typeMap.values()].map((row) => ({
    name: row.name,
    count: row.count,
  }));

  const mitraMap = new Map();
  for (const reseller of resellers) {
    mitraMap.set(reseller.id, {
      id: reseller.id,
      name: reseller.name,
      total: 0,
      counts: Object.fromEntries(types.map((type) => [type.name, 0])),
    });
  }

  let hasUnassigned = false;
  for (const ticket of lkTickets) {
    const resellerId = ticket.customer?.resellerId || UNASSIGNED_ID;
    if (resellerId === UNASSIGNED_ID) hasUnassigned = true;
    if (!mitraMap.has(resellerId)) {
      mitraMap.set(resellerId, {
        id: resellerId,
        name: resellerId === UNASSIGNED_ID ? UNASSIGNED_LABEL : UNKNOWN_LABEL,
        total: 0,
        counts: Object.fromEntries(types.map((type) => [type.name, 0])),
      });
    }

    const row = mitraMap.get(resellerId);
    const raw =
      ticket.specialReport?.serviceItem?.name || ticket.specialReport?.layanan;
    const type = typeMap.get(normalizeKey(raw)) || typeMap.get("");
    row.total += 1;
    if (type) {
      row.counts[type.name] = (row.counts[type.name] || 0) + 1;
    }
  }

  if (!hasUnassigned && mitraMap.has(UNASSIGNED_ID)) {
    mitraMap.delete(UNASSIGNED_ID);
  }

  const mitra = [...mitraMap.values()];
  const mitraTotal = {
    total: lkTickets.length,
    counts: Object.fromEntries(
      types.map((type) => [
        type.name,
        mitra.reduce((sum, row) => sum + (row.counts[type.name] || 0), 0),
      ])
    ),
  };

  return {
    types,
    total: lkTickets.length,
    mitra,
    mitraTotal,
    totalTickets: lkTickets.length,
  };
}

function buildGangguanSection({ tickets, serviceItems, resellers, customersWithoutReseller }) {
  const maintenanceTickets = tickets.filter(
    (ticket) => ticket.type === "MAINTENANCE"
  );
  const typeMap = buildMasterItems(serviceItems, "MAINTENANCE");

  const hasUnassigned = maintenanceTickets.some(
    (ticket) => !ticket.customer?.resellerId
  );

  const mitraColumns = resellers.map((reseller) => ({
    id: reseller.id,
    name: reseller.name,
  }));
  if (hasUnassigned) {
    mitraColumns.push({ id: UNASSIGNED_ID, name: UNASSIGNED_LABEL });
  }

  const categoryCounts = new Map(CATEGORY_ORDER.map((key) => [key, 0]));
  let uncategorizedCount = 0;

  for (const ticket of maintenanceTickets) {
    const raw =
      ticket.maintenance?.jenisGangguan || ticket.maintenance?.kendala;
    const item = ensureMasterItem(typeMap, raw);
    item.count += 1;

    const resellerId = ticket.customer?.resellerId || UNASSIGNED_ID;
    item.byMitra = item.byMitra || {};
    item.byMitra[resellerId] = (item.byMitra[resellerId] || 0) + 1;

    const category =
      item.category || normalizeCategory(ticket.maintenance?.kategoriGangguan);
    if (category) {
      categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
    } else {
      uncategorizedCount += 1;
    }
  }

  const types = [...typeMap.values()].map((row) => ({
    name: row.name,
    count: row.count,
    byMitra: mitraColumns.map(
      (column) => row.byMitra?.[column.id] || 0
    ),
  }));

  const mitra = resellers.map((reseller) => {
    const count = maintenanceTickets.filter(
      (ticket) => ticket.customer?.resellerId === reseller.id
    ).length;
    const customers = reseller._count?.customers ?? 0;
    return {
      id: reseller.id,
      name: reseller.name,
      gangguan: count,
      customers,
      ...percentageOf(count, customers),
    };
  });

  if (hasUnassigned) {
    const count = maintenanceTickets.filter(
      (ticket) => !ticket.customer?.resellerId
    ).length;
    mitra.push({
      id: UNASSIGNED_ID,
      name: UNASSIGNED_LABEL,
      gangguan: count,
      customers: customersWithoutReseller,
      ...percentageOf(count, customersWithoutReseller),
    });
  }

  const totalCustomers = mitra.reduce((sum, row) => sum + row.customers, 0);

  const categories = CATEGORY_ORDER.map((key) => ({
    key,
    name: SERVICE_CATEGORY_LABELS[key] || key,
    count: categoryCounts.get(key) || 0,
  }));
  if (uncategorizedCount > 0) {
    categories.push({
      key: "UNKNOWN",
      name: "Tanpa Kategori",
      count: uncategorizedCount,
    });
  }

  return {
    types,
    mitraColumns,
    total: maintenanceTickets.length,
    mitra,
    mitraTotal: {
      gangguan: maintenanceTickets.length,
      customers: totalCustomers,
      ...percentageOf(maintenanceTickets.length, totalCustomers),
    },
    categories,
    categoryTotal: maintenanceTickets.length,
    totalTickets: maintenanceTickets.length,
  };
}

function buildTerminasiSection({ tickets, odpTypes }) {
  const terminasiTickets = tickets.filter(
    (ticket) => ticket.type === "TERMINASI"
  );

  const odpMap = new Map();
  for (const odpType of odpTypes) {
    odpMap.set(normalizeKey(odpType.name), {
      key: normalizeKey(odpType.name),
      name: odpType.name,
      count: 0,
    });
  }

  for (const ticket of terminasiTickets) {
    const raw = ticket.termination?.odpType;
    const key = normalizeKey(raw);
    if (!odpMap.has(key)) {
      const unknownKey = "__unknown__";
      if (!odpMap.has(unknownKey)) {
        odpMap.set(unknownKey, {
          key: unknownKey,
          name: UNKNOWN_LABEL,
          count: 0,
        });
      }
      odpMap.get(unknownKey).count += 1;
    } else {
      odpMap.get(key).count += 1;
    }
  }

  const rows = [...odpMap.values()]
    .sort((a, b) => {
      const orderA = formatOdpOrder(a.name);
      const orderB = formatOdpOrder(b.name);
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name, "id");
    })
    .map((row) => ({ name: row.name, count: row.count }));

  return {
    odpTypes: rows,
    total: terminasiTickets.length,
    totalTickets: terminasiTickets.length,
  };
}

function countByLabel(items, getRawValue, labelMap) {
  const map = new Map();
  for (const item of items) {
    const raw = String(getRawValue(item) || "").trim();
    const key = raw || "__unknown__";
    if (!map.has(key)) {
      map.set(key, {
        key,
        name: raw ? labelMap?.[raw] || raw : UNKNOWN_LABEL,
        count: 0,
      });
    }
    map.get(key).count += 1;
  }
  return [...map.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.name.localeCompare(b.name, "id");
  });
}

function buildPemeliharaanSection({
  tickets,
  objectLabels = PEMELIHARAAN_OBJECT_LABELS,
}) {
  const pemeliharaanTickets = tickets.filter(
    (ticket) => ticket.type === "PEMELIHARAAN"
  );

  const byJobType = countByLabel(
    pemeliharaanTickets,
    (ticket) => ticket.pemeliharaan?.jenisPemeliharaan,
    PEMELIHARAAN_JOB_TYPE_LABELS
  );
  const byObject = countByLabel(
    pemeliharaanTickets,
    (ticket) => ticket.pemeliharaan?.objek,
    objectLabels
  );
  const byLocation = countByLabel(
    pemeliharaanTickets,
    (ticket) => ticket.pemeliharaan?.lokasi
  );
  const byPriority = countByLabel(
    pemeliharaanTickets,
    (ticket) => ticket.pemeliharaan?.prioritas || "NORMAL",
    PEMELIHARAAN_PRIORITY_LABELS
  );

  const rows = pemeliharaanTickets
    .map((ticket) => {
      const detail = ticket.pemeliharaan || {};
      const technicians = [
        ...new Set(
          (ticket.assignments || [])
            .filter((assignment) => assignment?.status !== "DIBATALKAN")
            .map((assignment) => assignment?.technician?.name)
            .filter(Boolean)
        ),
      ];
      return {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        ticketDate: ticket.ticketDate,
        lokasi: detail.lokasi || "-",
        alamatLengkap: detail.alamatLengkap || "-",
        objek: objectLabels[detail.objek] || detail.objek || "-",
        namaObjek: detail.namaObjek || "-",
        jenisPemeliharaan:
          PEMELIHARAAN_JOB_TYPE_LABELS[detail.jenisPemeliharaan] ||
          detail.jenisPemeliharaan ||
          "-",
        prioritas:
          PEMELIHARAAN_PRIORITY_LABELS[detail.prioritas || "NORMAL"] ||
          detail.prioritas ||
          "-",
        teknisi: technicians.length > 0 ? technicians.join(", ") : "-",
        status: ticket.status,
      };
    })
    .sort((a, b) => {
      const timeA = a.ticketDate ? new Date(a.ticketDate).getTime() : 0;
      const timeB = b.ticketDate ? new Date(b.ticketDate).getTime() : 0;
      return timeA - timeB;
    });

  return {
    byJobType,
    byObject,
    byLocation,
    byPriority,
    rows,
    total: pemeliharaanTickets.length,
    totalTickets: pemeliharaanTickets.length,
  };
}

function getPreviousPeriodKey(periodKey) {
  const [year, month] = periodKey.split("-").map(Number);
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

function buildPeriodTrendDays(periodKey) {
  const { start, end } = getPeriodRange(periodKey);
  const totalDays = Math.max(
    Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)),
    1
  );
  const days = [];
  for (let index = 0; index < totalDays; index += 1) {
    const date = new Date(start.getTime() + index * 24 * 60 * 60 * 1000);
    days.push({
      key: getJakartaDateInputValue(date),
      label: DAY_LABEL_FORMATTER.format(date),
      total: 0,
      byType: Object.fromEntries(
        REPORT_TICKET_TYPES.map((type) => [type, 0])
      ),
    });
  }
  return days;
}

function buildOverview({ periodKey, tickets, previousCounts }) {
  const typeCounts = Object.fromEntries(
    REPORT_TICKET_TYPES.map((type) => [type, 0])
  );
  const trendDays = buildPeriodTrendDays(periodKey);
  const dayMap = new Map(trendDays.map((day) => [day.key, day]));

  for (const ticket of tickets) {
    if (ticket.type in typeCounts) {
      typeCounts[ticket.type] += 1;
    }
    if (!ticket.ticketDate) continue;
    const dayKey = getJakartaDateInputValue(new Date(ticket.ticketDate));
    const day = dayMap.get(dayKey);
    if (!day) continue;
    day.total += 1;
    if (ticket.type in day.byType) {
      day.byType[ticket.type] += 1;
    }
  }

  const totalTickets = tickets.length;
  const typeBreakdown = REPORT_TICKET_TYPES.map((type) => {
    const count = typeCounts[type];
    const previousCount = previousCounts?.[type] ?? 0;
    const { percentage, percentageLabel } = percentageOf(count, totalTickets);
    const shareOfPrevious =
      previousCount > 0
        ? ((count - previousCount) / previousCount) * 100
        : count > 0
          ? 100
          : 0;
    return {
      key: type,
      label: REPORT_TICKET_TYPE_LABELS[type],
      count,
      previousCount,
      delta: count - previousCount,
      deltaPercentage: shareOfPrevious,
      ...{ percentage, percentageLabel },
    };
  });

  const previousTotalTickets = Object.values(previousCounts || {}).reduce(
    (sum, value) => sum + value,
    0
  );

  return {
    typeBreakdown,
    trend: trendDays,
    totalTickets,
    previousTotalTickets,
    deltaTotalTickets: totalTickets - previousTotalTickets,
  };
}

export async function getOperationalReport({ periodKey } = {}) {
  await carryOverUnfinishedTickets();

  const normalizedPeriod = isValidPeriodKey(periodKey)
    ? periodKey
    : getCurrentPeriodKey();
  const previousPeriodKey = getPreviousPeriodKey(normalizedPeriod);

  const [
    tickets,
    serviceItems,
    packages,
    resellers,
    customersWithoutReseller,
    odpTypes,
    previousTicketGroups,
    maintenanceObjects,
  ] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        periodKey: normalizedPeriod,
        status: "DONE",
        type: { in: REPORT_TICKET_TYPES },
      },
      select: {
        id: true,
        ticketNumber: true,
        ticketDate: true,
        status: true,
        type: true,
        packageName: true,
        salesName: true,
        salesFeeSnapshot: true,
        servicePackage: { select: { name: true, speedMbps: true, salesFee: true } },
        customer: { select: { resellerId: true } },
        installation: { select: { layanan: true, resellerId: true } },
        maintenance: {
          select: {
            kendala: true,
            jenisGangguan: true,
            kategoriGangguan: true,
          },
        },
        specialReport: {
          select: {
            layanan: true,
            serviceItem: { select: { name: true } },
          },
        },
        termination: { select: { odpType: true } },
        pemeliharaan: {
          select: {
            lokasi: true,
            alamatLengkap: true,
            objek: true,
            namaObjek: true,
            jenisPemeliharaan: true,
            prioritas: true,
          },
        },
        assignments: {
          where: { status: { not: "DIBATALKAN" } },
          select: { technician: { select: { name: true } } },
        },
      },
    }),
    prisma.serviceItem.findMany({
      where: {
        type: { in: ["INSTALASI", "LAPORAN_KHUSUS", "MAINTENANCE"] },
      },
      select: { type: true, name: true, category: true, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.servicePackage.findMany({
      where: { isActive: true },
      select: { id: true, name: true, speedMbps: true, salesFee: true },
    }),
    prisma.reseller.findMany({
      select: {
        id: true,
        name: true,
        _count: { select: { customers: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.customer.count({ where: { resellerId: null } }),
    prisma.odpType.findMany({
      where: { isActive: true },
      select: { name: true },
      orderBy: { name: "asc" },
    }),
    prisma.ticket.groupBy({
      by: ["type"],
      where: {
        periodKey: previousPeriodKey,
        status: "DONE",
        type: { in: REPORT_TICKET_TYPES },
      },
      _count: { _all: true },
    }),
    prisma.maintenanceObject.findMany({
      select: { code: true, name: true },
    }),
  ]);

  const objectLabels = { ...PEMELIHARAAN_OBJECT_LABELS };
  for (const object of maintenanceObjects) {
    if (object.code && object.name) {
      objectLabels[object.code] = object.name;
    }
  }

  const previousCounts = Object.fromEntries(
    previousTicketGroups.map((group) => [group.type, group._count?._all ?? 0])
  );

  const instalasi = buildInstalasiSection({
    tickets,
    serviceItems,
    packages,
    resellers,
    customersWithoutReseller,
  });
  const laporanKhusus = buildLaporanKhususSection({
    tickets,
    serviceItems,
    resellers,
  });
  const gangguan = buildGangguanSection({
    tickets,
    serviceItems,
    resellers,
    customersWithoutReseller,
  });
  const terminasi = buildTerminasiSection({ tickets, odpTypes });
  const pemeliharaan = buildPemeliharaanSection({ tickets, objectLabels });
  const overview = buildOverview({
    periodKey: normalizedPeriod,
    tickets,
    previousCounts,
  });

  return {
    periodKey: normalizedPeriod,
    periodLabel: getPeriodLabel(normalizedPeriod),
    status: "DONE",
    summary: {
      totalTickets: tickets.length,
      instalasiBaru: instalasi.mitraTotal.instalasiBaru,
      laporanKhusus: laporanKhusus.total,
      gangguan: gangguan.total,
      terminasi: terminasi.total,
      pemeliharaan: pemeliharaan.total,
      mitraCount: resellers.length,
      salesMbpsTotal: instalasi.salesTotalMbps,
      salesFeeTotal: instalasi.salesTotalFee,
    },
    overview: {
      ...overview,
      previousPeriodKey,
      previousPeriodLabel: getPeriodLabel(previousPeriodKey),
    },
    instalasi,
    laporanKhusus,
    gangguan,
    terminasi,
    pemeliharaan,
  };
}
