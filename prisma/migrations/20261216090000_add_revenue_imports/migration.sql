-- RevenueImport / RevenueEntry / Menu Omset
-- Snapshot file Excel pelanggan yang membayar dari billing lama,
-- di-upload per periode operasional oleh Direktur Keuangan.
-- Idempotent: tabel dibuat hanya bila belum ada.

CREATE TABLE IF NOT EXISTS "RevenueImport" (
    "id" UUID NOT NULL,
    "periodKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "totalAmount" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "entryCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "uploadedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RevenueImport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RevenueImport_periodKey_key"
    ON "RevenueImport"("periodKey");

CREATE INDEX IF NOT EXISTS "RevenueImport_periodKey_idx"
    ON "RevenueImport"("periodKey");

CREATE INDEX IF NOT EXISTS "RevenueImport_uploadedById_idx"
    ON "RevenueImport"("uploadedById");

CREATE TABLE IF NOT EXISTS "RevenueEntry" (
    "id" UUID NOT NULL,
    "importId" UUID NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "customerName" TEXT NOT NULL,
    "username" TEXT,
    "resellerName" TEXT NOT NULL,
    "resellerId" UUID,
    "packageName" TEXT,
    "areaCode" TEXT,
    "amount" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "isDuplicateUsername" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevenueEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "RevenueEntry_importId_idx"
    ON "RevenueEntry"("importId");

CREATE INDEX IF NOT EXISTS "RevenueEntry_resellerName_idx"
    ON "RevenueEntry"("resellerName");

CREATE INDEX IF NOT EXISTS "RevenueEntry_username_idx"
    ON "RevenueEntry"("username");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'RevenueImport_uploadedById_fkey'
    ) THEN
        ALTER TABLE "RevenueImport"
            ADD CONSTRAINT "RevenueImport_uploadedById_fkey"
            FOREIGN KEY ("uploadedById") REFERENCES "User"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'RevenueEntry_importId_fkey'
    ) THEN
        ALTER TABLE "RevenueEntry"
            ADD CONSTRAINT "RevenueEntry_importId_fkey"
            FOREIGN KEY ("importId") REFERENCES "RevenueImport"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'RevenueEntry_resellerId_fkey'
    ) THEN
        ALTER TABLE "RevenueEntry"
            ADD CONSTRAINT "RevenueEntry_resellerId_fkey"
            FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
