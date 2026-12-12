-- Reseller warehouses and reseller material usage
-- Gudang KANTOR mengelola saldo stok. Gudang RESELLER hanya menjadi sumber
-- pencatatan pemakaian material pada tiket dan tidak memiliki saldo stok.

-- PARTNER diganti menjadi RESELLER tanpa menghapus data lama.
ALTER TYPE "MaterialSource" RENAME VALUE 'PARTNER' TO 'RESELLER';

CREATE TYPE "StockLocationType" AS ENUM ('KANTOR', 'RESELLER');

ALTER TABLE "StockLocation"
  ADD COLUMN "type" "StockLocationType" NOT NULL DEFAULT 'KANTOR',
  ADD COLUMN "resellerId" UUID;

CREATE INDEX "StockLocation_type_idx" ON "StockLocation"("type");
CREATE INDEX "StockLocation_resellerId_idx" ON "StockLocation"("resellerId");

ALTER TABLE "StockLocation"
  ADD CONSTRAINT "StockLocation_resellerId_fkey"
  FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TicketMaterialUsage"
  ADD COLUMN "resellerId" UUID,
  ADD COLUMN "resellerName" TEXT,
  ADD COLUMN "createdById" UUID;

CREATE INDEX "TicketMaterialUsage_resellerId_idx" ON "TicketMaterialUsage"("resellerId");
CREATE INDEX "TicketMaterialUsage_createdById_idx" ON "TicketMaterialUsage"("createdById");

ALTER TABLE "TicketMaterialUsage"
  ADD CONSTRAINT "TicketMaterialUsage_resellerId_fkey"
  FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TicketMaterialUsage"
  ADD CONSTRAINT "TicketMaterialUsage_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Lengkapi relasi reseller untuk pemakaian yang sudah tersimpan.
UPDATE "TicketMaterialUsage" AS usage
SET
  "resellerId" = location."resellerId",
  "resellerName" = reseller."name"
FROM "StockLocation" AS location
LEFT JOIN "Reseller" AS reseller ON reseller."id" = location."resellerId"
WHERE usage."locationId" = location."id"
  AND usage."source" = 'RESELLER'
  AND usage."resellerId" IS NULL;
