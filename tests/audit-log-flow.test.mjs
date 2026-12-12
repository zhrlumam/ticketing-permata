import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { recordAuditLog } from "@/lib/audit";
import {
  getAuditLogFilterOptions,
  listAuditLogs,
} from "@/lib/audit-log-service";
import { prisma } from "@/lib/prisma";

const TEST_ACTION = "TEST_AUDIT_FLOW_ACTION";

test.after(async () => {
  await prisma.auditLog.deleteMany({ where: { action: TEST_ACTION } });
  await prisma.$disconnect();
});

test("audit log: daftar, filter, opsi, dan serialisasi pelaku", async () => {
  const user = await prisma.user.findFirst({
    select: { id: true, name: true },
  });
  assert.ok(user, "Butuh minimal satu user di database untuk pengujian.");

  const created = await recordAuditLog(prisma, {
    userId: user.id,
    action: TEST_ACTION,
    entity: "Ticket",
    entityId: "test-entity-1",
    oldData: null,
    newData: { status: "BARU", password: "harus-tersaring" },
    ipAddress: "127.0.0.1",
    userAgent: "test-agent",
  });

  const result = await listAuditLogs({ action: TEST_ACTION, page: 1, limit: 15 });
  assert.equal(result.pagination.total, 1);
  assert.equal(result.summary.total, 1);

  const item = result.items[0];
  assert.equal(item.id, created.id);
  assert.equal(item.actor?.id, user.id);
  assert.equal(item.actor?.name, user.name);
  assert.equal(item.entity, "Ticket");
  assert.equal(item.entityUrl, "/dashboard/tickets/test-entity-1");
  assert.equal(item.ipAddress, "127.0.0.1");
  assert.equal(item.newData.status, "BARU");
  assert.equal(item.newData.password, undefined);

  const options = await getAuditLogFilterOptions();
  assert.ok(options.actions.some((row) => row.value === TEST_ACTION));
  assert.ok(options.entities.some((row) => row.value === "Ticket"));
  assert.ok(options.users.some((row) => row.id === user.id));
});
