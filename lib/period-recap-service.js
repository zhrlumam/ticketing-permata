import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import { sendPushNotificationToUsers } from "@/lib/web-push-service";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";
import {
  PEMELIHARAAN_JOB_TYPE_LABELS,
  PEMELIHARAAN_OBJECT_LABELS,
  PEMELIHARAAN_PRIORITY_LABELS,
} from "@/lib/ticket-constants";
import {
  getCurrentPeriodKey,
  getJakartaDateInputValue,
  getJakartaDateParts,
  getPeriodRange,
  isValidPeriodKey,
  parseJakartaDateInput,
} from "@/lib/ticket-period";

export const RECAP_TYPES = {
  MAINTENANCE: "Maintenance",
  PEMELIHARAAN: "Pemeliharaan",
  INSTALASI: "Instalasi",
  LAPORAN_KHUSUS: "Laporan Khusus",
  TERMINASI: "Terminasi",
};

export const RECAP_STATUSES = [
  "BARU",
  "PROSES",
  "PENDING",
  "MENUNGGU_VERIFIKASI",
  "DITOLAK",
  "DONE",
  "DIBATALKAN",
];
export const RECAP_SENT_ACTION = "REKAP_PERIODE_DIKIRIM";

const MATERIAL_SOURCE_LABELS = {
  GUDANG_KANTOR: "MATERIAL KANTOR",
  RESELLER: "MATERIAL MITRA/RESELLER",
};

const MONTH_NAMES = [
  "JANUARI",
  "FEBRUARI",
  "MARET",
  "APRIL",
  "MEI",
  "JUNI",
  "JULI",
  "AGUSTUS",
  "SEPTEMBER",
  "OKTOBER",
  "NOVEMBER",
  "DESEMBER",
];

function pad2(value) {
  return String(value).padStart(2, "0");
}

export function canViewPeriodRecap(user) {
  if (!user) return false;
  return (
    hasPermission(user, PERMISSIONS.REPORTS_OPERATIONAL_VIEW) ||
    user.roleName === ROLES.HELPDESK
  );
}

export function isFinanceDirector(user) {
  return user?.roleName === ROLES.DIREKTUR_KEUANGAN;
}

/**
 * Data tiket live ("draft") hanya untuk menyiapkan rekap.
 * Direktur Keuangan tidak boleh melihat data live: baginya
 * yang tersedia hanya snapshot yang sudah disubmit Helpdesk.
 */
export function canViewLivePeriodRecap(user) {
  return canViewPeriodRecap(user) && !isFinanceDirector(user);
}

export function rangesOverlap(aFrom, aTo, bFrom, bTo) {
  return aFrom <= bTo && bFrom <= aTo;
}

export function canExportPeriodRecap(user) {
  return hasPermission(user, PERMISSIONS.REPORTS_OPERATIONAL_EXPORT);
}

export function canNotifyPeriodRecap(user) {
  if (!user) return false;
  return (
    user.roleName === ROLES.HELPDESK ||
    user.roleName === ROLES.SUPER_ADMIN
  );
}

export function formatRecapDate(value) {
  if (!value) return "";
  const { year, month, day } = getJakartaDateParts(new Date(value));
  return `${pad2(day)}-${pad2(month)}-${year}`;
}

export function formatQuantity(value) {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return "0";
  if (Number.isInteger(number)) return String(number);
  return String(number).replace(".", ",");
}

function cleanText(value) {
  const text = String(value ?? "").trim();
  return text || null;
}

function decimalText(value) {
  if (value === null || value === undefined) return null;
  return cleanText(typeof value === "object" && "toString" in value ? value.toString() : value);
}

export function normalizeRecapStatuses(value) {
  const raw = Array.isArray(value)
    ? value
    : String(value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
  const valid = raw.filter((item) => RECAP_STATUSES.includes(item));
  return valid.length > 0 ? [...new Set(valid)] : ["DONE"];
}

export function normalizeRecapParams(input = {}) {
  const periodKey = isValidPeriodKey(input.periodKey)
    ? input.periodKey
    : getCurrentPeriodKey();
  const type =
    input.type === "ALL"
      ? "ALL"
      : RECAP_TYPES[input.type]
        ? input.type
        : "MAINTENANCE";
  const statuses = normalizeRecapStatuses(input.statuses);
  const search = String(input.search || "").trim().slice(0, 100);
  const reseller = cleanText(input.reseller) || "";

  const range = getPeriodRange(periodKey);
  const periodStart = getJakartaDateInputValue(range.start);
  const periodEnd = getJakartaDateInputValue(
    new Date(range.end.getTime() - 1)
  );

  const fromDate = parseJakartaDateInput(input.dateFrom);
  const toDate = parseJakartaDateInput(input.dateTo);
  let dateFrom = fromDate ? input.dateFrom : periodStart;
  let dateTo = toDate ? input.dateTo : periodEnd;
  if (dateFrom > dateTo) {
    [dateFrom, dateTo] = [dateTo, dateFrom];
  }

  return { periodKey, type, statuses, search, reseller, dateFrom, dateTo, periodStart, periodEnd };
}

export function getPeriodRangeLabel(periodKey) {
  const { start, end } = getPeriodRange(periodKey);
  const s = getJakartaDateParts(start);
  const e = getJakartaDateParts(new Date(end.getTime() - 1));
  return `${s.day} ${MONTH_NAMES[s.month - 1]} - ${e.day} ${MONTH_NAMES[e.month - 1]} ${e.year}`;
}

function groupMaterials(ticket) {
  const groups = new Map();
  for (const usage of ticket.materialUsages || []) {
    const source = usage.source || "GUDANG_KANTOR";
    if (!groups.has(source)) groups.set(source, []);
    groups.get(source).push({
      name: cleanText(usage.materialName || usage.item?.name) || "Material",
      quantity: formatQuantity(usage.quantity),
      unit: cleanText(usage.unit || usage.item?.unit) || "",
      notes: cleanText(usage.notes),
      sourceName:
        cleanText(usage.resellerName) ||
        cleanText(usage.partnerName) ||
        (source === "GUDANG_KANTOR" ? "Gudang Kantor" : null),
    });
  }
  return [...groups.entries()].map(([source, items]) => ({
    source,
    label: MATERIAL_SOURCE_LABELS[source] || "MATERIAL",
    items,
  }));
}

export function normalizeTicketForRecap(
  ticket,
  objectLabels = PEMELIHARAAN_OBJECT_LABELS
) {
  const type = ticket.type;
  const recapDate = ticket.completedAt || ticket.ticketDate || ticket.updatedAt;
  const technicians = (ticket.assignments || [])
    .map((a) => cleanText(a.technician?.name))
    .filter(Boolean);

  const maintenance = ticket.maintenance || {};
  const pemeliharaan = ticket.pemeliharaan || {};
  const installation = ticket.installation || {};
  const special = ticket.specialReport || {};
  const termination = ticket.termination || {};

  let paket = null;
  if (type === "INSTALASI") {
    paket = cleanText(ticket.packageName);
  } else if (type === "LAPORAN_KHUSUS") {
    const from = cleanText(special.fromPackageName);
    const to = cleanText(special.toPackageName);
    paket =
      from && to && from !== to ? `${from} TO ${to}` : to || from || cleanText(ticket.packageName);
  }

  const returns = ticket.materialReturns || [];
  const dismantledReturn = returns[0] || null;

  const usageReseller = (ticket.materialUsages || []).find((u) => cleanText(u.resellerName));
  const resellerName =
    cleanText(installation.reseller?.name) ||
    cleanText(ticket.customer?.reseller?.name) ||
    cleanText(usageReseller?.resellerName);

  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    type,
    status: ticket.status,
    recapDate: recapDate ? new Date(recapDate).toISOString() : null,
    recapDateLabel: recapDate ? formatRecapDate(recapDate) : "",
    customerName: cleanText(ticket.customerName),
    resellerName: resellerName || null,
    resellerLabel: resellerName || "Tanpa Reseller",
    customerPhone: cleanText(ticket.customerPhone),
    customerAddress: cleanText(ticket.customerAddress),
    mapUrl:
      cleanText(installation.mapUrl) ||
      cleanText(special.mapUrl) ||
      cleanText(termination.mapUrl) ||
      cleanText(maintenance.mapUrl) ||
      cleanText(pemeliharaan.mapUrl),
    kendala: cleanText(maintenance.kendala),
    layanan:
      cleanText(special.layanan) ||
      cleanText(installation.layanan) ||
      cleanText(ticket.serviceItem?.name) ||
      cleanText(
        PEMELIHARAAN_JOB_TYPE_LABELS[pemeliharaan.jenisPemeliharaan] ||
          pemeliharaan.jenisPemeliharaan
      ),
    pemeliharaan: {
      lokasi: cleanText(pemeliharaan.lokasi),
      alamatLengkap: cleanText(pemeliharaan.alamatLengkap),
      objek:
        cleanText(
          objectLabels[pemeliharaan.objek] || pemeliharaan.objek
        ) || cleanText(pemeliharaan.objek),
      namaObjek: cleanText(pemeliharaan.namaObjek),
      keteranganObjek: cleanText(pemeliharaan.keteranganObjek),
      jenisPemeliharaan:
        cleanText(
          PEMELIHARAAN_JOB_TYPE_LABELS[pemeliharaan.jenisPemeliharaan] ||
            pemeliharaan.jenisPemeliharaan
        ),
      uraianPekerjaan: cleanText(pemeliharaan.uraianPekerjaan),
      kondisiAwal: cleanText(pemeliharaan.kondisiAwal),
      prioritas:
        cleanText(
          PEMELIHARAAN_PRIORITY_LABELS[pemeliharaan.prioritas] ||
            pemeliharaan.prioritas
        ) || null,
      keteranganTambahan: cleanText(pemeliharaan.keteranganTambahan),
      catatanHasil: cleanText(pemeliharaan.catatanHasil),
      longitude: decimalText(pemeliharaan.longitude),
      latitude: decimalText(pemeliharaan.latitude),
    },
    paket,
    salesName: cleanText(ticket.salesName),
    technicians,
    noc: cleanText(maintenance.noc) || cleanText(special.noc),
    cs: cleanText(maintenance.cs) || cleanText(special.cs),
    keterangan:
      cleanText(maintenance.keterangan) ||
      cleanText(installation.keterangan) ||
      cleanText(special.keterangan) ||
      cleanText(pemeliharaan.keteranganTambahan) ||
      cleanText(termination.keterangan) ||
      cleanText(ticket.generalNotes),
    longitude:
      decimalText(termination.longitude) ||
      decimalText(pemeliharaan.longitude) ||
      (ticket.completionLongitude != null ? String(ticket.completionLongitude) : null),
    latitude:
      decimalText(termination.latitude) ||
      decimalText(pemeliharaan.latitude) ||
      (ticket.completionLatitude != null ? String(ticket.completionLatitude) : null),
    snModemBaru: cleanText(maintenance.snModemBaru),
    snModemLama: cleanText(maintenance.snModemLama),
    dismantled:
      dismantledReturn
        ? {
            name: cleanText(dismantledReturn.item?.name) || "Modem",
            quantity: formatQuantity(dismantledReturn.quantity),
            unit: cleanText(dismantledReturn.item?.unit) || "",
            locationName: cleanText(dismantledReturn.toLocation?.name),
          }
        : null,
    materialGroups: groupMaterials(ticket),
  };
}

function line(label, value) {
  return value ? `${label}: ${value}` : null;
}

export function getEntryResellerLabel(entry) {
  if (!entry) return "Tanpa Reseller";
  if (entry.resellerLabel) return entry.resellerLabel;
  if (entry.resellerName) return entry.resellerName;
  for (const group of entry.materialGroups || []) {
    if (group.source !== "RESELLER") continue;
    const item = (group.items || []).find((i) => i.sourceName && i.sourceName !== "-");
    if (item) return item.sourceName;
  }
  return "Tanpa Reseller";
}

export function buildTicketRecapText(entry) {
  const lines = [`${entry.ticketNumber}.`];
  const push = (...values) => {
    for (const v of values) if (v) lines.push(v);
  };

  if (entry.type === "MAINTENANCE") {
    push(
      line("NAMA", entry.customerName),
      line("TLP", entry.customerPhone),
      line("ALAMAT", entry.customerAddress),
      line("KENDALA", entry.kendala),
      line("STATUS", entry.status),
      line("TGL", entry.recapDateLabel),
      line("TEKNISI", entry.technicians.join(", ")),
      line("NOC", entry.noc),
      line("CS", entry.cs),
      line("KETERANGAN", entry.keterangan)
    );
  } else if (entry.type === "INSTALASI") {
    push(
      line("NAMA", entry.customerName),
      line("ALAMAT", entry.customerAddress),
      line("MAP", entry.mapUrl),
      line("TLP", entry.customerPhone),
      line("PAKET", entry.paket),
      line("SALES", entry.salesName),
      line("TEKNISI", entry.technicians.join(", ")),
      line("PASANG", entry.recapDateLabel),
      line("STATUS", entry.status),
      line("TGL", entry.recapDateLabel),
      line("KETERANGAN", entry.keterangan)
    );
  } else if (entry.type === "LAPORAN_KHUSUS") {
    push(
      line("NAMA", entry.customerName),
      line("TLP", entry.customerPhone),
      line("ALAMAT", entry.customerAddress),
      line("MAP", entry.mapUrl),
      line("LAYANAN", entry.layanan),
      line("PAKET", entry.paket),
      line("STATUS", entry.status),
      line("TGL", entry.recapDateLabel),
      line("TEKNISI", entry.technicians.join(", ")),
      line("NOC", entry.noc),
      line("CS", entry.cs),
      line("KETERANGAN", entry.keterangan)
    );
  } else if (entry.type === "TERMINASI") {
    push(
      line("NAMA", entry.customerName),
      line("ALAMAT", entry.customerAddress),
      line("MAP", entry.mapUrl),
      line("LONG", entry.longitude),
      line("LAT", entry.latitude),
      line("TEKNISI", entry.technicians.join(", ")),
      line("STATUS", entry.status),
      line("TGL", entry.recapDateLabel),
      line("KETERANGAN", entry.keterangan)
    );
  } else if (entry.type === "PEMELIHARAAN") {
    const p = entry.pemeliharaan || {};
    push(
      line("LOKASI / AREA", p.lokasi),
      line("ALAMAT", p.alamatLengkap),
      line("OBJEK", p.objek),
      line("NAMA / ID OBJEK", p.namaObjek),
      line("JENIS PEMELIHARAAN", p.jenisPemeliharaan),
      line("URAIAN PEKERJAAN", p.uraianPekerjaan),
      line("KONDISI AWAL", p.kondisiAwal),
      line("PRIORITAS", p.prioritas),
      line("TEKNISI", entry.technicians.join(", ")),
      line("STATUS", entry.status),
      line("TGL", entry.recapDateLabel),
      line("LONG", p.longitude),
      line("LAT", p.latitude),
      line("CATATAN HASIL", p.catatanHasil),
      line("KETERANGAN", entry.keterangan)
    );
  } else {
    push(line("NAMA", entry.customerName), line("STATUS", entry.status), line("TGL", entry.recapDateLabel));
  }

  for (const group of entry.materialGroups) {
    lines.push(`${group.label}:`);
    for (const item of group.items) {
      lines.push(`${item.name} : ${item.quantity}${item.unit ? ` ${item.unit.toUpperCase()}` : ""}`);
    }
  }

  if (entry.type === "MAINTENANCE") {
    push(line("SN BARU", entry.snModemBaru));
    if (entry.dismantled) {
      lines.push(
        `MODEM LAMA: ${entry.dismantled.name} (DISMANTLE) : ${entry.dismantled.quantity}${entry.dismantled.unit ? ` ${entry.dismantled.unit.toUpperCase()}` : ""}`
      );
    }
    push(line("SN LAMA", entry.snModemLama));
  }

  return lines.join("\n");
}

export function buildRecapText({ entries, type, periodKey, dateFrom, dateTo, counts, generatedAt = new Date() }) {
  const dayName = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    timeZone: "Asia/Jakarta",
  })
    .format(generatedAt)
    .toUpperCase();

  const header = [
    `REKAP ${type === "ALL" ? "SEMUA TIKET" : (RECAP_TYPES[type] || type).toUpperCase()} ${getPeriodRangeLabel(periodKey)}`,
    `${dayName} ${formatRecapDate(generatedAt)}`,
  ];
  if (dateFrom || dateTo) {
    header.push(
      `TIKET TANGGAL ${dateFrom ? formatRecapDate(parseJakartaDateInput(dateFrom)) : "-"} S/D ${dateTo ? formatRecapDate(parseJakartaDateInput(dateTo)) : "-"}`
    );
  }

  const blocks = entries.map(buildTicketRecapText);
  const footer = counts
    ? `\n\nRINGKASAN PERIODE: DONE ${counts.DONE || 0}, MENUNGGU_VERIFIKASI ${counts.MENUNGGU_VERIFIKASI || 0}, DITOLAK ${counts.DITOLAK || 0}, PROSES ${counts.PROSES || 0}, PENDING ${counts.PENDING || 0}, BARU ${counts.BARU || 0}${
        counts.DIBATALKAN > 0 ? `, DIBATALKAN ${counts.DIBATALKAN}` : ""
      }`
    : "";

  return [...header, "", ...blocks].join("\n") + footer;
}

function toFiniteQty(value) {
  const n = Number(String(value ?? 0).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Tampilan material untuk Direktur Keuangan:
 * - summaryPivot: total per material dipisah Kantor vs Reseller/Mitra
 * - rows: setiap pemakaian material tertaut ke tiketnya
 */
export function buildMaterialFinanceView(entries = []) {
  const rows = [];
  const pivot = new Map();

  function addPivot(name, unit, bucket, qty) {
    const key = `${name}|${unit}`;
    const row = pivot.get(key) || {
      materialName: name,
      unit,
      kantor: 0,
      reseller: 0,
      pengembalian: 0,
      totalTerpakai: 0,
    };
    row[bucket] += qty;
    if (bucket !== "pengembalian") row.totalTerpakai += qty;
    pivot.set(key, row);
  }

  for (const entry of entries) {
    for (const group of entry.materialGroups || []) {
      const isKantor = group.source === "GUDANG_KANTOR";
      for (const item of group.items || []) {
        const unit = (item.unit || "").toUpperCase();
        const qty = toFiniteQty(item.quantity);
        const isModem = /MODEM/i.test(item.name || "");
        rows.push({
          materialName: item.name,
          quantity: qty,
          quantityLabel: formatQuantity(qty),
          unit,
          source: group.source,
          sourceLabel: group.label,
          sourceName: item.sourceName || (isKantor ? "Gudang Kantor" : "-"),
          ticketNumber: entry.ticketNumber,
          ticketId: entry.id,
          customerName: entry.customerName || "-",
          recapDateLabel: entry.recapDateLabel || "",
          status: entry.status || "",
          notes: item.notes || (isModem ? entry.snModemBaru || "" : ""),
        });
        addPivot(item.name, unit, isKantor ? "kantor" : "reseller", qty);
      }
    }

    if (entry.dismantled) {
      const unit = (entry.dismantled.unit || "").toUpperCase();
      const qty = toFiniteQty(entry.dismantled.quantity);
      rows.push({
        materialName: entry.dismantled.name,
        quantity: qty,
        quantityLabel: formatQuantity(qty),
        unit,
        source: "PENGEMBALIAN",
        sourceLabel: "PENGEMBALIAN KE KANTOR",
        sourceName: entry.dismantled.locationName || "Gudang Kantor",
        ticketNumber: entry.ticketNumber,
        ticketId: entry.id,
        customerName: entry.customerName || "-",
        recapDateLabel: entry.recapDateLabel || "",
        status: entry.status || "",
        notes: entry.snModemLama ? `DISMANTLE - SN LAMA: ${entry.snModemLama}` : "DISMANTLE",
      });
      addPivot(entry.dismantled.name, unit, "pengembalian", qty);
    }
  }

  const summaryPivot = [...pivot.values()]
    .map((row) => ({
      ...row,
      kantorLabel: formatQuantity(row.kantor),
      resellerLabel: formatQuantity(row.reseller),
      pengembalianLabel: formatQuantity(row.pengembalian),
      totalLabel: formatQuantity(row.totalTerpakai),
    }))
    .sort((a, b) => a.materialName.localeCompare(b.materialName));

  return { summaryPivot, rows };
}

function summarizeMaterials(entries) {
  const map = new Map();
  for (const entry of entries) {
    for (const group of entry.materialGroups) {
      for (const item of group.items) {
        const key = `${group.label}|${item.name}|${item.unit.toUpperCase()}`;
        const existing = map.get(key) || {
          sourceLabel: group.label,
          name: item.name,
          unit: item.unit.toUpperCase(),
          quantity: 0,
        };
        existing.quantity += Number(item.quantity.replace(",", ".")) || 0;
        map.set(key, existing);
      }
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Urutkan entri rekap berdasarkan nomor tiket:
 * tiket berawalan M (Maintenance) tampil lebih dulu secara berurutan
 * (M1, M2, ...), lalu jenis tiket lain dikelompokkan menurut huruf awalnya
 * dan diurutkan secara numerik.
 */
export function compareRecapEntries(a, b) {
  const numberA = String(a.ticketNumber || "").trim();
  const numberB = String(b.ticketNumber || "").trim();
  const prefixA = (numberA.match(/^[A-Za-z]+/)?.[0] || "").toUpperCase();
  const prefixB = (numberB.match(/^[A-Za-z]+/)?.[0] || "").toUpperCase();
  const rankA = prefixA === "M" ? 0 : 1;
  const rankB = prefixB === "M" ? 0 : 1;
  if (rankA !== rankB) return rankA - rankB;
  if (rankA === 1 && prefixA !== prefixB) {
    return prefixA.localeCompare(prefixB, "id", { sensitivity: "base" });
  }
  const numA = Number.parseInt(numberA.replace(/\D/g, ""), 10);
  const numB = Number.parseInt(numberB.replace(/\D/g, ""), 10);
  const safeA = Number.isNaN(numA) ? Number.MAX_SAFE_INTEGER : numA;
  const safeB = Number.isNaN(numB) ? Number.MAX_SAFE_INTEGER : numB;
  if (safeA !== safeB) return safeA - safeB;
  return numberA.localeCompare(numberB, "id", { numeric: true, sensitivity: "base" });
}

export async function getPeriodRecap(input = {}) {
  await carryOverUnfinishedTickets();

  const params = normalizeRecapParams(input);

  const where = {
    periodKey: params.periodKey,
    status: { in: params.statuses },
  };
  if (params.type !== "ALL") where.type = params.type;
  if (params.search) {
    where.OR = [
      { customerName: { contains: params.search, mode: "insensitive" } },
      { customerPhone: { contains: params.search, mode: "insensitive" } },
      { ticketNumber: { contains: params.search, mode: "insensitive" } },
      {
        pemeliharaan: {
          is: {
            OR: [
              { namaObjek: { contains: params.search, mode: "insensitive" } },
              { lokasi: { contains: params.search, mode: "insensitive" } },
              { alamatLengkap: { contains: params.search, mode: "insensitive" } },
              { uraianPekerjaan: { contains: params.search, mode: "insensitive" } },
            ],
          },
        },
      },
    ];
  }

  const [tickets, maintenanceObjects] = await Promise.all([
    prisma.ticket.findMany({
      where,
      orderBy: [{ ticketNumber: "asc" }, { ticketDate: "asc" }],
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        status: true,
        customerName: true,
        customerPhone: true,
        customerAddress: true,
        salesName: true,
        packageName: true,
        ticketDate: true,
        completedAt: true,
        updatedAt: true,
        completionLatitude: true,
        completionLongitude: true,
        maintenance: {
          select: {
            kendala: true,
            mapUrl: true,
            noc: true,
            cs: true,
            keterangan: true,
            snModemBaru: true,
            snModemLama: true,
          },
        },
        pemeliharaan: {
          select: {
            lokasi: true,
            alamatLengkap: true,
            objek: true,
            namaObjek: true,
            keteranganObjek: true,
            jenisPemeliharaan: true,
            uraianPekerjaan: true,
            kondisiAwal: true,
            prioritas: true,
            keteranganTambahan: true,
            catatanHasil: true,
            longitude: true,
            latitude: true,
          },
        },
        customer: { select: { reseller: { select: { name: true } } } },
        installation: {
          select: {
            layanan: true,
            mapUrl: true,
            keterangan: true,
            reseller: { select: { name: true } },
          },
        },
        specialReport: {
          select: {
            layanan: true,
            mapUrl: true,
            noc: true,
            cs: true,
            keterangan: true,
            fromPackageName: true,
            toPackageName: true,
          },
        },
        termination: {
          select: { mapUrl: true, longitude: true, latitude: true, keterangan: true },
        },
        assignments: {
          where: { status: { not: "DIBATALKAN" } },
          orderBy: { assignedAt: "asc" },
          select: { technician: { select: { name: true } } },
        },
        materialUsages: {
          orderBy: { createdAt: "asc" },
          select: {
            source: true,
            materialName: true,
            unit: true,
            quantity: true,
            notes: true,
            partnerName: true,
            resellerName: true,
            item: { select: { name: true, unit: true } },
          },
        },
        materialReturns: {
          orderBy: { createdAt: "asc" },
          select: {
            quantity: true,
            item: { select: { name: true, unit: true } },
            toLocation: { select: { name: true } },
          },
        },
      },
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

  const entries = tickets
    .map((ticket) => {
      const entry = normalizeTicketForRecap(ticket, objectLabels);
      return { ...entry, text: buildTicketRecapText(entry) };
    })
    .filter((entry) => {
      const d = entry.recapDate ? getJakartaDateInputValue(new Date(entry.recapDate)) : "";
      const inRange = (!params.dateFrom || d >= params.dateFrom) && (!params.dateTo || d <= params.dateTo);
      const inReseller = !params.reseller || getEntryResellerLabel(entry) === params.reseller;
      return inRange && inReseller;
    })
    .sort(compareRecapEntries);

  const counts = {
    BARU: 0,
    PROSES: 0,
    PENDING: 0,
    MENUNGGU_VERIFIKASI: 0,
    DITOLAK: 0,
    DONE: 0,
    DIBATALKAN: 0,
  };
  for (const entry of entries) {
    if (entry.status in counts) {
      counts[entry.status] += 1;
    }
  }

  const text = buildRecapText({
    entries,
    type: params.type,
    periodKey: params.periodKey,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    counts,
  });

  return {
    ...params,
    periodLabel: getPeriodRangeLabel(params.periodKey),
    counts,
    entries,
    materialSummary: summarizeMaterials(entries),
    total: entries.length,
    text,
  };
}

function serializeSubmission(row, { withEntries = false } = {}) {
  if (!row) return null;
  const base = {
    id: row.id,
    periodKey: row.periodKey,
    type: row.type,
    dateFrom: row.dateFrom,
    dateTo: row.dateTo,
    statuses: Array.isArray(row.statuses) ? row.statuses : [],
    search: row.search || "",
    periodLabel: getPeriodRangeLabel(row.periodKey),
    total: row.total,
    counts: {
      BARU: 0,
      PROSES: 0,
      PENDING: 0,
      MENUNGGU_VERIFIKASI: 0,
      DITOLAK: 0,
      DONE: 0,
      DIBATALKAN: 0,
      ...(row.counts || {}),
    },
    materialSummary: Array.isArray(row.materialSummary) ? row.materialSummary : [],
    submittedById: row.submittedById || row.submittedBy?.id || null,
    submittedByName: row.submittedBy?.name || "-",
    submittedAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
    recipients: row.recipients || 0,
  };
  if (!withEntries) return base;
  return {
    ...base,
    entries: Array.isArray(row.entries) ? row.entries : [],
    text: row.text || "",
  };
}

export async function listPeriodRecapSubmissions({ periodKey, type } = {}) {
  const where = {};
  if (periodKey && periodKey !== "all" && isValidPeriodKey(periodKey)) {
    where.periodKey = periodKey;
  }
  if (type && type !== "ALL" && RECAP_TYPES[type]) {
    where.type = type;
  }
  const rows = await prisma.periodRecapSubmission.findMany({
    where,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      periodKey: true,
      type: true,
      dateFrom: true,
      dateTo: true,
      statuses: true,
      search: true,
      total: true,
      counts: true,
      materialSummary: true,
      recipients: true,
      createdAt: true,
      submittedById: true,
      submittedBy: { select: { name: true } },
    },
  });
  return rows.map((row) => serializeSubmission(row));
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPeriodRecapSubmission(id) {
  if (!id || !UUID_PATTERN.test(String(id))) return null;
  const row = await prisma.periodRecapSubmission.findUnique({
    where: { id },
    select: {
      id: true,
      periodKey: true,
      type: true,
      dateFrom: true,
      dateTo: true,
      statuses: true,
      search: true,
      total: true,
      counts: true,
      materialSummary: true,
      entries: true,
      text: true,
      recipients: true,
      createdAt: true,
      submittedById: true,
      submittedBy: { select: { name: true } },
    },
  });
  return serializeSubmission(row, { withEntries: true });
}

export async function getLastRecapSent({ periodKey, type }) {
  const params = normalizeRecapParams({ periodKey, type });
  const row = await prisma.periodRecapSubmission.findFirst({
    where: { periodKey: params.periodKey, type: params.type },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      dateFrom: true,
      dateTo: true,
      total: true,
      submittedById: true,
      submittedBy: { select: { name: true } },
    },
  });
  if (!row) return null;
  return {
    createdAt: row.createdAt.toISOString(),
    dateFrom: row.dateFrom,
    dateTo: row.dateTo,
    total: row.total,
    submittedByName: row.submittedBy?.name || "-",
  };
}

/**
 * Hapus snapshot rekap sepenuhnya diatur oleh permission
 * reports.recap.delete (diatur Super Admin lewat Role & Permission).
 * Default hanya Super Admin yang memilikinya; role lain hanya bisa
 * menghapus bila Super Admin memberikan izin tersebut ke rolenya.
 */
export function canDeleteRecapSubmissions(user) {
  if (!user) return false;
  return hasPermission(user, PERMISSIONS.REPORTS_RECAP_DELETE);
}

export function canDeletePeriodRecapSubmission(user, submission) {
  if (!user || !submission) return false;
  return canDeleteRecapSubmissions(user);
}

export async function deletePeriodRecapSubmission({ actor, submissionId, meta = {} }) {
  const existing = await prisma.periodRecapSubmission.findUnique({
    where: { id: submissionId },
    select: {
      id: true,
      periodKey: true,
      type: true,
      dateFrom: true,
      dateTo: true,
      total: true,
      submittedById: true,
      createdAt: true,
    },
  });
  if (!existing) {
    const error = new Error("Rekap yang disubmit tidak ditemukan.");
    error.status = 404;
    throw error;
  }
  if (!canDeletePeriodRecapSubmission(actor, existing)) {
    const error = new Error(
      "Anda tidak memiliki izin menghapus rekap ini. Izin reports.recap.delete diatur oleh Super Admin melalui Role & Permission."
    );
    error.status = 403;
    throw error;
  }

  await prisma.$transaction(async (tx) => {
    await tx.periodRecapSubmission.delete({ where: { id: submissionId } });
    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "REKAP_PERIODE_DIHAPUS",
        entity: "PeriodRecapSubmission",
        entityId: submissionId,
        oldData: {
          periodKey: existing.periodKey,
          type: existing.type,
          dateFrom: existing.dateFrom,
          dateTo: existing.dateTo,
          total: existing.total,
          submittedById: existing.submittedById,
          submittedAt: existing.createdAt.toISOString(),
        },
        ipAddress: meta.ipAddress || null,
        userAgent: meta.userAgent || null,
      },
    });
  });

  return { id: submissionId };
}

/**
 * Menyimpan snapshot rekap (isi tidak berubah setelah ini)
 * lalu mengirim notifikasi ke Direktur Keuangan.
 * Menolak rentang tanggal yang tumpang tindih dengan
 * pengiriman sebelumnya pada periode+jenis yang sama,
 * kecuali pemanggil mengonfirmasi (confirmOverlap).
 */
export async function submitPeriodRecap({ actor, recapInput, meta = {}, confirmOverlap = false }) {
  // Mode "Semua Jenis Tiket": satu snapshot per jenis yang berisi.
  if (recapInput?.type === "ALL") {
    const types = Object.keys(RECAP_TYPES);
    const previews = [];
    for (const type of types) {
      const preview = await getPeriodRecap({ ...recapInput, type });
      if (preview.total === 0) continue;
      const existing = await prisma.periodRecapSubmission.findMany({
        where: { periodKey: preview.periodKey, type },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { dateFrom: true, dateTo: true, createdAt: true },
      });
      const conflict = existing.find((row) =>
        rangesOverlap(preview.dateFrom, preview.dateTo, row.dateFrom, row.dateTo)
      );
      if (conflict && !confirmOverlap) {
        const error = new Error(
          `Jenis ${RECAP_TYPES[type]}: rentang tanggal ini tumpang tindih dengan rekap yang sudah disubmit ` +
            `(${conflict.dateFrom} s/d ${conflict.dateTo}, dikirim ${new Date(conflict.createdAt).toLocaleString("id-ID")}). ` +
            `Submit ulang akan membuat snapshot baru yang terpisah. Lanjutkan?`
        );
        error.status = 409;
        throw error;
      }
      previews.push(type);
    }
    if (previews.length === 0) {
      const error = new Error("Tidak ada tiket pada rentang tanggal ini untuk jenis apa pun.");
      error.status = 400;
      throw error;
    }
    const submissions = [];
    let recipients = 0;
    let total = 0;
    for (const type of previews) {
      const result = await submitPeriodRecap({
        actor,
        meta,
        confirmOverlap: true,
        recapInput: { ...recapInput, type },
      });
      submissions.push({ type, submissionId: result.submissionId, total: result.total });
      recipients = result.recipients;
      total += result.total;
    }
    return { submissions, recipients, total };
  }

  const recap = await getPeriodRecap(recapInput);

  const overlapping = await prisma.periodRecapSubmission.findMany({
    where: { periodKey: recap.periodKey, type: recap.type },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, dateFrom: true, dateTo: true, createdAt: true },
  });
  const conflict = overlapping.find((row) =>
    rangesOverlap(recap.dateFrom, recap.dateTo, row.dateFrom, row.dateTo)
  );
  if (conflict && !confirmOverlap) {
    const error = new Error(
      `Rentang tanggal ini tumpang tindih dengan rekap yang sudah disubmit ` +
        `(${conflict.dateFrom} s/d ${conflict.dateTo}, dikirim ${new Date(conflict.createdAt).toLocaleString("id-ID")}). ` +
        `Submit ulang akan membuat snapshot baru yang terpisah. Lanjutkan?`
    );
    error.status = 409;
    throw error;
  }

  const directors = await prisma.user.findMany({
    where: { isActive: true, role: { name: ROLES.DIREKTUR_KEUANGAN } },
    select: { id: true },
  });
  if (directors.length === 0) {
    const error = new Error("Belum ada pengguna aktif dengan role Direktur Keuangan.");
    error.status = 400;
    throw error;
  }

  const created = await prisma.$transaction(async (tx) => {
    const submission = await tx.periodRecapSubmission.create({
      data: {
        periodKey: recap.periodKey,
        type: recap.type,
        dateFrom: recap.dateFrom,
        dateTo: recap.dateTo,
        statuses: recap.statuses,
        search: recap.search || null,
        total: recap.total,
        counts: recap.counts,
        materialSummary: recap.materialSummary,
        entries: recap.entries,
        text: recap.text,
        recipients: directors.length,
        submittedById: actor.id,
      },
      select: { id: true },
    });

    const title = `Rekap ${RECAP_TYPES[recap.type]} ${recap.periodLabel}`;
    const message =
      `${title}\n` +
      `Tiket tanggal ${formatRecapDate(parseJakartaDateInput(recap.dateFrom))} s/d ${formatRecapDate(parseJakartaDateInput(recap.dateTo))}: ${recap.total} tiket ` +
      `(DONE ${recap.entries.filter((e) => e.status === "DONE").length}).\n` +
      `Disubmit oleh ${actor.name}. Buka Laporan > Rekap Periode untuk melihat snapshot rekap ini.`;

    await tx.notification.createMany({
      data: directors.map((d) => ({
        userId: d.id,
        title,
        message,
      })),
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: RECAP_SENT_ACTION,
        entity: "PeriodRecapSubmission",
        entityId: submission.id,
        newData: {
          submissionId: submission.id,
          periodKey: recap.periodKey,
          type: recap.type,
          dateFrom: recap.dateFrom,
          dateTo: recap.dateTo,
          statuses: recap.statuses,
          total: recap.total,
          recipients: directors.length,
        },
        ipAddress: meta.ipAddress || null,
        userAgent: meta.userAgent || null,
      },
    });

    return { submission, title, message };
  });

  sendPushNotificationToUsers({
    userIds: directors.map((d) => d.id),
    title: created.title,
    body: created.message.replace(/\n+/g, " "),
    url: "/dashboard/reports/recap",
    tag: `period-recap-${created.submission.id}`,
  }).catch(() => {});

  return {
    submissionId: created.submission.id,
    recipients: directors.length,
    total: recap.total,
  };
}
