-- CreateTable
CREATE TABLE "NocActivity" (
    "id" UUID NOT NULL,
    "activityDate" VARCHAR(10) NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NocActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NocActivity_activityDate_idx" ON "NocActivity"("activityDate");

-- CreateIndex
CREATE INDEX "NocActivity_createdById_activityDate_idx" ON "NocActivity"("createdById", "activityDate");

-- AddForeignKey
ALTER TABLE "NocActivity" ADD CONSTRAINT "NocActivity_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: ubah setiap catatan lama menjadi satu kegiatan
INSERT INTO "NocActivity" ("id", "activityDate", "title", "location", "createdById", "createdAt", "updatedAt")
SELECT "id", "reportDate", "workDescription", NULL, "createdById", "createdAt", "updatedAt"
FROM "NocDailyReport";

-- Restructure NocDailyReport to belong to a NocActivity
ALTER TABLE "NocDailyReport" ADD COLUMN "activityId" UUID;

UPDATE "NocDailyReport" SET "activityId" = "id";

ALTER TABLE "NocDailyReport" ALTER COLUMN "activityId" SET NOT NULL;

DROP INDEX "NocDailyReport_reportDate_idx";
DROP INDEX "NocDailyReport_createdById_reportDate_idx";
ALTER TABLE "NocDailyReport" DROP COLUMN "reportDate";

-- CreateIndex
CREATE INDEX "NocDailyReport_activityId_idx" ON "NocDailyReport"("activityId");

-- CreateIndex
CREATE INDEX "NocDailyReport_createdById_idx" ON "NocDailyReport"("createdById");

-- AddForeignKey
ALTER TABLE "NocDailyReport" ADD CONSTRAINT "NocDailyReport_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "NocActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
