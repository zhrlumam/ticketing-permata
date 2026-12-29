-- Hardening prioritas:
-- 1. Hapus pengguna tidak boleh cascade menghapus data operasional peta/NOC.
-- 2. Berikan permission & menu Peta Jaringan ke role NOC pada database existing.

ALTER TABLE "NetworkRoute"
    DROP CONSTRAINT IF EXISTS "NetworkRoute_createdById_fkey";
ALTER TABLE "NetworkRoute"
    ADD CONSTRAINT "NetworkRoute_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NetworkFile"
    DROP CONSTRAINT IF EXISTS "NetworkFile_uploadedById_fkey";
ALTER TABLE "NetworkFile"
    ADD CONSTRAINT "NetworkFile_uploadedById_fkey"
    FOREIGN KEY ("uploadedById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NetworkPoint"
    DROP CONSTRAINT IF EXISTS "NetworkPoint_createdById_fkey";
ALTER TABLE "NetworkPoint"
    ADD CONSTRAINT "NetworkPoint_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NocActivity"
    DROP CONSTRAINT IF EXISTS "NocActivity_createdById_fkey";
ALTER TABLE "NocActivity"
    ADD CONSTRAINT "NocActivity_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NocDailyReport"
    DROP CONSTRAINT IF EXISTS "NocDailyReport_createdById_fkey";
ALTER TABLE "NocDailyReport"
    ADD CONSTRAINT "NocDailyReport_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'network_map.view',
    'Melihat peta jaringan Permata'
)
ON CONFLICT ("key") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "Permission" ("id", "key", "description")
VALUES (
    gen_random_uuid(),
    'menu.network-map',
    'Akses menu Peta Jaringan'
)
ON CONFLICT ("key") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("id", "roleId", "permissionId")
SELECT gen_random_uuid(), r."id", p."id"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."name" = 'NOC'
  AND p."key" IN ('network_map.view', 'menu.network-map')
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
