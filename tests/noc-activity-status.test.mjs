import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/rbac-constants";
import {
  createNocActivityWithAudit,
  createNocReportWithAudit,
  updateNocActivityStatusWithAudit,
} from "@/lib/noc-report-service";

const RUN_ID = `TEST-NOC-STATUS-${Date.now()}`;
const cleanup = { userIds: [], activityIds: [] };

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { userId: { in: cleanup.userIds } },
        { entityId: { in: cleanup.activityIds } },
      ],
    },
  });
  await prisma.nocActivity.deleteMany({ where: { id: { in: cleanup.activityIds } } });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  await prisma.$disconnect();
});

test("status kegiatan NOC dapat diubah langsung tanpa mengubah field lain", async () => {
  const nocRole = await prisma.role.findUnique({
    where: { name: ROLES.NOC },
    select: { id: true },
  });
  assert.ok(nocRole, "Role NOC harus ada.");

  const suffix = Date.now().toString().slice(-6);
  const owner = await prisma.user.create({
    data: {
      name: `${RUN_ID} Pemilik`,
      email: `${RUN_ID.toLowerCase()}-owner@test.local`,
      password: "dummy-hash",
      roleId: nocRole.id,
    },
    select: { id: true },
  });
  const other = await prisma.user.create({
    data: {
      name: `${RUN_ID} Orang Lain`,
      email: `${RUN_ID.toLowerCase()}-other-${suffix}@test.local`,
      password: "dummy-hash",
      roleId: nocRole.id,
    },
    select: { id: true },
  });
  cleanup.userIds.push(owner.id, other.id);

  const actor = { id: owner.id, roleName: ROLES.NOC };
  const activity = await createNocActivityWithAudit({
    actor,
    data: {
      activityDate: "2026-12-18",
      title: `${RUN_ID} Instalasi`,
      location: "Kantor",
      description: "Pengujian",
      status: "BERLANGSUNG",
    },
    meta: {},
  });
  cleanup.activityIds.push(activity.id);
  assert.equal(activity.status, "BERLANGSUNG");

  // Belum ada pekerjaan: status tidak boleh diubah menjadi SELESAI.
  await assert.rejects(
    updateNocActivityStatusWithAudit({
      actor,
      activityId: activity.id,
      data: { status: "SELESAI" },
      meta: {},
    }),
    (error) => error.statusCode === 400
  );

  await createNocReportWithAudit({
    actor,
    data: {
      activityId: activity.id,
      workDescription: "Konfigurasi VLAN 513",
      ipAddresses: ["10.20.0.5"],
      networkEntries: [],
      devices: ["Switch Management"],
    },
    meta: {},
  });

  const updated = await updateNocActivityStatusWithAudit({
    actor,
    activityId: activity.id,
    data: { status: "SELESAI" },
    meta: {},
  });
  assert.equal(updated.status, "SELESAI");
  assert.equal(updated.title, activity.title);
  assert.equal(updated.activityDate, activity.activityDate);
  assert.equal(updated.location, activity.location);

  const audit = await prisma.auditLog.findFirst({
    where: { action: "NOC_ACTIVITY_UPDATED", entityId: activity.id },
    orderBy: { createdAt: "desc" },
  });
  assert.ok(audit, "perubahan status wajib tercatat di audit log");
  assert.equal(audit.newData.status, "SELESAI");
  assert.equal(audit.oldData.status, "BERLANGSUNG");

  // NOC lain tidak boleh mengubah status kegiatan milik orang lain.
  await assert.rejects(
    updateNocActivityStatusWithAudit({
      actor: { id: other.id, roleName: ROLES.NOC },
      activityId: activity.id,
      data: { status: "BERLANGSUNG" },
      meta: {},
    }),
    (error) => error.statusCode === 403
  );
});
