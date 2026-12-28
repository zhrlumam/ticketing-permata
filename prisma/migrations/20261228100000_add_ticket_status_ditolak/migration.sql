-- Status baru untuk tiket yang verifikasi-nya ditolak oleh Helpdesk.
-- Tiket berstatus DITOLAK dapat diedit/diproses ulang oleh teknisi yang ditugaskan,
-- tetapi tetap tidak dihitung sebagai DONE dalam rekap dan laporan.

ALTER TYPE "TicketStatus" ADD VALUE IF NOT EXISTS 'DITOLAK';
