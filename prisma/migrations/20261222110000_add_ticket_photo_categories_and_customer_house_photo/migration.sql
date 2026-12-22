-- Foto tiket: kategori foto (bukti umum, rumah customer, pendukung),
-- koordinat foto, dan foto rumah customer pada data pelanggan.
-- Additive: baris lama otomatis berkategori BUKTI.

CREATE TYPE "TicketEvidenceCategory" AS ENUM ('BUKTI', 'RUMAH_CUSTOMER', 'PENDUKUNG');

ALTER TABLE "TicketEvidence"
    ADD COLUMN "category" "TicketEvidenceCategory" NOT NULL DEFAULT 'BUKTI',
    ADD COLUMN "latitude" DECIMAL(10,7),
    ADD COLUMN "longitude" DECIMAL(10,7),
    ADD COLUMN "mapUrl" TEXT;

ALTER TABLE "Customer"
    ADD COLUMN "housePhotoPath" TEXT,
    ADD COLUMN "housePhotoMimeType" TEXT,
    ADD COLUMN "housePhotoUpdatedAt" TIMESTAMP(3);
