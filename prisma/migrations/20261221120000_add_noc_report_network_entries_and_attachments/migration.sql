-- AlterTable: entri jaringan dinamis (IP Address / VLAN / lainnya beserta keterangan)
ALTER TABLE "NocDailyReport"
ADD COLUMN "networkEntries" JSONB;

-- CreateTable: lampiran gambar (topologi, dokumentasi, dll) per pekerjaan NOC
CREATE TABLE "NocReportAttachment" (
    "id" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "caption" TEXT,
    "reportId" UUID NOT NULL,
    "uploadedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NocReportAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NocReportAttachment_reportId_idx" ON "NocReportAttachment"("reportId");

-- CreateIndex
CREATE INDEX "NocReportAttachment_uploadedById_idx" ON "NocReportAttachment"("uploadedById");

-- AddForeignKey
ALTER TABLE "NocReportAttachment" ADD CONSTRAINT "NocReportAttachment_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "NocDailyReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NocReportAttachment" ADD CONSTRAINT "NocReportAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
