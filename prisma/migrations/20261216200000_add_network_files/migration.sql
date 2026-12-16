-- CreateTable
CREATE TABLE "NetworkFile" (
    "id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER NOT NULL DEFAULT 0,
    "lines" JSONB NOT NULL,
    "points" JSONB NOT NULL,
    "bounds" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    "uploadedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NetworkFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NetworkFile_isActive_createdAt_idx" ON "NetworkFile"("isActive", "createdAt");

-- CreateIndex
CREATE INDEX "NetworkFile_uploadedById_idx" ON "NetworkFile"("uploadedById");

-- AddForeignKey
ALTER TABLE "NetworkFile" ADD CONSTRAINT "NetworkFile_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
