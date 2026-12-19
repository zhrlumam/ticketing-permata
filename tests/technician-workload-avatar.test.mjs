import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { getHelpdeskDashboardData } from "@/lib/helpdesk-dashboard-data";
import { getOperationalDirectorDashboardData } from "@/lib/operational-director-dashboard-data";

test.after(async () => {
  await prisma.$disconnect();
});

test("beban teknisi dashboard membawa avatarUrl per teknisi", async () => {
  const [helpdesk, operational] = await Promise.all([
    getHelpdeskDashboardData(),
    getOperationalDirectorDashboardData(),
  ]);

  for (const technician of helpdesk.technicianWorkload) {
    assert.ok("avatarUrl" in technician, "helpdesk workload wajib membawa avatarUrl");
    if (technician.avatarUrl) {
      assert.ok(
        technician.avatarUrl.startsWith(`/api/users/${technician.id}/avatar`),
        "avatarUrl harus menunjuk foto milik teknisi itu sendiri"
      );
    }
  }

  for (const technician of operational.technicianWorkload) {
    assert.ok("avatarUrl" in technician, "operational workload wajib membawa avatarUrl");
    if (technician.avatarUrl) {
      assert.ok(
        technician.avatarUrl.startsWith(`/api/users/${technician.id}/avatar`),
        "avatarUrl harus menunjuk foto milik teknisi itu sendiri"
      );
    }
  }
});
