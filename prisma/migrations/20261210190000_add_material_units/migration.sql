-- AddMaterialUnits
-- Master satuan material (PCS, METER, ROLL, UNIT, dll).

CREATE TABLE "MaterialUnit" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaterialUnit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MaterialUnit_name_key" ON "MaterialUnit"("name");
