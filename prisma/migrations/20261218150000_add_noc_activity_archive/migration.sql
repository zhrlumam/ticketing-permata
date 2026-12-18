-- AlterTable
ALTER TABLE "NocActivity" ADD COLUMN "archivedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "NocActivity_archivedAt_idx" ON "NocActivity"("archivedAt");
