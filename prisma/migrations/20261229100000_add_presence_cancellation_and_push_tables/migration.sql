-- Lengkapi tabel/kolom/enum yang tertinggal dari fitur verifikasi & pembatalan tiket,
-- presence online, push notification, dan objek pemeliharaan.
-- Additive & idempotent: aman untuk database yang belum maupun sudah memiliki
-- sebagian objek dari perubahan schema sebelumnya.

ALTER TYPE "TicketStatus" ADD VALUE IF NOT EXISTS 'DIBATALKAN';

ALTER TABLE "User"
    ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "isOnline" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "activePath" TEXT;

ALTER TABLE "Ticket"
    ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "cancelledById" UUID,
    ADD COLUMN IF NOT EXISTS "cancelledByName" TEXT,
    ADD COLUMN IF NOT EXISTS "cancelledReason" TEXT,
    ADD COLUMN IF NOT EXISTS "cancelledFromStatus" "TicketStatus";

CREATE TABLE IF NOT EXISTS "MaintenanceObject" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaintenanceObject_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "MaintenanceObject_code_key"
    ON "MaintenanceObject"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "MaintenanceObject_name_key"
    ON "MaintenanceObject"("name");

CREATE TABLE IF NOT EXISTS "PushSubscription" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "userAgent" TEXT,
    "deviceName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PushSubscription_endpoint_key"
    ON "PushSubscription"("endpoint");
CREATE INDEX IF NOT EXISTS "PushSubscription_userId_idx"
    ON "PushSubscription"("userId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'PushSubscription_userId_fkey'
    ) THEN
        ALTER TABLE "PushSubscription"
            ADD CONSTRAINT "PushSubscription_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
