import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMaterialFinanceView,
  buildRecapText,
  getEntryResellerLabel,
  getPeriodRecap,
  getPeriodRecapSubmission,
  normalizeRecapParams,
  normalizeTicketForRecap,
  buildTicketRecapText,
  canDeletePeriodRecapSubmission,
  canViewLivePeriodRecap,
  isFinanceDirector,
  rangesOverlap,
} from "@/lib/period-recap-service";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

test("rekap maintenance: SN, dismantle, material kantor, field kosong disembunyikan", () => {
  const ticket = {
    id: "t1",
    ticketNumber: "M52",
    type: "MAINTENANCE",
    status: "DONE",
    customerName: "SDK - ANGKRINGAN SINDIKAT",
    customerPhone: "62851",
    customerAddress: "SEKRETARIAT",
    salesName: null,
    packageName: null,
    ticketDate: new Date("2026-12-12T02:00:00Z"),
    completedAt: new Date("2026-12-12T02:00:00Z"),
    updatedAt: new Date("2026-12-12T02:00:00Z"),
    maintenance: {
      kendala: "GANTI MODEM",
      mapUrl: null,
      noc: null,
      cs: null,
      keterangan: "MODEM ZTE DUAL BAND",
      snModemBaru: "ZTEGCFD43AB3",
      snModemLama: "ZRTEC4D926FF",
    },
    assignments: [
      { technician: { name: "MIFTA" } },
      { technician: { name: "GILANG" } },
    ],
    materialUsages: [
      { source: "GUDANG_KANTOR", materialName: "PATCHCORE", quantity: "1", unit: "PCS", item: null },
      { source: "GUDANG_KANTOR", materialName: "MODEM F670L DUAL BAND", quantity: "1", unit: "PCS", item: null },
    ],
    materialReturns: [
      { quantity: "1", item: { name: "MODEM F609 DUAL BAND", unit: "PCS" } },
    ],
  };
  const entry = normalizeTicketForRecap(ticket);
  const text = buildTicketRecapText(entry);
  assert.match(text, /^M52\./);
  assert.match(text, /KENDALA: GANTI MODEM/);
  assert.match(text, /TEKNISI: MIFTA, GILANG/);
  assert.match(text, /MATERIAL KANTOR:\nPATCHCORE : 1 PCS/);
  assert.match(text, /SN BARU: ZTEGCFD43AB3/);
  assert.match(text, /MODEM LAMA: MODEM F609 DUAL BAND \(DISMANTLE\) : 1 PCS/);
  assert.match(text, /SN LAMA: ZRTEC4D926FF/);
  assert.ok(!/^NOC:/m.test(text));
  assert.ok(!/NIK/.test(text));
});

test("rekap laporan khusus: paket upgrade FROM TO", () => {
  const ticket = {
    id: "t2",
    ticketNumber: "L17",
    type: "LAPORAN_KHUSUS",
    status: "DONE",
    customerName: "GLG - KUSWANTO",
    customerPhone: "62812",
    customerAddress: "GLUGU",
    packageName: "25 MBPS",
    ticketDate: new Date("2026-12-14T02:00:00Z"),
    completedAt: new Date("2026-12-14T02:00:00Z"),
    updatedAt: new Date("2026-12-14T02:00:00Z"),
    specialReport: {
      layanan: "UPGRADE",
      mapUrl: null,
      noc: "ROHAN",
      cs: null,
      keterangan: null,
      fromPackageName: "15 MBPS",
      toPackageName: "25 MBPS",
    },
    assignments: [],
    materialUsages: [],
    materialReturns: [],
  };
  const text = buildTicketRecapText(normalizeTicketForRecap(ticket));
  assert.match(text, /LAYANAN: UPGRADE/);
  assert.match(text, /PAKET: 15 MBPS TO 25 MBPS/);
  assert.match(text, /NOC: ROHAN/);
});

test("material keuangan: pivot Kantor vs Reseller tertaut ke tiket", () => {
  const entries = [
    {
      id: "t1",
      ticketNumber: "M52",
      customerName: "SDK - ANGKRINGAN SINDIKAT",
      recapDateLabel: "12-12-2026",
      status: "DONE",
      snModemBaru: "ZTE-NEW",
      snModemLama: "ZTE-OLD",
      materialGroups: [
        {
          source: "GUDANG_KANTOR",
          label: "MATERIAL KANTOR",
          items: [
            { name: "MODEM F670L", quantity: "1", unit: "PCS", sourceName: "Gudang Kantor" },
            { name: "PATCHCORE", quantity: "1", unit: "PCS", sourceName: "Gudang Kantor" },
          ],
        },
        {
          source: "RESELLER",
          label: "MATERIAL MITRA/RESELLER",
          items: [
            { name: "PATCHCORE", quantity: "2", unit: "PCS", sourceName: "MITRA GLUGU" },
          ],
        },
      ],
      dismantled: { name: "MODEM F609", quantity: "1", unit: "PCS", locationName: "Gudang Kantor" },
    },
  ];
  const view = buildMaterialFinanceView(entries);
  const patchcore = view.summaryPivot.find((r) => r.materialName === "PATCHCORE");
  assert.equal(patchcore.kantor, 1);
  assert.equal(patchcore.reseller, 2);
  assert.equal(patchcore.totalTerpakai, 3);
  const modem = view.summaryPivot.find((r) => r.materialName === "MODEM F609");
  assert.equal(modem.pengembalian, 1);
  assert.equal(modem.totalTerpakai, 0);
  const resellerRow = view.rows.find((r) => r.source === "RESELLER");
  assert.equal(resellerRow.ticketNumber, "M52");
  assert.equal(resellerRow.sourceName, "MITRA GLUGU");
  const modemBaruRow = view.rows.find((r) => r.materialName === "MODEM F670L");
  assert.equal(modemBaruRow.notes, "ZTE-NEW");
});

test("label reseller per tiket: dari pelanggan, fallback Tanpa Reseller", () => {
  const base = {
    id: "tx",
    ticketNumber: "M1",
    type: "MAINTENANCE",
    status: "DONE",
    customerName: "PELANGGAN",
    ticketDate: new Date("2026-12-12T02:00:00Z"),
    completedAt: new Date("2026-12-12T02:00:00Z"),
    updatedAt: new Date("2026-12-12T02:00:00Z"),
    customer: { reseller: { name: "RESELLER GLUGU" } },
    assignments: [],
    materialUsages: [],
    materialReturns: [],
  };
  const withReseller = normalizeTicketForRecap(base);
  assert.equal(withReseller.resellerName, "RESELLER GLUGU");
  assert.equal(withReseller.resellerLabel, "RESELLER GLUGU");
  assert.equal(getEntryResellerLabel(withReseller), "RESELLER GLUGU");

  const network = normalizeTicketForRecap({ ...base, id: "ty", ticketNumber: "M2", customer: null });
  assert.equal(network.resellerLabel, "Tanpa Reseller");
  assert.equal(getEntryResellerLabel(network), "Tanpa Reseller");
  assert.equal(
    getEntryResellerLabel({
      materialGroups: [
        { source: "RESELLER", items: [{ sourceName: "MITRA MODO" }] },
      ],
    }),
    "MITRA MODO"
  );
});

test("Direktur Keuangan tidak boleh melihat rekap live/draft", () => {
  const finance = {
    roleName: ROLES.DIREKTUR_KEUANGAN,
    permissions: [PERMISSIONS.REPORTS_OPERATIONAL_VIEW, PERMISSIONS.REPORTS_OPERATIONAL_EXPORT],
  };
  const helpdesk = {
    roleName: ROLES.HELPDESK,
    permissions: [PERMISSIONS.TICKETS_VIEW],
  };
  assert.equal(isFinanceDirector(finance), true);
  assert.equal(canViewLivePeriodRecap(finance), false);
  assert.equal(canViewLivePeriodRecap(helpdesk), true);
});

test("hak hapus snapshot: murni mengikuti reports.recap.delete yang diatur Super Admin", () => {
  const submission = { submittedById: "helpdesk-1" };
  const withDelete = { permissions: [PERMISSIONS.REPORTS_RECAP_DELETE] };
  assert.equal(
    canDeletePeriodRecapSubmission({ ...withDelete, roleName: ROLES.SUPER_ADMIN }, submission),
    true
  );
  assert.equal(
    canDeletePeriodRecapSubmission({ ...withDelete, roleName: ROLES.HELPDESK }, submission),
    true
  );
  // Bila Super Admin memberikan izin ini ke role Direktur Keuangan, tombol hapus muncul juga di sana.
  assert.equal(
    canDeletePeriodRecapSubmission(
      { ...withDelete, roleName: ROLES.DIREKTUR_KEUANGAN },
      submission
    ),
    true
  );
  assert.equal(
    canDeletePeriodRecapSubmission(
      { id: "b", roleName: ROLES.DIREKTUR_KEUANGAN, permissions: [] },
      submission
    ),
    false
  );
  assert.equal(
    canDeletePeriodRecapSubmission({ id: "helpdesk-1", roleName: ROLES.HELPDESK }, submission),
    false
  );
  assert.equal(
    canDeletePeriodRecapSubmission({ id: "c", roleName: ROLES.DIREKTUR_OPERASIONAL }, submission),
    false
  );
});

test("deteksi rentang tanggal tumpang tindih", () => {
  assert.equal(rangesOverlap("2026-12-12", "2026-12-15", "2026-12-15", "2026-12-18"), true);
  assert.equal(rangesOverlap("2026-12-12", "2026-12-15", "2026-12-16", "2026-12-18"), false);
  assert.equal(rangesOverlap("2026-12-12", "2026-12-15", "2026-12-01", "2026-12-11"), false);
});

test("submission tidak valid dari URL acak menghasilkan null (404), bukan error", async () => {
  assert.equal(await getPeriodRecapSubmission("bukan-uuid"), null);
  assert.equal(await getPeriodRecapSubmission("../../../etc/passwd"), null);
  assert.equal(
    await getPeriodRecapSubmission("00000000-0000-0000-0000-000000000000"),
    null
  );
  assert.equal(await getPeriodRecapSubmission(null), null);
});

test("mode Semua Jenis Tiket: parameter dan judul", () => {
  const params = normalizeRecapParams({ type: "ALL", periodKey: "2026-12" });
  assert.equal(params.type, "ALL");
  const text = buildRecapText({
    entries: [],
    type: "ALL",
    periodKey: "2026-12",
    dateFrom: "2026-11-20",
    dateTo: "2026-12-19",
    counts: { DONE: 0, PROSES: 0, BARU: 0 },
    generatedAt: new Date("2026-12-15T02:00:00Z"),
  });
  assert.match(text, /REKAP SEMUA TIKET 20 NOVEMBER - 19 DESEMBER 2026/);
});

test("mode Semua Jenis Tiket: getPeriodRecap menggabungkan semua jenis", async () => {
  const recap = await getPeriodRecap({
    type: "ALL",
    periodKey: "2026-12",
    statuses: ["DONE", "PROSES", "BARU"],
    dateFrom: "2026-11-20",
    dateTo: "2026-12-19",
  });
  assert.equal(recap.type, "ALL");
  assert.ok(Array.isArray(recap.entries));
  for (const entry of recap.entries) {
    assert.ok(
      ["MAINTENANCE", "INSTALASI", "LAPORAN_KHUSUS", "TERMINASI", "PEMELIHARAAN"].includes(
        entry.type
      )
    );
  }
});

test("judul rekap memakai rentang periode 20-19", () => {
  const text = buildRecapText({
    entries: [],
    type: "MAINTENANCE",
    periodKey: "2026-12",
    dateFrom: "2026-11-20",
    dateTo: "2026-12-15",
    counts: { DONE: 1, PROSES: 2, BARU: 3 },
    generatedAt: new Date("2026-12-15T02:00:00Z"),
  });
  assert.match(text, /REKAP MAINTENANCE 20 NOVEMBER - 19 DESEMBER 2026/);
  assert.match(text, /SELASA 15-12-2026/);
  assert.match(
    text,
    /RINGKASAN PERIODE: DONE 1, MENUNGGU_VERIFIKASI 0, DITOLAK 0, PROSES 2, PENDING 0, BARU 3/
  );
});
