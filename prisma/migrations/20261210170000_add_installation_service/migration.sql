-- AddInstallationService
-- Menyimpan jenis layanan/kendala pada tiket Instalasi
-- (Instalasi Baru, Migrasi, Free).

ALTER TABLE "TicketInstallation" ADD COLUMN "layanan" TEXT;
