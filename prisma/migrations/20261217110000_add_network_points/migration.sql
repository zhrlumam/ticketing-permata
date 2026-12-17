-- CreateTable
CREATE TABLE "NetworkPoint" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'ODP',
    "description" TEXT,
    "color" TEXT NOT NULL DEFAULT '#2563eb',
    "coordinates" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NetworkPoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NetworkPoint_isActive_name_idx" ON "NetworkPoint"("isActive", "name");

-- CreateIndex
CREATE INDEX "NetworkPoint_createdById_idx" ON "NetworkPoint"("createdById");

-- AddForeignKey
ALTER TABLE "NetworkPoint" ADD CONSTRAINT "NetworkPoint_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
