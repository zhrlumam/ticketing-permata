-- Additive columns for ticket completion GPS location.
-- Already present in Prisma schema but missing from migration history.
ALTER TABLE "Ticket"
ADD COLUMN "completionLatitude" DOUBLE PRECISION,
ADD COLUMN "completionLongitude" DOUBLE PRECISION,
ADD COLUMN "completionLocationAt" TIMESTAMP(3);
