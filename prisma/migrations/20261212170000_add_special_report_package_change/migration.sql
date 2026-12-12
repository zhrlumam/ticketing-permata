-- TicketSpecialReport: perubahan paket untuk layanan Upgrade/Downgrade.
-- Paket awal (fromPackage*) disimpan sebagai snapshot saat tiket dibuat,
-- paket tujuan (toPackage*) dipilih pada tiket, dan perubahan diterapkan
-- ke data pelanggan saat tiket DONE (packageChangedAt/packageChangedById).
-- Struktur kolom mengikuti database yang sudah ada; migration bersifat
-- idempotent sehingga aman untuk database baru maupun yang sudah memiliki
-- kolom-kolom tersebut.

ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "fromPackageId" UUID;
ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "fromPackageName" TEXT;
ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "toPackageId" UUID;
ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "toPackageName" TEXT;
ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "packageChangedAt" TIMESTAMP(3);
ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "packageChangedById" UUID;
ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "serviceItemId" UUID;
ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "modemReturnNotes" TEXT;
ALTER TABLE "TicketSpecialReport" ADD COLUMN IF NOT EXISTS "modemReturnStatus" TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketSpecialReport_serviceItemId_fkey'
    ) THEN
        ALTER TABLE "TicketSpecialReport"
            ADD CONSTRAINT "TicketSpecialReport_serviceItemId_fkey"
            FOREIGN KEY ("serviceItemId") REFERENCES "ServiceItem"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketSpecialReport_fromPackageId_fkey'
    ) THEN
        ALTER TABLE "TicketSpecialReport"
            ADD CONSTRAINT "TicketSpecialReport_fromPackageId_fkey"
            FOREIGN KEY ("fromPackageId") REFERENCES "ServicePackage"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketSpecialReport_toPackageId_fkey'
    ) THEN
        ALTER TABLE "TicketSpecialReport"
            ADD CONSTRAINT "TicketSpecialReport_toPackageId_fkey"
            FOREIGN KEY ("toPackageId") REFERENCES "ServicePackage"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketSpecialReport_packageChangedById_fkey'
    ) THEN
        ALTER TABLE "TicketSpecialReport"
            ADD CONSTRAINT "TicketSpecialReport_packageChangedById_fkey"
            FOREIGN KEY ("packageChangedById") REFERENCES "User"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
