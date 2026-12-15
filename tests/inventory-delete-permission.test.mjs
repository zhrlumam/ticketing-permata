import assert from "node:assert/strict";
import test from "node:test";
import {
  PERMISSION_DEFINITIONS,
  PERMISSION_GROUPS,
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";

test("inventory.delete terdaftar untuk diatur di Role & Permission", () => {
  assert.equal(PERMISSIONS.INVENTORY_DELETE, "inventory.delete");
  assert.ok(
    PERMISSION_DEFINITIONS.some((d) => d.key === PERMISSIONS.INVENTORY_DELETE),
    "permission harus ada di daftar definisi"
  );
  const group = PERMISSION_GROUPS.find((g) => g.id === "inventory");
  assert.ok(group.keys.includes(PERMISSIONS.INVENTORY_DELETE));
});

test("reports.recap.delete terdaftar dan default hanya SUPER ADMIN", () => {
  assert.equal(PERMISSIONS.REPORTS_RECAP_DELETE, "reports.recap.delete");
  assert.ok(
    PERMISSION_DEFINITIONS.some((d) => d.key === PERMISSIONS.REPORTS_RECAP_DELETE)
  );
  const group = PERMISSION_GROUPS.find((g) => g.id === "reports");
  assert.ok(group.keys.includes(PERMISSIONS.REPORTS_RECAP_DELETE));
  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN].includes(PERMISSIONS.REPORTS_RECAP_DELETE)
  );
  assert.ok(
    !ROLE_PERMISSIONS_MAP[ROLES.DIREKTUR_KEUANGAN].includes(
      PERMISSIONS.REPORTS_RECAP_DELETE
    )
  );
});

test("audit_logs.delete terdaftar dan default hanya SUPER ADMIN", () => {
  assert.equal(PERMISSIONS.AUDIT_LOGS_DELETE, "audit_logs.delete");
  assert.ok(
    PERMISSION_DEFINITIONS.some((d) => d.key === PERMISSIONS.AUDIT_LOGS_DELETE)
  );
  const group = PERMISSION_GROUPS.find((g) => g.id === "system");
  assert.ok(group.keys.includes(PERMISSIONS.AUDIT_LOGS_DELETE));
  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN].includes(PERMISSIONS.AUDIT_LOGS_DELETE)
  );
  assert.ok(
    !ROLE_PERMISSIONS_MAP[ROLES.DIREKTUR_KEUANGAN].includes(
      PERMISSIONS.AUDIT_LOGS_DELETE
    )
  );
});

test("inventory.delete secara default hanya untuk SUPER ADMIN", () => {
  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN].includes(PERMISSIONS.INVENTORY_DELETE)
  );
  for (const [role, keys] of Object.entries(ROLE_PERMISSIONS_MAP)) {
    if (role === ROLES.SUPER_ADMIN) continue;
    assert.ok(
      !keys.includes(PERMISSIONS.INVENTORY_DELETE),
      `${role} tidak boleh otomatis punya inventory.delete`
    );
  }
});
