-- Hapus modul Arsip Keuangan (FinanceReport) beserta permission-nya.
DROP TABLE IF EXISTS "FinanceReport";

DELETE FROM "RolePermission"
WHERE "permissionId" IN (
  SELECT "id" FROM "Permission" WHERE "key" IN ('finance_reports.view', 'finance_reports.manage')
);

DELETE FROM "Permission" WHERE "key" IN ('finance_reports.view', 'finance_reports.manage');
