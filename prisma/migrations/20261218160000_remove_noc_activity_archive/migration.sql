-- DropIndex
DROP INDEX "NocActivity_archivedAt_idx";

-- AlterTable
ALTER TABLE "NocActivity" DROP COLUMN "archivedAt";
