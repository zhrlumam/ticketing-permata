-- TicketEvidence / Foto Bukti Tiket
-- Tabel ini sudah ada di database (dibuat migration sebelumnya yang tidak
-- tercatat di folder migrations lokal). Migration ini bersifat idempotent:
-- membuat tabel hanya bila belum ada, sehingga aman untuk database baru
-- maupun database yang sudah memiliki tabel TicketEvidence.

CREATE TABLE IF NOT EXISTS "TicketEvidence" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketEvidence_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TicketEvidence_ticketId_createdAt_idx"
    ON "TicketEvidence"("ticketId", "createdAt");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketEvidence_ticketId_fkey'
    ) THEN
        ALTER TABLE "TicketEvidence"
            ADD CONSTRAINT "TicketEvidence_ticketId_fkey"
            FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'TicketEvidence_uploadedById_fkey'
    ) THEN
        ALTER TABLE "TicketEvidence"
            ADD CONSTRAINT "TicketEvidence_uploadedById_fkey"
            FOREIGN KEY ("uploadedById") REFERENCES "User"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
