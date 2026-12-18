-- CreateTable
CREATE TABLE "NocDailyReport" (
    "id" UUID NOT NULL,
    "reportDate" VARCHAR(10) NOT NULL,
    "workDescription" TEXT NOT NULL,
    "ipAddress" TEXT,
    "revisionNote" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NocDailyReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NocDailyReport_reportDate_idx" ON "NocDailyReport"("reportDate");

-- CreateIndex
CREATE INDEX "NocDailyReport_createdById_reportDate_idx" ON "NocDailyReport"("createdById", "reportDate");

-- AddForeignKey
ALTER TABLE "NocDailyReport" ADD CONSTRAINT "NocDailyReport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
