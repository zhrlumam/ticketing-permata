import { Suspense } from "react";
import { InventoryStockReport } from "@/components/reports/inventory-stock-report";
import { PageSkeleton } from "@/components/shared/skeletons";
import { requirePermission, hasPermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  getInventoryReportSummary,
  listInventoryStockReport,
  listInventoryTransactionReport,
} from "@/lib/inventory-report-service";

function firstValue(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

async function InventoryStockReportContent({ searchParams }) {
  const user = await requirePermission(
    PERMISSIONS.REPORTS_MATERIAL_VIEW,
    "reports-inventory-stock"
  );
  const canExport = hasPermission(user, PERMISSIONS.REPORTS_MATERIAL_EXPORT);

  const params = await searchParams;
  const search = String(firstValue(params?.search) || "").trim().slice(0, 100);
  const type = firstValue(params?.type) || "all";
  const requestedLimit = Number(firstValue(params?.limit));
  const limit = [5, 10, 25, 50, 100].includes(requestedLimit)
    ? requestedLimit
    : 10;
  const page = Math.max(Number(firstValue(params?.page)) || 1, 1);

  const [stock, transactions, summary] = await Promise.all([
    listInventoryStockReport({ search, page, limit }),
    listInventoryTransactionReport({ search, type, page, limit }),
    getInventoryReportSummary({ search, type }),
  ]);

  return (
    <InventoryStockReport
      stock={stock}
      transactions={transactions}
      summary={summary}
      search={search}
      type={type}
      canExport={canExport}
    />
  );
}

export default function InventoryStockReportPage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={10} />}>
      <InventoryStockReportContent searchParams={searchParams} />
    </Suspense>
  );
}
