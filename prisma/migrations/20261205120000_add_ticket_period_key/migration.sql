-- AddTicketPeriodKey
-- Menambahkan periodKey untuk periode operasional 20-19 (Asia/Jakarta),
-- lalu mengganti unique global ticketNumber menjadi unik per periode.

ALTER TABLE "Ticket" ADD COLUMN "periodKey" TEXT;

UPDATE "Ticket"
SET "periodKey" = CASE
  WHEN EXTRACT(
    DAY FROM (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta')
  ) >= 20
    THEN to_char(
      (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 month',
      'YYYY-MM'
    )
  ELSE to_char(
    (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta'),
    'YYYY-MM'
  )
END;

ALTER TABLE "Ticket" ALTER COLUMN "periodKey" SET NOT NULL;

DROP INDEX IF EXISTS "Ticket_ticketNumber_key";

CREATE UNIQUE INDEX "Ticket_periodKey_ticketNumber_key" ON "Ticket"("periodKey", "ticketNumber");
CREATE INDEX "Ticket_periodKey_idx" ON "Ticket"("periodKey");
