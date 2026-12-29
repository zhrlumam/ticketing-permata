-- Fitur Pending Ticket: jeda pengerjaan tiket oleh teknisi karena
-- pelanggan meminta re-schedule. Waktu pending tidak dihitung sebagai
-- durasi performa teknisi.

ALTER TYPE "TicketStatus" ADD VALUE IF NOT EXISTS 'PENDING';
ALTER TYPE "AssignmentStatus" ADD VALUE IF NOT EXISTS 'PENDING';

ALTER TABLE "Ticket"
ADD COLUMN "pendingAt" TIMESTAMP(3),
ADD COLUMN "pendingUntil" TIMESTAMP(3),
ADD COLUMN "pendingReason" TEXT,
ADD COLUMN "pendingById" UUID,
ADD COLUMN "pendingByName" TEXT,
ADD COLUMN "pendingFromStatus" "TicketStatus";

ALTER TABLE "TicketAssignment"
ADD COLUMN "pendingAt" TIMESTAMP(3),
ADD COLUMN "pendingTotalSeconds" INTEGER NOT NULL DEFAULT 0;
