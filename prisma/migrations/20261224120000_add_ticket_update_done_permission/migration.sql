-- Permission koreksi tiket DONE (tutup buku) untuk Helpdesk.
-- Additive: menambah permission dan role permission; tidak mengubah tabel lama.

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'tickets.update_done',
    'Mengoreksi data utama dan Catatan Pekerjaan tiket yang sudah DONE (tutup buku), khusus Helpdesk dan Super Admin'
)
ON CONFLICT ("key") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("id", "roleId", "permissionId")
SELECT gen_random_uuid(), r."id", p."id"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."name" IN ('HELPDESK', 'SUPER ADMIN')
  AND p."key" = 'tickets.update_done'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
