-- Mendukung banyak foto per aktivitas pengerjaan (tanpa batas jumlah).
-- Data lama yang memakai kolom photoPath tetap didukung sebagai fallback.
ALTER TABLE "TicketWorkActivity"
ADD COLUMN IF NOT EXISTS "photos" JSONB;
