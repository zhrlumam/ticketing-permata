-- 1) Tabel aktivitas pengerjaan generik untuk semua jenis tiket.
CREATE TABLE IF NOT EXISTS "TicketWorkActivity" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "photoPath" TEXT,
    "photoMimeType" TEXT,
    "photoFileName" TEXT,
    "photoSize" INTEGER,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TicketWorkActivity_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TicketWorkActivity_ticketId_createdAt_idx"
    ON "TicketWorkActivity"("ticketId", "createdAt");
CREATE INDEX IF NOT EXISTS "TicketWorkActivity_createdById_idx"
    ON "TicketWorkActivity"("createdById");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'TicketWorkActivity_ticketId_fkey'
    ) THEN
        ALTER TABLE "TicketWorkActivity"
        ADD CONSTRAINT "TicketWorkActivity_ticketId_fkey"
        FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'TicketWorkActivity_createdById_fkey'
    ) THEN
        ALTER TABLE "TicketWorkActivity"
        ADD CONSTRAINT "TicketWorkActivity_createdById_fkey"
        FOREIGN KEY ("createdById") REFERENCES "User"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- 2) Salin riwayat aktivitas Instalasi & Terminasi lama ke tabel generik.
-- Path foto lama dipertahankan; file fisik tidak dipindahkan.
INSERT INTO "TicketWorkActivity" (
    "id",
    "ticketId",
    "description",
    "photoPath",
    "photoMimeType",
    "photoFileName",
    "photoSize",
    "createdById",
    "createdAt",
    "updatedAt"
)
SELECT
    "id",
    "ticketId",
    "description",
    "photoPath",
    "photoMimeType",
    "photoFileName",
    "photoSize",
    "createdById",
    "createdAt",
    "createdAt"
FROM "TicketInstallationActivity"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "TicketWorkActivity" (
    "id",
    "ticketId",
    "description",
    "photoPath",
    "photoMimeType",
    "photoFileName",
    "photoSize",
    "createdById",
    "createdAt",
    "updatedAt"
)
SELECT
    "id",
    "ticketId",
    "description",
    "photoPath",
    "photoMimeType",
    "photoFileName",
    "photoSize",
    "createdById",
    "createdAt",
    "createdAt"
FROM "TicketTerminationActivity"
ON CONFLICT ("id") DO NOTHING;

-- 3) Role tambahan SERPO tetap dipertahankan sebagai label teknisi dan
--    syarat pembuatan tiket INSTALASI/TERMINASI/PEMELIHARAAN mandiri.
--    Tidak ada data role/permission SERPO yang dihapus di migration ini.
