-- AlterEnum
ALTER TYPE "InventoryTransactionType" ADD VALUE 'OPENING_STOCK';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN "customerCode" TEXT,
ADD COLUMN "packageId" UUID;

-- AlterTable
ALTER TABLE "InventoryTransaction" ADD COLUMN "createdById" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "Customer_customerCode_key" ON "Customer"("customerCode");

-- CreateIndex
CREATE INDEX "Customer_packageId_idx" ON "Customer"("packageId");

-- CreateIndex
CREATE INDEX "InventoryTransaction_createdById_idx" ON "InventoryTransaction"("createdById");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "ServicePackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
