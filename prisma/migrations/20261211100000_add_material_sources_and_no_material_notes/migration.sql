-- AddMaterialSourcesAndNoMaterialNotes
-- Material tiket dapat berasal dari gudang kantor atau partner.
-- Material partner tidak membuat InventoryBalance/InventoryTransaction.

CREATE TYPE "MaterialSource" AS ENUM ('GUDANG_KANTOR', 'PARTNER');

ALTER TABLE "TicketMaterialUsage"
  ALTER COLUMN "itemId" DROP NOT NULL,
  ALTER COLUMN "locationId" DROP NOT NULL,
  ADD COLUMN "source" "MaterialSource" NOT NULL DEFAULT 'GUDANG_KANTOR',
  ADD COLUMN "partnerId" UUID,
  ADD COLUMN "partnerName" TEXT,
  ADD COLUMN "materialName" TEXT,
  ADD COLUMN "unit" TEXT,
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "TicketMaterialUsage_ticketId_source_idx" ON "TicketMaterialUsage"("ticketId", "source");
CREATE INDEX "TicketMaterialUsage_partnerId_idx" ON "TicketMaterialUsage"("partnerId");

ALTER TABLE "TicketMaterialUsage"
  ADD CONSTRAINT "TicketMaterialUsage_partnerId_fkey"
  FOREIGN KEY ("partnerId") REFERENCES "Partner"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Ticket"
  ADD COLUMN "noMaterialNote" TEXT,
  ADD COLUMN "noMaterialNoteAt" TIMESTAMP(3),
  ADD COLUMN "noMaterialNoteById" UUID;

CREATE INDEX "Ticket_noMaterialNoteById_idx" ON "Ticket"("noMaterialNoteById");

ALTER TABLE "Ticket"
  ADD CONSTRAINT "Ticket_noMaterialNoteById_fkey"
  FOREIGN KEY ("noMaterialNoteById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
