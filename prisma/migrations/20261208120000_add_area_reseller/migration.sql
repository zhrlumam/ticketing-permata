-- AddAreaReseller
-- Menambahkan master Area (kode wilayah) dan Reseller (nama + area),
-- lalu menghubungkan Customer ke Area dan Reseller.

CREATE TABLE "Area" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Area_code_key" ON "Area"("code");
CREATE INDEX "Area_name_idx" ON "Area"("name");

CREATE TABLE "Reseller" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "areaId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reseller_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Reseller_areaId_idx" ON "Reseller"("areaId");
CREATE INDEX "Reseller_name_idx" ON "Reseller"("name");
CREATE UNIQUE INDEX "Reseller_name_areaId_key" ON "Reseller"("name", "areaId");

ALTER TABLE "Customer" ADD COLUMN "areaId" UUID,
ADD COLUMN "resellerId" UUID;

CREATE INDEX "Customer_areaId_idx" ON "Customer"("areaId");
CREATE INDEX "Customer_resellerId_idx" ON "Customer"("resellerId");

ALTER TABLE "Reseller" ADD CONSTRAINT "Reseller_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_resellerId_fkey" FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
