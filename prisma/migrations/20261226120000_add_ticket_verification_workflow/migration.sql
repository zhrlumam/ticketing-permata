-- Alur verifikasi tiket Helpdesk.
-- Additive: menambah status MENUNGGU_VERIFIKASI, permission verifikasi,
-- dan role permission untuk HELPDESK & SUPER ADMIN.

ALTER TYPE "TicketStatus" ADD VALUE IF NOT EXISTS 'MENUNGGU_VERIFIKASI';

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'tickets.verify',
    'Memverifikasi atau menolak verifikasi tiket yang diajukan selesai oleh petugas, khusus Helpdesk dan Super Admin'
)
ON CONFLICT ("key") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("id", "roleId", "permissionId")
SELECT gen_random_uuid(), r."id", p."id"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."name" IN ('HELPDESK', 'SUPER ADMIN')
  AND p."key" = 'tickets.verify'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
