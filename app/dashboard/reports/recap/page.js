import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { PeriodRecap } from "@/components/reports/period-recap";
import { PageSkeleton } from "@/components/shared/skeletons";
import { getAuthenticatedUser } from "@/lib/permissions";
import { hasMenuAccess } from "@/lib/menu-access";
import {
  buildMaterialFinanceView,
  canDeleteRecapSubmissions,
  canExportPeriodRecap,
  canNotifyPeriodRecap,
  canViewLivePeriodRecap,
  canViewPeriodRecap,
  getLastRecapSent,
  getPeriodRecap,
  getPeriodRecapSubmission,
  isFinanceDirector,
  listPeriodRecapSubmissions,
  normalizeRecapParams,
  normalizeRecapStatuses,
} from "@/lib/period-recap-service";
import { getTicketPeriods } from "@/lib/ticket-service";
import { uuidParamSchema } from "@/lib/validations/user";
import { getJakartaDateInputValue, isValidPeriodKey } from "@/lib/ticket-period";

export const metadata = { title: "Rekap Periode" };

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

async function PeriodRecapContent({ searchParams }) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  if (!canViewPeriodRecap(user) || !hasMenuAccess(user, "reports-recap")) {
    redirect("/unauthorized");
  }

  const params = await searchParams;
  const financeDirector = isFinanceDirector(user);
  const canLive = canViewLivePeriodRecap(user);
  const submissionId = firstValue(params?.submission) || null;

  const periodOptions = await getTicketPeriods();

  // Snapshot yang sudah disubmit: satu-satunya yang dilihat
  // Direktur Keuangan, dan tetap dapat dibuka Helpdesk/Admin.
  if (submissionId) {
    // Parameter di URL bisa diacak user iseng: format tidak valid
    // langsung 404, tidak diteruskan ke query database.
    if (!uuidParamSchema.safeParse(submissionId).success) {
      notFound();
    }
    const submission = await getPeriodRecapSubmission(submissionId);
    if (!submission) notFound();
    const submissions = canLive
      ? await listPeriodRecapSubmissions({
          periodKey: submission.periodKey,
          type: submission.type,
        })
      : [];
    return (
      <PeriodRecap
        mode="submission"
        recap={submission}
        materialFinance={buildMaterialFinanceView(submission.entries)}
        submissions={submissions}
        periodOptions={periodOptions}
        canExport={canExportPeriodRecap(user)}
        canNotify={false}
        lastSent={null}
        canDeleteSubmissions={canDeleteRecapSubmissions(user)}
      />
    );
  }

  const periodKey = firstValue(params?.period);
  const type = firstValue(params?.type);
  const normalized = normalizeRecapParams({ periodKey, type });

  // Direktur Keuangan: hanya daftar rekap yang sudah disubmit.
  // Default-nya tampilkan semua jenis tiket pada periode berjalan;
  // "all" pada periode berarti semua periode.
  if (financeDirector) {
    const rawPeriod = firstValue(params?.period);
    const rawType = firstValue(params?.type);
    const listPeriodKey =
      rawPeriod === "all" || isValidPeriodKey(rawPeriod)
        ? rawPeriod
        : normalized.periodKey;
    const listType =
      rawType === "ALL" || rawType === undefined || rawType === null || rawType === ""
        ? "ALL"
        : normalized.type;
    const submissions = await listPeriodRecapSubmissions({
      periodKey: listPeriodKey,
      type: listType,
    });
    return (
      <PeriodRecap
        mode="submission-list"
        submissions={submissions}
        periodOptions={periodOptions}
        listPeriodKey={listPeriodKey}
        listType={listType}
        canExport={canExportPeriodRecap(user)}
        canNotify={false}
        lastSent={null}
        canDeleteSubmissions={canDeleteRecapSubmissions(user)}
      />
    );
  }

  const statusParam = params?.status;
  const statuses = normalizeRecapStatuses(
    Array.isArray(statusParam) ? statusParam : [statusParam].filter(Boolean)
  );
  const search = String(firstValue(params?.search) || "").trim();

  let dateFrom = firstValue(params?.from) || "";
  let dateTo = firstValue(params?.to) || "";
  let lastSent = null;
  if (!dateFrom && !dateTo && normalized.type !== "ALL") {
    lastSent = await getLastRecapSent({ periodKey: normalized.periodKey, type: normalized.type });
    const today = getJakartaDateInputValue(new Date());
    dateTo = normalized.periodEnd < today ? normalized.periodEnd : today;
    if (lastSent?.dateTo) {
      const next = new Date(`${lastSent.dateTo}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      const nextInput = next.toISOString().slice(0, 10);
      dateFrom = nextInput > dateTo ? dateTo : nextInput;
      if (dateFrom < normalized.periodStart) dateFrom = normalized.periodStart;
    } else {
      dateFrom = normalized.periodStart;
    }
  }

  const [recap, submissions] = await Promise.all([
    getPeriodRecap({
      periodKey: normalized.periodKey,
      type: normalized.type,
      statuses,
      dateFrom,
      dateTo,
      search,
    }),
    listPeriodRecapSubmissions({
      periodKey: normalized.periodKey,
      type: normalized.type,
    }),
  ]);

  return (
    <PeriodRecap
      mode="draft"
      recap={recap}
      submissions={submissions}
      periodOptions={periodOptions}
      canExport={canExportPeriodRecap(user)}
      canNotify={canNotifyPeriodRecap(user)}
      lastSent={lastSent}
      canDeleteSubmissions={canDeleteRecapSubmissions(user)}
    />
  );
}

export default function PeriodRecapPage({ searchParams }) {
  return (
    <Suspense fallback={<PageSkeleton rows={10} />}>
      <PeriodRecapContent searchParams={searchParams} />
    </Suspense>
  );
}
