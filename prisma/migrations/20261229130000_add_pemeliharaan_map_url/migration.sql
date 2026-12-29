-- Menyimpan URL peta (MAP) pada tiket PEMELIHARAAN sebagaimana jenis tiket lain.
ALTER TABLE "TicketPemeliharaan"
ADD COLUMN IF NOT EXISTS "mapUrl" TEXT;
