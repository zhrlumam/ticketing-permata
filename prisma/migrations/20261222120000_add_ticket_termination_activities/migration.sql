-- Aktivitas Terminasi: timeline catatan+foto berkala teknisi pada Tiket Terminasi.
-- Additive: tabel baru, tidak mengubah tabel/enum lama.

CREATE TABLE "TicketTerminationActivity" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "photoPath" TEXT,
    "photoMimeType" TEXT,
    "photoFileName" TEXT,
    "photoSize" INTEGER,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketTerminationActivity_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TicketTerminationActivity_ticketId_createdAt_idx"
    ON "TicketTerminationActivity"("ticketId", "createdAt");

ALTER TABLE "TicketTerminationActivity"
    ADD CONSTRAINT "TicketTerminationActivity_ticketId_fkey"
    FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TicketTerminationActivity"
    ADD CONSTRAINT "TicketTerminationActivity_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
