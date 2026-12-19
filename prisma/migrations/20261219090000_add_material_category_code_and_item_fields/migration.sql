-- AddMaterialCategoryCodeAndItemFields
-- Kode kategori material, merek/tipe, serial number, dan minimum safety stock material.

ALTER TABLE "InventoryCategory" ADD COLUMN "code" TEXT;

CREATE UNIQUE INDEX "InventoryCategory_code_key" ON "InventoryCategory"("code");

ALTER TABLE "InventoryItem" ADD COLUMN "brand" TEXT;
ALTER TABLE "InventoryItem" ADD COLUMN "serialNumber" TEXT;
ALTER TABLE "InventoryItem" ADD COLUMN "minimumStock" DECIMAL(14, 3) NOT NULL DEFAULT 0;

CREATE INDEX "InventoryItem_serialNumber_idx" ON "InventoryItem"("serialNumber");
