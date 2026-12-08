-- Reseller multi-area
-- Mengubah relasi Reseller-Area dari satu area menjadi banyak area
-- melalui tabel ResellerArea. Data area reseller lama disalin terlebih dahulu.

CREATE TABLE "ResellerArea" (
    "resellerId" UUID NOT NULL,
    "areaId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResellerArea_pkey" PRIMARY KEY ("resellerId","areaId")
);

CREATE INDEX "ResellerArea_areaId_idx" ON "ResellerArea"("areaId");

-- Salin relasi area lama (Reseller.areaId) ke tabel ResellerArea.
INSERT INTO "ResellerArea" ("resellerId", "areaId")
SELECT "id", "areaId" FROM "Reseller";

-- Lepaskan relasi satu area yang lama.
ALTER TABLE "Reseller" DROP CONSTRAINT "Reseller_areaId_fkey";
DROP INDEX "Reseller_areaId_idx";
DROP INDEX "Reseller_name_areaId_key";
DROP INDEX "Reseller_name_idx";
ALTER TABLE "Reseller" DROP COLUMN "areaId";

-- Nama reseller sekarang mewakili satu entitas, sehingga unik secara global.
CREATE UNIQUE INDEX "Reseller_name_key" ON "Reseller"("name");

ALTER TABLE "ResellerArea" ADD CONSTRAINT "ResellerArea_resellerId_fkey" FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ResellerArea" ADD CONSTRAINT "ResellerArea_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
