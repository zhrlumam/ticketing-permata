-- Jenis tiket baru PEMELIHARAAN (perawatan/pemeriksaan infrastruktur),
-- terpisah dari MAINTENANCE (gangguan pelanggan).
ALTER TYPE "TicketType" ADD VALUE IF NOT EXISTS 'PEMELIHARAAN';

-- Kategori foto dokumentasi sebelum/sesudah pekerjaan PEMELIHARAAN.
ALTER TYPE "TicketEvidenceCategory" ADD VALUE IF NOT EXISTS 'SEBELUM';
ALTER TYPE "TicketEvidenceCategory" ADD VALUE IF NOT EXISTS 'SESUDAH';

CREATE TABLE IF NOT EXISTS "TicketPemeliharaan" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "lokasi" TEXT,
    "alamatLengkap" TEXT,
    "objek" TEXT,
    "namaObjek" TEXT,
    "keteranganObjek" TEXT,
    "jenisPemeliharaan" TEXT,
    "uraianPekerjaan" TEXT,
    "kondisiAwal" TEXT,
    "prioritas" TEXT DEFAULT 'NORMAL',
    "keteranganTambahan" TEXT,
    "catatanHasil" TEXT,
    "longitude" DECIMAL(10,7),
    "latitude" DECIMAL(10,7),

    CONSTRAINT "TicketPemeliharaan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TicketPemeliharaan_ticketId_key" ON "TicketPemeliharaan"("ticketId");

ALTER TABLE "TicketPemeliharaan"
ADD CONSTRAINT "TicketPemeliharaan_ticketId_fkey"
FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
