-- TicketMaterialReturn / Pengembalian Material dari Tiket
-- Material yang dikembalikan teknisi ke gudang kantor (mis. modem lama
-- hasil pergantian) dicatat per tiket, terhubung opsional ke pemakaian
-- material asal (sourceUsageId) dan ke transaksi stok masuknya.
-- Struktur tabel mengikuti database yang sudah ada; migration bersifat
-- idempotent sehingga aman untuk database baru maupun yang sudah memiliki
-- tabel TicketMaterialReturn.

CREATE TABLE IF NOT EXISTS "TicketMaterialReturn" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "toLocationId" UUID NOT NULL,
    "sourceUsageId" UUID,
    "quantity" DECIMAL(14,3) NOT NULL,
    "serialNumbers" JSONB,
    "conditionNotes" TEXT,
    "returnReason" TEXT,
    "idempotencyKey" TEXT,
    "inventoryTransactionId" UUID,
    "processedAt" TIMESTAMP(3),
    "processedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketMaterialReturn_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TicketMaterialReturn_idempotencyKey_key"
    ON "TicketMaterialReturn"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "TicketMaterialReturn_inventoryTransactionId_key"
    ON "TicketMaterialReturn"("inventoryTransactionId");
CREATE INDEX IF NOT EXISTS "TicketMaterialReturn_ticketId_idx"
    ON "TicketMaterialReturn"("ticketId");
CREATE INDEX IF NOT EXISTS "TicketMaterialReturn_itemId_idx"
    ON "TicketMaterialReturn"("itemId");
CREATE INDEX IF NOT EXISTS "TicketMaterialReturn_toLocationId_idx"
    ON "TicketMaterialReturn"("toLocationId");
CREATE INDEX IF NOT EXISTS "TicketMaterialReturn_sourceUsageId_idx"
    ON "TicketMaterialReturn"("sourceUsageId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketMaterialReturn_ticketId_fkey'
    ) THEN
        ALTER TABLE "TicketMaterialReturn"
            ADD CONSTRAINT "TicketMaterialReturn_ticketId_fkey"
            FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketMaterialReturn_itemId_fkey'
    ) THEN
        ALTER TABLE "TicketMaterialReturn"
            ADD CONSTRAINT "TicketMaterialReturn_itemId_fkey"
            FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketMaterialReturn_toLocationId_fkey'
    ) THEN
        ALTER TABLE "TicketMaterialReturn"
            ADD CONSTRAINT "TicketMaterialReturn_toLocationId_fkey"
            FOREIGN KEY ("toLocationId") REFERENCES "StockLocation"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketMaterialReturn_sourceUsageId_fkey'
    ) THEN
        ALTER TABLE "TicketMaterialReturn"
            ADD CONSTRAINT "TicketMaterialReturn_sourceUsageId_fkey"
            FOREIGN KEY ("sourceUsageId") REFERENCES "TicketMaterialUsage"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketMaterialReturn_inventoryTransactionId_fkey'
    ) THEN
        ALTER TABLE "TicketMaterialReturn"
            ADD CONSTRAINT "TicketMaterialReturn_inventoryTransactionId_fkey"
            FOREIGN KEY ("inventoryTransactionId") REFERENCES "InventoryTransaction"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketMaterialReturn_processedById_fkey'
    ) THEN
        ALTER TABLE "TicketMaterialReturn"
            ADD CONSTRAINT "TicketMaterialReturn_processedById_fkey"
            FOREIGN KEY ("processedById") REFERENCES "User"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
