import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  PERMISSIONS,
  ROLE_PERMISSIONS_MAP,
  ROLES,
} from "@/lib/rbac-constants";
import {
  createNocActivitySchema,
  createNocReportSchema,
  updateNocActivitySchema,
  updateNocReportSchema,
} from "@/lib/validations/noc-report";

test.after(async () => {
  await prisma.$disconnect();
});

const ACTIVITY_ID = "11111111-1111-4111-8111-111111111111";

test("permission formulir NOC: NOC boleh mengisi, SUPER ADMIN hanya melihat", () => {
  assert.equal(PERMISSIONS.NOC_REPORT_VIEW, "noc.report.view");
  assert.equal(PERMISSIONS.NOC_REPORT_MANAGE, "noc.report.manage");

  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.NOC].includes(PERMISSIONS.NOC_REPORT_VIEW)
  );
  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.NOC].includes(PERMISSIONS.NOC_REPORT_MANAGE)
  );
  assert.ok(
    ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN].includes(PERMISSIONS.NOC_REPORT_VIEW)
  );
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN].includes(
      PERMISSIONS.NOC_REPORT_MANAGE
    ),
    false
  );
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.TEKNISI].includes(PERMISSIONS.NOC_REPORT_VIEW),
    false
  );
});

test("validasi kegiatan NOC: tanggal, nama wajib, lokasi opsional dinormalisasi", () => {
  const valid = createNocActivitySchema.parse({
    activityDate: "2026-12-18",
    title: "  Instalasi Jaringan di SD Negeri 1  ",
    location: "  Sidoarjo  ",
    description: "  Konfigurasi Jaringan SD Negeri 1  ",
    status: "SELESAI",
  });

  assert.equal(valid.activityDate, "2026-12-18");
  assert.equal(valid.title, "Instalasi Jaringan di SD Negeri 1");
  assert.equal(valid.location, "Sidoarjo");
  assert.equal(valid.description, "Konfigurasi Jaringan SD Negeri 1");
  assert.equal(valid.status, "SELESAI");

  const withoutOptional = createNocActivitySchema.parse({
    activityDate: "2026-12-18",
    title: "Maintenance ODP",
    location: "",
    description: "",
  });
  assert.equal(withoutOptional.location, null);
  assert.equal(withoutOptional.description, null);
  assert.equal(withoutOptional.status, "BERLANGSUNG");

  assert.equal(
    createNocActivitySchema.safeParse({
      activityDate: "2026-12-18",
      title: "Instalasi",
      status: "DIBATALKAN",
    }).success,
    false
  );

  assert.equal(
    createNocActivitySchema.safeParse({
      activityDate: "2026-02-30",
      title: "Instalasi",
    }).success,
    false
  );

  assert.equal(
    createNocActivitySchema.safeParse({
      activityDate: "2026-12-18",
      title: " ",
    }).success,
    false
  );

  assert.equal(
    updateNocActivitySchema.safeParse({
      activityDate: "18-12-2026",
      title: "Instalasi",
    }).success,
    false
  );
});

test("validasi pekerjaan NOC: kegiatan wajib dipilih, uraian wajib, banyak IP & perangkat", () => {
  const valid = createNocReportSchema.parse({
    activityId: ACTIVITY_ID,
    workDescription: "  Konfigurasi VLAN 513  ",
    ipAddresses: [
      "  10.20.0.5  ",
      "10.20.0.5",
      "",
      "2001:db8::1",
      "10.20.0.5/24",
      "2001:db8::/64",
    ],
    devices: ["  Switch Management  ", "Switch Management", "  ", "Mikrotik Core"],
    revisionNote: "",
  });

  assert.equal(valid.activityId, ACTIVITY_ID);
  assert.equal(valid.workDescription, "Konfigurasi VLAN 513");
  assert.deepEqual(valid.ipAddresses, [
    "10.20.0.5",
    "2001:db8::1",
    "10.20.0.5/24",
    "2001:db8::/64",
  ]);
  assert.deepEqual(valid.devices, ["Switch Management", "Mikrotik Core"]);
  assert.equal(valid.revisionNote, null);

  const withoutOptional = createNocReportSchema.parse({
    activityId: ACTIVITY_ID,
    workDescription: "Troubleshooting jaringan",
  });
  assert.deepEqual(withoutOptional.ipAddresses, []);
  assert.deepEqual(withoutOptional.devices, []);

  assert.equal(
    createNocReportSchema.safeParse({
      workflow: "tanpa kegiatan",
      workDescription: "Instalasi",
    }).success,
    false
  );

  assert.equal(
    createNocReportSchema.safeParse({
      activityId: "bukan-uuid",
      workDescription: "Instalasi",
    }).success,
    false
  );

  assert.equal(
    createNocReportSchema.safeParse({
      activityId: ACTIVITY_ID,
      workDescription: " ",
    }).success,
    false
  );

  assert.equal(
    createNocReportSchema.safeParse({
      activityId: ACTIVITY_ID,
      workDescription: "Instalasi",
      ipAddresses: ["10.20.0.5", "999.1.1.1"],
    }).success,
    false
  );

  assert.equal(
    createNocReportSchema.safeParse({
      activityId: ACTIVITY_ID,
      workDescription: "Instalasi",
      ipAddresses: ["bukan-ip"],
    }).success,
    false
  );

  const invalidPrefix = createNocReportSchema.safeParse({
    activityId: ACTIVITY_ID,
    workDescription: "Instalasi",
    ipAddresses: ["10.20.0.5/33"],
  });
  assert.equal(invalidPrefix.success, false);
  assert.match(
    invalidPrefix.error.issues[0].message,
    /Format IP Address tidak valid: "10\.20\.0\.5\/33"/
  );

  assert.equal(
    createNocReportSchema.safeParse({
      activityId: ACTIVITY_ID,
      workDescription: "Instalasi",
      ipAddresses: ["x".repeat(65)],
    }).success,
    false
  );

  assert.equal(
    createNocReportSchema.safeParse({
      activityId: ACTIVITY_ID,
      workDescription: "Instalasi",
      devices: ["x".repeat(101)],
    }).success,
    false
  );
});
