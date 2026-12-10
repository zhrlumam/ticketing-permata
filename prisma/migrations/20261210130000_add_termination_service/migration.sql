-- AddTerminationService
-- Menyimpan layanan/keterangan ODP pada tiket Terminasi.

ALTER TABLE "TicketTermination" ADD COLUMN "layanan" TEXT;
