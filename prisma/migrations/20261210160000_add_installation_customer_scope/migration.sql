-- AddInstallationCustomerScope
-- Menyimpan calon area/reseller pelanggan pada tiket Instalasi.
-- Customer baru dibuat saat tiket DONE.

ALTER TABLE "TicketInstallation" ADD COLUMN "areaId" UUID,
ADD COLUMN "resellerId" UUID;

CREATE INDEX "TicketInstallation_areaId_idx" ON "TicketInstallation"("areaId");
CREATE INDEX "TicketInstallation_resellerId_idx" ON "TicketInstallation"("resellerId");

ALTER TABLE "TicketInstallation" ADD CONSTRAINT "TicketInstallation_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TicketInstallation" ADD CONSTRAINT "TicketInstallation_resellerId_fkey" FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
