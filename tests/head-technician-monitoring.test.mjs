import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMonitoringSummary,
  buildMonitoringWhere,
  getActivePicNames,
  getTicketAreaName,
  parseMonitoringFilters,
} from "../lib/head-technician-monitoring.js";

const TECH_ID = "11111111-1111-1111-1111-111111111111";
const AREA_ID = "22222222-2222-2222-2222-222222222222";

describe("filter monitoring Kepala Teknisi", () => {
  it("menerima status, teknisi, area, dan handover yang valid", () => {
    assert.deepEqual(
      parseMonitoringFilters({
        status: "proses",
        technicianId: TECH_ID,
        areaId: AREA_ID,
        handover: "1",
      }),
      {
        status: "PROSES",
        technicianId: TECH_ID,
        areaId: AREA_ID,
        handoverOnly: true,
      }
    );
  });

  it("mengabaikan nilai tidak valid menjadi semua", () => {
    assert.deepEqual(
      parseMonitoringFilters({
        status: "SELESAI",
        technicianId: "bukan-uuid",
        areaId: "1; DROP TABLE",
        handover: "0",
      }),
      { status: "all", technicianId: "all", areaId: "all", handoverOnly: false }
    );
    assert.deepEqual(parseMonitoringFilters({}), {
      status: "all",
      technicianId: "all",
      areaId: "all",
      handoverOnly: false,
    });
  });

  it("membangun where Prisma sesuai filter", () => {
    assert.deepEqual(buildMonitoringWhere({ status: "all" }), {});
    assert.deepEqual(
      buildMonitoringWhere({
        status: "BARU",
        technicianId: TECH_ID,
        areaId: AREA_ID,
        handoverOnly: true,
      }),
      {
        AND: [
          { status: "BARU" },
          {
            assignments: {
              some: {
                technicianId: TECH_ID,
                status: { not: "DIBATALKAN" },
              },
            },
          },
          {
            OR: [
              { installation: { is: { areaId: AREA_ID } } },
              { customer: { is: { areaId: AREA_ID } } },
            ],
          },
          { activities: { some: { action: "SERAH_TERIMA_TIKET" } } },
        ],
      }
    );
  });
});

describe("ringkasan monitoring Kepala Teknisi", () => {
  it("memetakan 6 indikator dari data aktual", () => {
    const summary = buildMonitoringSummary({
      ticketStats: { total: 10, baru: 3, proses: 4, done: 3 },
      handoverCount: 2,
      attention: {
        counts: {
          unassignedNew: 1,
          assignedNotTaken: 2,
          staleInProgress: 1,
          overloadedTechnicians: 5,
        },
      },
    });
    assert.deepEqual(summary, {
      total: 10,
      belumDikerjakan: 3,
      proses: 4,
      menungguVerifikasi: 0,
      done: 3,
      handover: 2,
      // overload teknisi tidak termasuk tiket terlambat/belum ditangani
      lateOrUnhandled: 4,
    });
  });

  it("aman bila data kosong", () => {
    assert.deepEqual(buildMonitoringSummary({}), {
      total: 0,
      belumDikerjakan: 0,
      proses: 0,
      menungguVerifikasi: 0,
      done: 0,
      handover: 0,
      lateOrUnhandled: 0,
    });
  });
});

describe("PIC dan area tiket", () => {
  it("hanya penugasan aktif yang menjadi PIC", () => {
    assert.deepEqual(
      getActivePicNames({
        assignments: [
          { status: "DIAMBIL", technician: { name: "Bima" } },
          { status: "DIBATALKAN", technician: { name: "Andi" } },
          { status: "DITUGASKAN", technician: { name: "Bima" } },
          { status: "SELESAI", technician: { name: "Citra" } },
        ],
      }),
      ["Bima"]
    );
  });

  it("area instalasi didahulukan atas area pelanggan", () => {
    assert.equal(
      getTicketAreaName({
        installation: { area: { name: "Area Instalasi" } },
        customer: { area: { name: "Area Pelanggan" } },
      }),
      "Area Instalasi"
    );
    assert.equal(getTicketAreaName({ customer: { area: { name: "X" } } }), "X");
    assert.equal(getTicketAreaName({}), null);
  });
});
