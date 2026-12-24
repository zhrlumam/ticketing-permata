-- SERPO: izin membuat tiket INSTALASI + timeline Aktivitas Instalasi.
-- Additive: menambah permission, role permission, dan tabel aktivitas baru;
-- tidak mengubah tabel/enum lama.

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'tickets.create_installation',
    'Membuat tiket jenis INSTALASI secara mandiri (khusus Teknisi dengan role tambahan SERPO)'
)
ON CONFLICT ("key") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("id", "roleId", "permissionId")
SELECT gen_random_uuid(), r."id", p."id"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."name" = 'SERPO'
  AND p."key" = 'tickets.create_installation'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

UPDATE "Role"
SET
    "description" = 'Role tambahan khusus pengguna TEKNISI: dapat membuat tiket TERMINASI dan INSTALASI secara mandiri dan tiket langsung tercatat melekat ke teknisi pembuatnya tanpa diambil. Tidak dapat menjadi role utama.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "name" = 'SERPO';

UPDATE "Role"
SET
    "description" = 'Mengambil tiket BARU secara mandiri, mengerjakan tiket, mencatat material, menyelesaikan pekerjaan, dan melihat data material serta gudang stock (read-only). Membuat tiket TERMINASI dan INSTALASI hanya bila memiliki role tambahan SERPO.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "name" = 'TEKNISI';

CREATE TABLE "TicketInstallationActivity" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "photoPath" TEXT,
    "photoMimeType" TEXT,
    "photoFileName" TEXT,
    "photoSize" INTEGER,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketInstallationActivity_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TicketInstallationActivity_ticketId_createdAt_idx"
    ON "TicketInstallationActivity"("ticketId", "createdAt");

ALTER TABLE "TicketInstallationActivity"
    ADD CONSTRAINT "TicketInstallationActivity_ticketId_fkey"
    FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TicketInstallationActivity"
    ADD CONSTRAINT "TicketInstallationActivity_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
