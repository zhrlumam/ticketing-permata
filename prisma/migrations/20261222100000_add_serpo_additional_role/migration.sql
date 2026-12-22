-- Role tambahan SERPO khusus pengguna ber-role utama TEKNISI.
-- Additive: menambah tabel relasi role tambahan, role SERPO, dan permission
-- tickets.create_termination; tidak mengubah enum tiket maupun data tiket lama.

CREATE TABLE "UserAdditionalRole" (
    "userId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserAdditionalRole_pkey" PRIMARY KEY ("userId", "roleId")
);

CREATE INDEX "UserAdditionalRole_roleId_idx" ON "UserAdditionalRole"("roleId");

ALTER TABLE "UserAdditionalRole"
    ADD CONSTRAINT "UserAdditionalRole_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserAdditionalRole"
    ADD CONSTRAINT "UserAdditionalRole_roleId_fkey"
    FOREIGN KEY ("roleId") REFERENCES "Role"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Role SERPO (role tambahan, bukan role utama).
INSERT INTO "Role" ("id", "name", "description", "createdAt", "updatedAt")
VALUES (
    gen_random_uuid(),
    'SERPO',
    'Role tambahan khusus pengguna TEKNISI agar dapat membuat tiket TERMINASI secara mandiri. Tiket langsung tercatat dan melekat ke pembuatnya.',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO UPDATE
SET
    "description" = EXCLUDED."description",
    "updatedAt" = CURRENT_TIMESTAMP;

-- Permission khusus pembuatan Tiket Terminasi mandiri.
INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'tickets.create_termination',
    'Membuat tiket jenis TERMINASI secara mandiri (khusus Teknisi dengan role tambahan SERPO)'
)
ON CONFLICT ("key") DO UPDATE
SET "description" = EXCLUDED."description";

-- Berikan permission ke role SERPO.
INSERT INTO "RolePermission" ("id", "roleId", "permissionId")
SELECT gen_random_uuid(), r."id", p."id"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."name" = 'SERPO'
  AND p."key" = 'tickets.create_termination'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

-- Teknisi tanpa SERPO tidak lagi memiliki izin membuat tiket umum.
DELETE FROM "RolePermission"
WHERE "roleId" = (
    SELECT "id" FROM "Role" WHERE "name" = 'TEKNISI'
)
AND "permissionId" = (
    SELECT "id" FROM "Permission" WHERE "key" = 'tickets.create'
);
