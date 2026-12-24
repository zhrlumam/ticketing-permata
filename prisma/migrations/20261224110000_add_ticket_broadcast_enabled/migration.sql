-- Opsi Gunakan Broadcast pada tiket baru.
-- Additive: tiket lama otomatis broadcastEnabled=true (perilaku broadcast lama).

ALTER TABLE "Ticket"
    ADD COLUMN "broadcastEnabled" BOOLEAN NOT NULL DEFAULT true;
