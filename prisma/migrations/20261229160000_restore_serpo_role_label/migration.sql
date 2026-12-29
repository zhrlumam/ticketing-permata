-- Pastikan role tambahan SERPO beserta permission pembuatan tiket tersedia.
-- Idempotent: aman untuk database yang masih memiliki SERPO maupun yang sempat
-- menerapkan versi awal migration sebelumnya.

INSERT INTO "Role" ("id", "name", "description", "createdAt", "updatedAt")
VALUES (
    gen_random_uuid(),
    'SERPO',
    'Role tambahan khusus pengguna TEKNISI: label teknisi SERPO yang dapat membuat tiket INSTALASI, TERMINASI, dan PEMELIHARAAN secara mandiri. Tidak dapat menjadi role utama.',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO UPDATE
SET "description" = EXCLUDED."description",
    "updatedAt" = CURRENT_TIMESTAMP;

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'tickets.create_termination',
    'Membuat tiket jenis TERMINASI secara mandiri (tersedia untuk role TEKNISI)'
)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'tickets.create_installation',
    'Membuat tiket jenis INSTALASI secara mandiri (tersedia untuk role TEKNISI)'
)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("id", "roleId", "permissionId")
SELECT gen_random_uuid(), r."id", p."id"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."name" = 'SERPO'
  AND p."key" IN ('tickets.create_termination', 'tickets.create_installation')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
