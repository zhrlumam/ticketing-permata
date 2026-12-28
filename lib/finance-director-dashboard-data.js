import { prisma } from "@/lib/prisma";
import { carryOverUnfinishedTickets } from "@/lib/ticket-service";
import {
  getMaterialUsageSummary,
  listRecentMaterialUsage,
} from "@/lib/material-report-service";
import {
  getCurrentPeriodKey,
  getPeriodLabel,
} from "@/lib/ticket-period";

export async function getFinanceDirectorDashboardData() {
  await carryOverUnfinishedTickets();
  const periodKey = getCurrentPeriodKey();

  const [materialSummary, recentMaterialUsages, groupedByStatus] =
    await Promise.all([
      getMaterialUsageSummary({ periodKey }),
      listRecentMaterialUsage({ periodKey, limit: 10 }),
      prisma.ticket.groupBy({
        by: ["status"],
        where: { periodKey },
        _count: { _all: true },
      }),
    ]);

  const countsByStatus = {
    BARU: 0,
    PROSES: 0,
    MENUNGGU_VERIFIKASI: 0,
    DONE: 0,
  };
  for (const row of groupedByStatus) {
    countsByStatus[row.status] = row._count._all;
  }

  return {
    periodKey,
    periodLabel: getPeriodLabel(periodKey),
    materialSummary,
    recentMaterialUsages,
    ticketStats: {
      total:
        countsByStatus.BARU +
        countsByStatus.PROSES +
        countsByStatus.MENUNGGU_VERIFIKASI +
        countsByStatus.DONE,
      baru: countsByStatus.BARU,
      proses: countsByStatus.PROSES,
      menungguVerifikasi: countsByStatus.MENUNGGU_VERIFIKASI,
      done: countsByStatus.DONE,
    },
  };
}
