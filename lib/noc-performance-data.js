import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/rbac-constants";
import {
  buildPerformancePeriodRange,
  buildPreviousPerformancePeriodRange,
  normalizePerformancePeriod,
} from "@/lib/performance-period";
import { getJakartaDateInputValue } from "@/lib/ticket-period";

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  timeZone: "Asia/Jakarta",
});

const NOC_ACTIVITY_STATUSES = ["SELESAI", "BERLANGSUNG"];
const NOC_ACTIVITY_STATUS_LABELS = {
  SELESAI: "Selesai",
  BERLANGSUNG: "Berlangsung",
};

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function roundOneDecimal(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

function averageWorks(works, activities) {
  if (!activities) return 0;
  return roundOneDecimal(works / activities);
}

function percentChange(current, previous) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function isRevisedReport(report) {
  if (report?.revisionNote && String(report.revisionNote).trim()) return true;
  const created = toDate(report?.createdAt);
  const updated = toDate(report?.updatedAt);
  if (!created || !updated) return false;
  return updated.getTime() - created.getTime() > 1000;
}

function countNetworkEntries(report) {
  if (
    Array.isArray(report?.networkEntries) &&
    report.networkEntries.length > 0
  ) {
    return report.networkEntries.length;
  }
  return Array.isArray(report?.ipAddresses) ? report.ipAddresses.length : 0;
}

function getDateRangeKeys(range) {
  return {
    startKey: getJakartaDateInputValue(range.start),
    endKey: getJakartaDateInputValue(range.end),
  };
}

function getPreviousDateRangeKeys(range, previousRange) {
  const resolved = previousRange || buildPreviousPerformancePeriodRange(range);
  return {
    startKey: getJakartaDateInputValue(resolved.start),
    // previousRange.end berimpit dengan awal periode berjalan, jadi mundur
    // 1 ms agar tanggal kegiatan terakhir periode sebelumnya tetap ikut.
    endKey: getJakartaDateInputValue(new Date(resolved.end.getTime() - 1)),
  };
}

function buildDayBuckets(start, days) {
  const buckets = [];
  const bucketMap = new Map();

  for (let index = 0; index < days; index += 1) {
    const date = new Date(start.getTime() + index * 86400000);
    const key = getJakartaDateInputValue(date);
    const bucket = {
      key,
      label: DAY_LABEL_FORMATTER.format(date),
      activities: 0,
      works: 0,
    };
    buckets.push(bucket);
    bucketMap.set(key, bucket);
  }

  return { buckets, bucketMap };
}

function summarizeActivitySet(activities = []) {
  const list = Array.isArray(activities) ? activities : [];
  let totalWorks = 0;
  let revisedWorks = 0;
  let completedActivities = 0;
  let activeActivities = 0;

  for (const activity of list) {
    const reports = activity.reports || [];
    totalWorks += reports.length;
    revisedWorks += reports.filter(isRevisedReport).length;
    if (activity.status === "SELESAI") completedActivities += 1;
    else if (activity.status === "BERLANGSUNG") activeActivities += 1;
  }

  const totalActivities = list.length;
  return {
    totalActivities,
    completedActivities,
    activeActivities,
    completionRate:
      totalActivities > 0
        ? Math.round((completedActivities / totalActivities) * 100)
        : 0,
    totalWorks,
    revisedWorks,
    averageWorksPerActivity: averageWorks(totalWorks, totalActivities),
  };
}

export function buildNocTeamPerformance({
  nocUsers = [],
  activities = [],
  previousActivities = [],
  range,
  previousRange,
}) {
  const { start, days } = range;
  const current = summarizeActivitySet(activities);
  const previous = summarizeActivitySet(previousActivities);

  const nocIds = new Set(nocUsers.map((noc) => noc.id));
  const reportingNoc = new Set(
    activities
      .map((activity) => activity.createdById)
      .filter((id) => nocIds.has(id))
  ).size;

  const { buckets, bucketMap } = buildDayBuckets(start, days);
  for (const activity of activities) {
    const bucket = bucketMap.get(activity.activityDate);
    if (!bucket) continue;
    bucket.activities += 1;
    bucket.works += activity.reports?.length || 0;
  }

  const nocRows = nocUsers
    .map((noc) => {
      const userActivities = activities.filter(
        (activity) => activity.createdById === noc.id
      );
      const metrics = summarizeActivitySet(userActivities);
      const lastActivityDate = userActivities.reduce(
        (latest, activity) =>
          !latest || activity.activityDate > latest
            ? activity.activityDate
            : latest,
        null
      );

      return {
        id: noc.id,
        name: noc.name,
        email: noc.email,
        isActive: noc.isActive,
        activities: metrics.totalActivities,
        activeActivities: metrics.activeActivities,
        completedActivities: metrics.completedActivities,
        completionRate: metrics.completionRate,
        works: metrics.totalWorks,
        averageWorksPerActivity: metrics.averageWorksPerActivity,
        revisedWorks: metrics.revisedWorks,
        lastActivityDate,
      };
    })
    .filter(
      (row) => row.isActive || row.activities > 0 || row.works > 0
    )
    .sort(
      (a, b) =>
        b.completedActivities - a.completedActivities ||
        b.works - a.works ||
        b.activities - a.activities ||
        a.name.localeCompare(b.name)
    );

  const statusDistribution = NOC_ACTIVITY_STATUSES.map((status) => ({
    type: status,
    label: NOC_ACTIVITY_STATUS_LABELS[status],
    count:
      status === "SELESAI"
        ? current.completedActivities
        : current.activeActivities,
  }));

  const activeActivitiesList = activities
    .filter((activity) => activity.status === "BERLANGSUNG")
    .slice()
    .sort((a, b) => {
      if (a.activityDate !== b.activityDate) {
        return a.activityDate < b.activityDate ? 1 : -1;
      }
      return (
        (toDate(b.createdAt)?.getTime() || 0) -
        (toDate(a.createdAt)?.getTime() || 0)
      );
    })
    .slice(0, 8)
    .map((activity) => ({
      id: activity.id,
      title: activity.title,
      activityDate: activity.activityDate,
      location: activity.location || null,
      description: activity.description || null,
      nocName: activity.createdBy?.name || "-",
      workCount: activity.reports?.length || 0,
    }));

  const recentWorks = activities
    .flatMap((activity) =>
      (activity.reports || []).map((report) => ({
        id: report.id,
        activityId: activity.id,
        activityTitle: activity.title,
        activityDate: activity.activityDate,
        workDescription: report.workDescription,
        nocName: activity.createdBy?.name || "-",
        ipCount: countNetworkEntries(report),
        deviceCount: Array.isArray(report.devices) ? report.devices.length : 0,
        revisionNote: report.revisionNote || null,
        createdAt: toDate(report.createdAt)?.toISOString() || null,
      }))
    )
    .sort(
      (a, b) =>
        (b.createdAt ? new Date(b.createdAt).getTime() : 0) -
        (a.createdAt ? new Date(a.createdAt).getTime() : 0)
    )
    .slice(0, 10);

  return {
    summary: {
      activeNoc: nocUsers.filter((noc) => noc.isActive).length,
      reportingNoc,
      totalActivities: current.totalActivities,
      completedActivities: current.completedActivities,
      activeActivities: current.activeActivities,
      completionRate: current.completionRate,
      totalWorks: current.totalWorks,
      averageWorksPerActivity: current.averageWorksPerActivity,
      revisedWorks: current.revisedWorks,
      previousCompletedActivities: previous.completedActivities,
      completedChangePercent: percentChange(
        current.completedActivities,
        previous.completedActivities
      ),
      previousTotalWorks: previous.totalWorks,
      worksChangePercent: percentChange(
        current.totalWorks,
        previous.totalWorks
      ),
      previousAverageWorksPerActivity: previous.averageWorksPerActivity,
      averageWorksChangePercent: percentChange(
        current.averageWorksPerActivity,
        previous.averageWorksPerActivity
      ),
    },
    trend: buckets,
    statusDistribution,
    nocUsers: nocRows,
    activeActivities: activeActivitiesList,
    recentWorks,
  };
}

export async function getNocTeamPerformance(period = "30d") {
  const normalizedPeriod = normalizePerformancePeriod(period);
  const now = new Date();
  const range = buildPerformancePeriodRange(normalizedPeriod, now);
  const previousRange = buildPreviousPerformancePeriodRange(range);
  const currentKeys = getDateRangeKeys(range);
  const previousKeys = getPreviousDateRangeKeys(range, previousRange);

  const [nocUsers, activities, previousActivities] = await Promise.all([
    prisma.user.findMany({
      where: { role: { name: ROLES.NOC } },
      select: { id: true, name: true, email: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.nocActivity.findMany({
      where: {
        activityDate: { gte: currentKeys.startKey, lte: currentKeys.endKey },
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        reports: { orderBy: { createdAt: "asc" } },
      },
      orderBy: [{ activityDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.nocActivity.findMany({
      where: {
        activityDate: { gte: previousKeys.startKey, lte: previousKeys.endKey },
      },
      select: {
        id: true,
        status: true,
        createdById: true,
        reports: {
          select: {
            id: true,
            createdAt: true,
            updatedAt: true,
            revisionNote: true,
          },
        },
      },
    }),
  ]);

  const built = buildNocTeamPerformance({
    nocUsers,
    activities,
    previousActivities,
    range,
    previousRange,
  });

  return {
    period: normalizedPeriod,
    periodStart: range.start.toISOString(),
    periodEnd: range.end.toISOString(),
    ...built,
  };
}
