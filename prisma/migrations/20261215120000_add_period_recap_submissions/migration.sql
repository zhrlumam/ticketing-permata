-- PeriodRecapSubmission / Rekap Periode Terkirim
-- Snapshot rekap yang disubmit Helpdesk kepada Direktur Keuangan.
-- Idempotent: tabel dibuat hanya bila belum ada.

CREATE TABLE IF NOT EXISTS "PeriodRecapSubmission" (
    "id" UUID NOT NULL,
    "periodKey" TEXT NOT NULL,
    "type" "TicketType" NOT NULL,
    "dateFrom" TEXT NOT NULL,
    "dateTo" TEXT NOT NULL,
    "statuses" JSONB NOT NULL,
    "search" TEXT,
    "total" INTEGER NOT NULL,
    "counts" JSONB NOT NULL,
    "materialSummary" JSONB NOT NULL,
    "entries" JSONB NOT NULL,
    "text" TEXT NOT NULL,
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "submittedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodRecapSubmission_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PeriodRecapSubmission_periodKey_type_createdAt_idx"
    ON "PeriodRecapSubmission"("periodKey", "type", "createdAt");

CREATE INDEX IF NOT EXISTS "PeriodRecapSubmission_submittedById_idx"
    ON "PeriodRecapSubmission"("submittedById");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'PeriodRecapSubmission_submittedById_fkey'
    ) THEN
        ALTER TABLE "PeriodRecapSubmission"
            ADD CONSTRAINT "PeriodRecapSubmission_submittedById_fkey"
            FOREIGN KEY ("submittedById") REFERENCES "User"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
