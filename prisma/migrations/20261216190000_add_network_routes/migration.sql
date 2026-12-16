-- CreateTable
CREATE TABLE "NetworkRoute" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT NOT NULL DEFAULT '#2563eb',
    "points" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NetworkRoute_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NetworkRoute_isActive_name_idx" ON "NetworkRoute"("isActive", "name");

-- CreateIndex
CREATE INDEX "NetworkRoute_createdById_idx" ON "NetworkRoute"("createdById");

-- AddForeignKey
ALTER TABLE "NetworkRoute" ADD CONSTRAINT "NetworkRoute_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
