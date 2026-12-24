import assert from "node:assert/strict";
import test from "node:test";
import {
  SALES_FEE_SCHEDULE,
  getSalesFeeForSpeed,
  getSalesFeeForTicket,
} from "@/lib/operational-report-service";

test("daftar fee sales sesuai ketentuan", () => {
  assert.deepEqual(
    SALES_FEE_SCHEDULE.map((item) => [item.speedMbps, item.fee]),
    [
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
