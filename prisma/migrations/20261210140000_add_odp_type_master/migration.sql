-- AddOdpTypeMaster
-- Memisahkan tipe ODP dari master Layanan.
-- Kolom layanan pada TicketTermination diganti menjadi odpType.

ALTER TABLE "TicketTermination" RENAME COLUMN "layanan" TO "odpType";

CREATE TABLE "OdpType" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OdpType_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OdpType_name_key" ON "OdpType"("name");
