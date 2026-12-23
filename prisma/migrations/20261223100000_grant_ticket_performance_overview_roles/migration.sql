-- Beri akses menu Performa Tiket kepada role pemantauan dan NOC.
-- Teknisi & NOC memakai performa pribadi; Direktur, Kepala Teknisi,
-- Helpdesk, dan Super Admin memakai ringkasan seluruh tiket.
-- Additive: hanya menambah/update permission dan role permission.

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'tickets.performance',
    'Melihat performa tiket: pribadi untuk Teknisi/NOC, ringkasan seluruh tiket untuk role pemantauan'
)
ON CONFLICT ("key") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'menu.performance',
    'Menampilkan menu Performa Tiket'
)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("id", "roleId", "permissionId")
SELECT gen_random_uuid(), r."id", p."id"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."name" IN (
    'DIREKTUR KEUANGAN',
    'DIREKTUR OPERASIONAL',
    'HELPDESK',
    'NOC',
    'TEKNISI',
    'KEPALA TEKNISI'
)
AND p."key" IN ('tickets.performance', 'menu.performance')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
