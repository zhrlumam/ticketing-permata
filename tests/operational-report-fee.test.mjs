import assert from "node:assert/strict";
import test from "node:test";
import {
  SALES_FEE_SCHEDULE,
  buildSalesFeeSchedule,
  getSalesFeeForSpeed,
  getSalesFeeForTicket,
} from "@/lib/operational-report-service";

test("daftar fee sales sesuai ketentuan", () => {
  assert.deepEqual(
    SALES_FEE_SCHEDULE.map((item) => [item.speedMbps, item.fee]),
    [
      [10, 35000],
      [15, 35000],
      [25, 50000],
      [40, 70000],
      [50, 75000],
      [60, 80000],
      [100, 120000],
      [200, 150000],
    ]
  );
});

test("buildSalesFeeSchedule mengikuti master paket dan mengabaikan fee nol", () => {
  assert.deepEqual(
    buildSalesFeeSchedule([
      { id: "p3", name: "FREE", speedMbps: 8, salesFee: 0 },
      { id: "p2", name: "10 MBPS", speedMbps: 10, salesFee: "25000" },
      { id: "p1", name: "15 MBPS", speedMbps: 15, salesFee: 35000 },
    ]).map((item) => [item.name, item.fee]),
    [
      ["10 MBPS", 25000],
      ["15 MBPS", 35000],
    ]
  );
});

test("getSalesFeeForSpeed mengenali angka dan nama paket", () => {
  assert.equal(getSalesFeeForSpeed(15), 35000);
  assert.equal(getSalesFeeForSpeed(25), 50000);
  assert.equal(getSalesFeeForSpeed(40), 70000);
  assert.equal(getSalesFeeForSpeed(50), 75000);
  assert.equal(getSalesFeeForSpeed(60), 80000);
  assert.equal(getSalesFeeForSpeed(100), 120000);
  assert.equal(getSalesFeeForSpeed(200), 150000);
  assert.equal(getSalesFeeForSpeed("Paket 100 Mbps"), 120000);
  assert.equal(getSalesFeeForSpeed("30 Mbps"), 0);
  assert.equal(getSalesFeeForSpeed(null), 0);
});

test("getSalesFeeForTicket memprioritaskan snapshot tiket", () => {
  assert.equal(
    getSalesFeeForTicket({
      salesFeeSnapshot: 99000,
      servicePackage: { speedMbps: 100, salesFee: 120000 },
    }),
    99000
  );
  assert.equal(
    getSalesFeeForTicket({
      salesFeeSnapshot: 0,
      servicePackage: { speedMbps: 100, salesFee: 120000 },
    }),
    0
  );
  assert.equal(
    getSalesFeeForTicket({
      salesFeeSnapshot: null,
      servicePackage: { speedMbps: 100, salesFee: 88000 },
    }),
    88000
  );
});

test("getSalesFeeForTicket memprioritaskan kecepatan relasi paket", () => {
  assert.equal(
    getSalesFeeForTicket({
      packageName: "Paket 25 Mbps",
      servicePackage: { speedMbps: 100 },
    }),
    120000
  );
  assert.equal(
    getSalesFeeForTicket({
      packageName: "Paket 50 Mbps",
      servicePackage: null,
    }),
    75000
  );
  assert.equal(getSalesFeeForTicket({ packageName: null }), 0);
});
