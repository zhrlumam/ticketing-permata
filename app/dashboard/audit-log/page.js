import { Suspense } from "react";
import { AuditLogsClient } from "@/components/audit-logs/audit-logs-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import {
  getAuditLogFilterOptions,
  listAuditLogs,
} from "@/lib/audit-log-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { auditLogsQuerySchema } from "@/lib/validations/audit-log";

export const metadata = {
  title: "Audit Log Sistem",
};

function firstValue(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

async function AuditLogsContent({ searchParams }) {
  const actor = await requirePermission(PERMISSIONS.AUDIT_LOGS_VIEW);
  const canDeleteAuditLogs = hasPermission(actor, PERMISSIONS.AUDIT_LOGS_DELETE);

  const params = (await searchParams) || {};
  const parsed = auditLogsQuerySchema.safeParse({
    from: firstValue(params.from) ?? undefined,
    to: firstValue(params.to) ?? undefined,
    userId: firstValue(params.userId) ?? undefined,
    entity: firstValue(params.entity) ?? undefined,
    action: firstValue(params.action) ?? undefined,
    search: firstValue(params.search) ?? undefined,
    page: firstValue(params.page) ?? undefined,
    limit: firstValue(params.limit) ?? undefined,
  });

  const query = parsed.success
    ? parsed.data
    : auditLogsQuerySchema.parse({});

  const [data, filterOptions] = await Promise.all([
    listAuditLogs(query),
    getAuditLogFilterOptions(),
  ]);

  return (
    <AuditLogsClient
      data={data}
      filterOptions={filterOptions}
      canDeleteAuditLogs={canDeleteAuditLogs}
    />
  );
}

export default function AuditLogsPage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={10} />}>
      <AuditLogsContent searchParams={searchParams} />
    </Suspense>
  );
}
