-- Sesi presence multi-perangkat: satu baris per pengguna + client browser.
CREATE TABLE IF NOT EXISTS "UserPresenceSession" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "clientId" TEXT NOT NULL,
    "activePath" TEXT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserPresenceSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserPresenceSession_userId_clientId_key"
    ON "UserPresenceSession"("userId", "clientId");

CREATE INDEX IF NOT EXISTS "UserPresenceSession_userId_lastSeenAt_idx"
    ON "UserPresenceSession"("userId", "lastSeenAt");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'UserPresenceSession_userId_fkey'
    ) THEN
        ALTER TABLE "UserPresenceSession"
        ADD CONSTRAINT "UserPresenceSession_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
