-- AlterTable
ALTER TABLE "NocActivity"
ADD COLUMN "description" TEXT,
ADD COLUMN "status" VARCHAR(20) NOT NULL DEFAULT 'BERLANGSUNG';

-- AlterTable
ALTER TABLE "NocDailyReport"
ADD COLUMN "device" TEXT;
