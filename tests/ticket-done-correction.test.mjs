import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { getPeriodKey } from "@/lib/ticket-period";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";
import {
  updateTicket,
  updateTicketNotes,
} from "@/lib/ticket-service";

const RUN_ID = `TEST-DONE-CORR-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  customerIds: [],
  auditEntityIds: [],
  userIds: [],
};

test.after(async () => {
  await prisma.auditLog.deleteMany({
    where: { entityId: { in: cleanup.auditEntityIds } },
  });
  await prisma.ticket.deleteMany({
    where: { id: { in: cleanup.ticketIds } },
  });
  await prisma.customer.deleteMany({
    where: { id: { in: cleanup.customerIds } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: cleanup.userIds } },
  });
  await prisma.$disconnect();
});

test("koreksi tiket DONE hanya untuk Helpdesk/Super Admin, wajib alasan, dan tercatat audit", async () => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user untuk pengujian koreksi tiket DONE.");

  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.HELPDESK].includes(
      PERMISSIONS.TICKETS_UPDATE_DONE
    ),
    true
  );
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.NOC].includes(PERMISSIONS.TICKETS_UPDATE_DONE),
    false
  );
  assert.equal(
    ROLE_PERMISSIONS_MAP[ROLES.TEKNISI].includes(
      PERMISSIONS.TICKETS_UPDATE_DONE
    ),
    false
  );

  const customer = await prisma.customer.create({
    data: { name: `${RUN_ID} Pelanggan` },
    select: { id: true, name: true },
  });
  cleanup.customerIds.push(customer.id);

  const ticketId = randomUUID();
  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-DONE`,
      periodKey: getPeriodKey(new Date()),
      type: "MAINTENANCE",
      status: "DONE",
      customerId: customer.id,
      customerName: customer.name,
      generalNotes: "Catatan awal",
      createdById: user.id,
      completedAt: new Date(),
      maintenance: {
        create: {
          kendala: `${RUN_ID} Kendala Lama`,
          keterangan: "Keterangan lama",
        },
      },
    },
  });
  cleanup.ticketIds.push(ticketId);
  cleanup.auditEntityIds.push(ticketId);

  const helpdesk = {
    id: user.id,
    name: "Test Helpdesk",
    roleName: ROLES.HELPDESK,
    permissions: [...ROLE_PERMISSIONS_MAP[ROLES.HELPDESK]],
  };
  const superAdmin = {
    id: user.id,
    name: "Test Super Admin",
    roleName: ROLES.SUPER_ADMIN,
    permissions: Object.values(PERMISSIONS),
  };
  const technician = {
    id: user.id,
    name: "Test Technician",
    roleName: ROLES.TEKNISI,
    permissions: [PERMISSIONS.TICKETS_UPDATE],
  };
  const noc = {
    id: user.id,
    name: "Test NOC",
    roleName: ROLES.NOC,
    permissions: [PERMISSIONS.TICKETS_UPDATE],
  };

  // Teknisi dan NOC tetap ditolak mengoreksi tiket DONE.
  for (const actor of [technician, noc]) {
    await assert.rejects(
      updateTicket({
        actor,
        ticketId,
        data: {
          type: "MAINTENANCE",
          customerId: customer.id,
          correctionReason: "Tidak berhak",
        },
        meta: {},
      }),
      (error) => error.statusCode === 409
    );
  }

  // Alasan koreksi wajib untuk tiket DONE.
  await assert.rejects(
    updateTicket({
      actor: helpdesk,
      ticketId,
      data: {
        type: "MAINTENANCE",
        customerId: customer.id,
        kendala: "Kendala baru",
      },
      meta: {},
    }),
    (error) =>
      error.statusCode === 400 && /Alasan koreksi wajib diisi/.test(error.message)
  );

  const updated = await updateTicket({
    actor: helpdesk,
    ticketId,
    data: {
      type: "MAINTENANCE",
      customerId: customer.id,
      kendala: "Kendala Koreksi",
      keterangan: "Keterangan Koreksi",
      generalNotes: "Catatan Koreksi",
      correctionReason: "Salah input teknisi",
    },
    meta: {},
  });
  assert.equal(updated.status, "DONE");
  assert.equal(updated.maintenance?.kendala, "Kendala Koreksi");
  assert.equal(updated.maintenance?.keterangan, "Keterangan Koreksi");
  assert.equal(updated.generalNotes, "Catatan Koreksi");

  const audit = await prisma.auditLog.findFirst({
    where: {
      entityId: ticketId,
      action: "TICKET_CORRECTED_AFTER_DONE",
    },
    select: { oldData: true, newData: true },
  });
  assert.ok(audit);
  assert.equal(audit.oldData.kendala, `${RUN_ID} Kendala Lama`);
  assert.equal(audit.newData.kendala, "Kendala Koreksi");
  assert.equal(audit.newData.correctionReason, "Salah input teknisi");
  assert.ok(Array.isArray(audit.newData.changedFields));

  const activity = await prisma.ticketActivity.findFirst({
    where: { ticketId, action: "TIKET_DIKOREKSI_SETELAH_DONE" },
    select: { description: true },
  });
  assert.ok(activity);
  assert.match(activity.description, /Salah input teknisi/);

  // Catatan Pekerjaan setelah DONE juga wajib alasan.
  await assert.rejects(
    updateTicketNotes({
      actor: helpdesk,
      ticketId,
      generalNotes: "Catatan koreksi",
      meta: {},
    }),
    (error) =>
      error.statusCode === 400 && /Alasan koreksi wajib diisi/.test(error.message)
  );

  const notesUpdated = await updateTicketNotes({
    actor: helpdesk,
    ticketId,
    generalNotes: "Catatan Koreksi Setelah DONE",
    correctionReason: "Koreksi catatan teknisi",
    meta: {},
  });
  assert.equal(notesUpdated.generalNotes, "Catatan Koreksi Setelah DONE");

  const notesAudit = await prisma.auditLog.findFirst({
    where: {
      entityId: ticketId,
      action: "TICKET_NOTES_CORRECTED_AFTER_DONE",
    },
    select: { oldData: true, newData: true },
  });
  assert.ok(notesAudit);
  assert.equal(notesAudit.oldData.generalNotes, "Catatan Koreksi");
  assert.equal(notesAudit.newData.generalNotes, "Catatan Koreksi Setelah DONE");
  assert.equal(notesAudit.newData.correctionReason, "Koreksi catatan teknisi");

  // SUPER ADMIN juga dapat mengoreksi tiket DONE.
  const superUpdated = await updateTicketNotes({
    actor: superAdmin,
    ticketId,
    generalNotes: "Catatan Koreksi Super Admin",
    correctionReason: "Verifikasi super admin",
    meta: {},
  });
  assert.equal(superUpdated.generalNotes, "Catatan Koreksi Super Admin");

  // Pastikan status, material, dan bukti tetap tidak berubah oleh koreksi.
  const stored = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: {
      status: true,
      customerId: true,
      _count: { select: { materialUsages: true, evidences: true } },
    },
  });
  assert.equal(stored.status, "DONE");
  assert.equal(stored.customerId, customer.id);
  assert.equal(stored._count.materialUsages, 0);
  assert.equal(stored._count.evidences, 0);
});

test("koreksi tiket DONE dapat mengedit dan menambah petugas lewat form koreksi", async () => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user untuk pengujian koreksi petugas.");

  const technicianRole = await prisma.role.findUnique({
    where: { name: ROLES.TEKNISI },
    select: { id: true },
  });
  assert.ok(technicianRole, "Role TEKNISI harus ada di database.");

  const makeTech = async (suffix) => {
    const user = await prisma.user.create({
      data: {
        name: `${RUN_ID}-EDIT-${suffix}`,
        email: `${RUN_ID.toLowerCase()}-edit-${suffix.toLowerCase()}@test.local`,
        password: "not-used-in-test",
        roleId: technicianRole.id,
      },
      select: { id: true, name: true },
    });
    cleanup.userIds.push(user.id);
    return user;
  };
  const tech1 = await makeTech("A");
  const tech2 = await makeTech("B");
  const tech3 = await makeTech("C");

  const customer = await prisma.customer.create({
    data: { name: `${RUN_ID} Pelanggan Edit Teknisi` },
    select: { id: true, name: true },
  });
  cleanup.customerIds.push(customer.id);

  const ticketId = randomUUID();
  await prisma.ticket.create({
    data: {
      id: ticketId,
      ticketNumber: `${RUN_ID}-DONE-EDIT`,
      periodKey: getPeriodKey(new Date()),
      type: "MAINTENANCE",
      status: "DONE",
      customerId: customer.id,
      customerName: customer.name,
      createdById: creator.id,
      completedAt: new Date(),
      maintenance: { create: { kendala: "Kendala awal" } },
      assignments: {
        create: {
          technicianId: tech1.id,
          status: "SELESAI",
          acceptedAt: new Date(),
          completedAt: new Date(),
        },
      },
    },
  });
  cleanup.ticketIds.push(ticketId);
  cleanup.auditEntityIds.push(ticketId);

  const helpdesk = {
    id: creator.id,
    name: "Test Helpdesk",
    roleName: ROLES.HELPDESK,
    permissions: [...ROLE_PERMISSIONS_MAP[ROLES.HELPDESK]],
  };

  // Ganti teknisi lama dengan teknisi lain.
  const replaced = await updateTicket({
    actor: helpdesk,
    ticketId,
    data: {
      type: "MAINTENANCE",
      customerId: customer.id,
      kendala: "Kendala awal",
      technicianIds: [tech2.id],
      correctionReason: "Salah pilih teknisi",
    },
    meta: {},
  });
  assert.deepEqual(
    replaced.assignments.map((assignment) => ({
      technicianId: assignment.technicianId,
      status: assignment.status,
    })),
    [{ technicianId: tech2.id, status: "SELESAI" }]
  );

  // Tambah teknisi kedua melalui field yang sama (assigneeId juga didukung).
  const added = await updateTicket({
    actor: helpdesk,
    ticketId,
    data: {
      type: "MAINTENANCE",
      customerId: customer.id,
      kendala: "Kendala awal",
      technicianIds: [tech2.id, tech3.id],
      correctionReason: "Tambah teknisi pelaksana",
    },
    meta: {},
  });
  assert.deepEqual(
    added.assignments
      .map((assignment) => assignment.technicianId)
      .sort(),
    [tech2.id, tech3.id].sort()
  );
  assert.ok(added.assignments.every((a) => a.status === "SELESAI"));

  const editedViaAssignee = await updateTicket({
    actor: helpdesk,
    ticketId,
    data: {
      type: "MAINTENANCE",
      customerId: customer.id,
      kendala: "Kendala awal",
      assigneeId: tech1.id,
      correctionReason: "Kembalikan teknisi awal",
    },
    meta: {},
  });
  assert.deepEqual(
    editedViaAssignee.assignments.map((a) => a.technicianId),
    [tech1.id]
  );

  // Daftar kosong ditolak dan tidak menghapus petugas.
  await assert.rejects(
    updateTicket({
      actor: helpdesk,
      ticketId,
      data: {
        type: "MAINTENANCE",
        customerId: customer.id,
        kendala: "Kendala awal",
        technicianIds: [],
        correctionReason: "Hapus semua",
      },
      meta: {},
    }),
    (error) =>
      error.statusCode === 400 && /minimal satu petugas/i.test(error.message)
  );

  const activity = await prisma.ticketActivity.findFirst({
    where: { ticketId, action: "TEKNISI_DIPERBARUI" },
    orderBy: { createdAt: "desc" },
    select: { description: true },
  });
  assert.ok(activity);
  assert.match(activity.description, /Kembalikan teknisi awal/);

  const stored = await prisma.ticketAssignment.findMany({
    where: { ticketId },
    select: { technicianId: true, status: true },
  });
  assert.deepEqual(stored, [{ technicianId: tech1.id, status: "SELESAI" }]);
});
