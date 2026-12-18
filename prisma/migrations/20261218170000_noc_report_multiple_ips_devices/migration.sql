-- AlterTable: tambahkan kolom array untuk banyak IP Address & Perangkat
ALTER TABLE "NocDailyReport"
ADD COLUMN "ipAddresses" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "devices" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Backfill data lama: nilai tunggal dipindahkan menjadi elemen array
UPDATE "NocDailyReport"
SET "ipAddresses" = ARRAY["ipAddress"]
WHERE "ipAddress" IS NOT NULL AND btrim("ipAddress") <> '';

UPDATE "NocDailyReport"
SET "devices" = ARRAY["device"]
WHERE "device" IS NOT NULL AND btrim("device") <> '';

-- Hapus kolom lama setelah data dipindahkan
ALTER TABLE "NocDailyReport"
DROP COLUMN "ipAddress",
DROP COLUMN "device";
