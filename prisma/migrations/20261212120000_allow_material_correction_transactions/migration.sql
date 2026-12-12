-- AllowMultipleCorrectionTransactionsPerMaterialUsage
-- Satu baris material dapat memiliki lebih dari satu transaksi stok
-- (pemakaian awal + penyesuaian koreksi) untuk menjaga riwayat.

DROP INDEX IF EXISTS "InventoryTransaction_ticketUsageId_key";

CREATE INDEX "InventoryTransaction_ticketUsageId_idx"
  ON "InventoryTransaction"("ticketUsageId");
