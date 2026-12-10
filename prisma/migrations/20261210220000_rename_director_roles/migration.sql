-- Rename legacy roles to director roles without changing role IDs.
-- Existing users keep their roleId, so role assignment is preserved.

UPDATE "Role"
SET
  name = 'DIREKTUR OPERASIONAL',
  description = 'Pengawasan operasional tiket, pelanggan, mitra, layanan, stok, dan laporan operasional.'
WHERE name = 'MANAJER OPERASIONAL';

UPDATE "Role"
SET
  name = 'DIREKTUR KEUANGAN',
  description = 'Pengawasan laporan operasional dan pengelolaan arsip laporan keuangan bulanan.'
WHERE name = 'ADMIN';

UPDATE "User" AS u
SET name = 'Direktur Operasional'
FROM "Role" AS r
WHERE u."roleId" = r.id
  AND r.name = 'DIREKTUR OPERASIONAL'
  AND u.name = 'Manajer Operasional';

UPDATE "User" AS u
SET name = 'Direktur Keuangan'
FROM "Role" AS r
WHERE u."roleId" = r.id
  AND r.name = 'DIREKTUR KEUANGAN'
  AND u.name = 'Admin Operasional';
