import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  addTicketTechnician,
  completeTicket,
  getTicketDetail,
  getTicketHandoverOptions,
  handoverTicket,
  listTickets,
  updateTicket,
  updateTicketNotes,
} from "@/lib/ticket-service";
import { getPeriodKey } from "@/lib/ticket-period";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

const RUN_ID = `TEST-HO-${Date.now()}`;
const cleanup = { ticketIds: [], userIds: [] };

function technicianActor(user) {
  return {
    id: user.id,
    name: user.name,
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_TAKE,
      PERMISSIONS.TICKETS_COMPLETE,
    ],
  };
}

test.after(async () => {
  await prisma.ticket.deleteMany({ where: { id: { in: cleanup.ticketIds } } });
  await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
  await prisma.$disconnect();
});

test("handover tiket: hanya teknisi, riwayat dan catatan tersimpan", async () => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

  const technicianRole = await prisma.role.findUnique({
    where: { name: ROLES.TEKNISI },
    select: { id: true },
  });
  const helpdeskRole = await prisma.role.findUnique({
    where: { name: ROLES.HELPDESK },
    select: { id: true },
  });
  assert.ok(technicianRole, "Role TEKNISI harus ada di database.");
  assert.ok(helpdeskRole, "Role HELPDESK harus ada di database.");

  const techA = await prisma.user.create({
    data: {
      name: `${RUN_ID}-TECH-A`,
      email: `${RUN_ID.toLowerCase()}-a@test.local`,
      password: "not-used-in-test",
      roleId: technicianRole.id,
    },
    select: { id: true, name: true },
  });
  const techB = await prisma.user.create({
    data: {
      name: `${RUN_ID}-TECH-B`,
      email: `${RUN_ID.toLowerCase()}-b@test.local`,
      password: "not-used-in-test",
      roleId: technicianRole.id,
    },
    select: { id: true, name: true },
  });
  const helpdesk = await prisma.user.create({
    data: {
      name: `${RUN_ID}-HELPDESK`,
      email: `${RUN_ID.toLowerCase()}-hd@test.local`,
      password: "not-used-in-test",
      roleId: helpdeskRole.id,
    },
    select: { id: true, name: true },
  });
  cleanup.userIds.push(techA.id, techB.id, helpdesk.id);

  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-1`,
      periodKey: getPeriodKey(new Date()),
      type: "LAPORAN_KHUSUS",
      status: "PROSES",
      customerName: "Test Customer Handover",
      createdById: creator.id,
      assignments: {
        create: {
          technicianId: techA.id,
          status: "DIAMBIL",
          acceptedAt: new Date(),
        },
      },
    },
    select: { id: true },
  });
  cleanup.ticketIds.push(ticket.id);

  const actorA = technicianActor(techA);
  const actorB = technicianActor(techB);
  const helpdeskActor = {
    id: helpdesk.id,
    name: helpdesk.name,
    roleName: ROLES.HELPDESK,
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_TAKE,
      PERMISSIONS.TICKETS_COMPLETE,
    ],
  };

  // Petugas yang tidak sedang menangani tiket tidak boleh melakukan handover.
  await assert.rejects(
    handoverTicket({
      actor: helpdeskActor,
      ticketId: ticket.id,
      targetUserId: techB.id,
      notes: "tidak boleh",
      meta: {},
    }),
    (error) => error.statusCode === 403
  );

  // Tujuan handover harus role TEKNISI.
  await assert.rejects(
    handoverTicket({
      actor: actorA,
      ticketId: ticket.id,
      targetUserId: helpdesk.id,
      notes: "tidak boleh",
      meta: {},
    }),
    (error) => error.statusCode === 400
  );

  // Handover A -> B
  await handoverTicket({
    actor: actorA,
    ticketId: ticket.id,
    targetUserId: techB.id,
    notes: "kendala badai",
    meta: {},
  });

  let assignments = await prisma.ticketAssignment.findMany({
    where: { ticketId: ticket.id },
    orderBy: { assignedAt: "asc" },
    select: { technicianId: true, status: true, notes: true },
  });
  const assignmentA = assignments.find((a) => a.technicianId === techA.id);
  const assignmentB = assignments.find((a) => a.technicianId === techB.id);
  assert.equal(assignmentA.status, "DIBATALKAN");
  assert.equal(assignmentB.status, "DIAMBIL");
  assert.equal(assignmentB.notes, "kendala badai");

  let activePics = await prisma.ticketAssignment.findMany({
    where: { ticketId: ticket.id, status: "DIAMBIL" },
    select: { technicianId: true },
  });
  assert.equal(activePics.length, 1);
  assert.equal(activePics[0].technicianId, techB.id);

  // Riwayat teknisi dan catatan serah terima tetap tersimpan di detail.
  const detailB = await getTicketDetail({ user: actorB, ticketId: ticket.id });
  assert.equal(detailB.hasHandover, true);
  assert.equal(detailB.assignments.length, 2);
  assert.equal(
    detailB.assignments.find((a) => a.technicianId === techB.id).notes,
    "kendala badai"
  );
  assert.ok(
    detailB.activities.some((a) => a.action === "SERAH_TERIMA_TIKET"),
    "Aktivitas handover harus tercatat."
  );

  // Teknisi asal tetap dapat melihat detail dan tiket di Tiket Saya (read-only).
  const detailA = await getTicketDetail({ user: actorA, ticketId: ticket.id });
  assert.equal(detailA.id, ticket.id);
  const listA = await listTickets({ user: actorA, scope: "mine", limit: 20 });
  assert.ok(listA.items.some((item) => item.id === ticket.id));
  assert.equal(
    listA.items.find((item) => item.id === ticket.id).hasHandover,
    true
  );
  const listAll = await listTickets({
    user: helpdeskActor,
    scope: "all",
    limit: 20,
  });
  assert.equal(
    listAll.items.find((item) => item.id === ticket.id).hasHandover,
    true
  );

  // Teknisi asal tidak dapat mengubah tiket lewat API/service setelah handover.
  await assert.rejects(
    updateTicketNotes({
      actor: actorA,
      ticketId: ticket.id,
      generalNotes: "ubah catatan",
      meta: {},
    }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    completeTicket({
      actor: actorA,
      ticketId: ticket.id,
      confirmNoMaterial: true,
      noMaterialNote: "selesai",
      latitude: -6.2,
      longitude: 106.8,
      meta: {},
    }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    updateTicket({
      actor: actorA,
      ticketId: ticket.id,
      data: {},
      meta: {},
    }),
    (error) => error.statusCode === 400 || error.statusCode === 403
  );
  await assert.rejects(
    addTicketTechnician({
      actor: actorA,
      ticketId: ticket.id,
      technicianId: helpdesk.id,
      meta: {},
    }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    handoverTicket({
      actor: actorA,
      ticketId: ticket.id,
      targetUserId: techB.id,
      notes: "lagi",
      meta: {},
    }),
    (error) => error.statusCode === 403
  );

  // Handover balik B -> A tetap menyimpan seluruh riwayat aktivitas.
  await handoverTicket({
    actor: actorB,
    ticketId: ticket.id,
    targetUserId: techA.id,
    notes: "lanjutkan shift",
    meta: {},
  });

  const activities = await prisma.ticketActivity.findMany({
    where: { ticketId: ticket.id, action: "SERAH_TERIMA_TIKET" },
    orderBy: { createdAt: "asc" },
    select: { description: true },
  });
  assert.equal(activities.length, 2);
  assert.match(activities[0].description, /kendala badai/);
  assert.match(activities[1].description, /lanjutkan shift/);

  activePics = await prisma.ticketAssignment.findMany({
    where: { ticketId: ticket.id, status: "DIAMBIL" },
    select: { technicianId: true },
  });
  assert.equal(activePics.length, 1);
  assert.equal(activePics[0].technicianId, techA.id);

  assignments = await prisma.ticketAssignment.findMany({
    where: { ticketId: ticket.id },
    select: { technicianId: true, status: true },
  });
  assert.equal(assignments.length, 2);
  assert.equal(
    assignments.find((a) => a.technicianId === techB.id).status,
    "DIBATALKAN"
  );
});

test("handover tiket oleh HELPDESK ke Helpdesk lain lalu ke Teknisi", async () => {
  const creator = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(creator, "Butuh minimal satu user di database untuk pengujian.");

  const roles = await prisma.role.findMany({
    where: { name: { in: [ROLES.HELPDESK, ROLES.TEKNISI] } },
    select: { id: true, name: true },
  });
  const helpdeskRole = roles.find((role) => role.name === ROLES.HELPDESK);
  const technicianRole = roles.find((role) => role.name === ROLES.TEKNISI);
  assert.ok(helpdeskRole, "Role HELPDESK harus ada di database.");
  assert.ok(technicianRole, "Role TEKNISI harus ada di database.");

  const makeUser = async (label, roleId) => {
    const user = await prisma.user.create({
      data: {
        name: `${RUN_ID}-${label}`,
        email: `${RUN_ID.toLowerCase()}-${label.toLowerCase()}@test.local`,
        password: "not-used-in-test",
        roleId,
      },
      select: { id: true, name: true },
    });
    cleanup.userIds.push(user.id);
    return user;
  };

  const helpdesk1 = await makeUser("HD1", helpdeskRole.id);
  const helpdesk2 = await makeUser("HD2", helpdeskRole.id);
  const techC = await makeUser("TECHC", technicianRole.id);

  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber: `${RUN_ID}-HD-1`,
      periodKey: getPeriodKey(new Date()),
      type: "LAPORAN_KHUSUS",
      status: "PROSES",
      customerName: "Test Customer Handover Helpdesk",
      createdById: creator.id,
      assignments: {
        create: {
          technicianId: helpdesk1.id,
          status: "DIAMBIL",
          acceptedAt: new Date(),
        },
      },
    },
    select: { id: true },
  });
  cleanup.ticketIds.push(ticket.id);

  const actorH1 = {
    id: helpdesk1.id,
    name: helpdesk1.name,
    roleName: ROLES.HELPDESK,
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_TAKE,
      PERMISSIONS.TICKETS_COMPLETE,
    ],
  };
  const actorH2 = {
    id: helpdesk2.id,
    name: helpdesk2.name,
    roleName: ROLES.HELPDESK,
    permissions: actorH1.permissions,
  };
  const actorTechC = {
    id: techC.id,
    name: techC.name,
    roleName: ROLES.TEKNISI,
    permissions: [
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
      PERMISSIONS.TICKETS_TAKE,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_COMPLETE,
    ],
  };

  // Scope "Tiket Saya" untuk Helpdesk (yang punya tickets.view) tetap terfilter.
  const h1MineBefore = await listTickets({
    user: actorH1,
    scope: "mine",
    limit: 50,
  });
  assert.ok(h1MineBefore.items.some((item) => item.id === ticket.id));
  const h2MineBefore = await listTickets({
    user: actorH2,
    scope: "mine",
    limit: 50,
  });
  assert.equal(h2MineBefore.items.some((item) => item.id === ticket.id), false);
  const h2AllBefore = await listTickets({
    user: actorH2,
    scope: "all",
    limit: 50,
  });
  assert.ok(h2AllBefore.items.some((item) => item.id === ticket.id));
  assert.ok(h2AllBefore.summary.total >= h1MineBefore.summary.total);

  // Opsi tujuan Helpdesk: Helpdesk lain dan Teknisi.
  const helpdeskOptions = await getTicketHandoverOptions({
    search: RUN_ID,
    actorRoleName: ROLES.HELPDESK,
  });
  const helpdeskOptionIds = helpdeskOptions.map((user) => user.id);
  assert.ok(helpdeskOptionIds.includes(helpdesk2.id));
  assert.ok(helpdeskOptionIds.includes(techC.id));

  // Opsi tujuan Teknisi tetap hanya Teknisi.
  const techOptions = await getTicketHandoverOptions({
    search: RUN_ID,
    actorRoleName: ROLES.TEKNISI,
  });
  const techOptionIds = techOptions.map((user) => user.id);
  assert.ok(techOptionIds.includes(techC.id));
  assert.equal(techOptionIds.includes(helpdesk2.id), false);

  // Helpdesk -> Helpdesk lain.
  const first = await handoverTicket({
    actor: actorH1,
    ticketId: ticket.id,
    targetUserId: helpdesk2.id,
    notes: "alih shift helpdesk",
    meta: {},
  });
  assert.equal(first.toRoleName, ROLES.HELPDESK);

  let assignments = await prisma.ticketAssignment.findMany({
    where: { ticketId: ticket.id },
    orderBy: { assignedAt: "asc" },
    select: { technicianId: true, status: true },
  });
  assert.equal(
    assignments.find((a) => a.technicianId === helpdesk1.id).status,
    "DIBATALKAN"
  );
  assert.equal(
    assignments.find((a) => a.technicianId === helpdesk2.id).status,
    "DIAMBIL"
  );

  const h2MineAfterReceive = await listTickets({
    user: actorH2,
    scope: "mine",
    limit: 50,
  });
  assert.ok(
    h2MineAfterReceive.items.some((item) => item.id === ticket.id),
    "Tiket yang diterima Helpdesk harus muncul di Tiket Saya."
  );
  assert.ok(h2MineAfterReceive.summary.total >= 1);

  // Helpdesk -> Teknisi.
  const second = await handoverTicket({
    actor: actorH2,
    ticketId: ticket.id,
    targetUserId: techC.id,
    notes: "butuh penanganan teknisi",
    meta: {},
  });
  assert.equal(second.toRoleName, ROLES.TEKNISI);

  assignments = await prisma.ticketAssignment.findMany({
    where: { ticketId: ticket.id },
    orderBy: { assignedAt: "asc" },
    select: { technicianId: true, status: true },
  });
  assert.equal(
    assignments.find((a) => a.technicianId === helpdesk2.id).status,
    "DIBATALKAN"
  );
  assert.equal(
    assignments.find((a) => a.technicianId === techC.id).status,
    "DIAMBIL"
  );

  const techMineAfterReceive = await listTickets({
    user: actorTechC,
    scope: "mine",
    limit: 50,
  });
  assert.ok(
    techMineAfterReceive.items.some((item) => item.id === ticket.id),
    "Tiket yang diterima Teknisi harus muncul di Tiket Saya."
  );

  // Teknisi tetap tidak boleh handover ke Helpdesk.
  await assert.rejects(
    handoverTicket({
      actor: actorTechC,
      ticketId: ticket.id,
      targetUserId: helpdesk1.id,
      notes: "tidak boleh",
      meta: {},
    }),
    (error) => error.statusCode === 400
  );

  const activities = await prisma.ticketActivity.findMany({
    where: { ticketId: ticket.id, action: "SERAH_TERIMA_TIKET" },
    select: { description: true },
  });
  assert.equal(activities.length, 2);
  assert.ok(
    activities.some((activity) => activity.description.includes("(HELPDESK)"))
  );
  assert.ok(
    activities.some((activity) => activity.description.includes("(TEKNISI)"))
  );
});
