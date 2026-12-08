-- AddServiceItems
-- Master layanan/kendala per jenis tiket.

CREATE TABLE "ServiceItem" (
    "id" UUID NOT NULL,
    "type" "TicketType" NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ServiceItem_type_name_key" ON "ServiceItem"("type", "name");
CREATE INDEX "ServiceItem_type_isActive_idx" ON "ServiceItem"("type", "isActive");
