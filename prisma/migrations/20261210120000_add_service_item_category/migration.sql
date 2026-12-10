-- AddServiceItemCategory
-- Kategori gangguan hanya digunakan untuk layanan bertipe MAINTENANCE.

CREATE TYPE "ServiceCategory" AS ENUM ('RENDAH', 'SEDANG', 'TINGGI');

ALTER TABLE "ServiceItem" ADD COLUMN "category" "ServiceCategory";
