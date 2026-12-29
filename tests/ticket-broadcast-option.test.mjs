import "dotenv/config";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { createTicket } from "@/lib/ticket-service";
import { cancelTicketWithAudit } from "@/lib/ticket-cancel-service";
import { createTicketSchema } from "@/lib/validations/ticket";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

const RUN_ID = `TEST-BROADCAST-${Date.now()}`;
const cleanup = {
  ticketIds: [],
  customerIds: [],
  userIds: [],
};

test.after(async () => {
  await prisma.notification.deleteMany({
    where: { ticketId: { in: cleanup.ticketIds } },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityId: { in: cleanup.ticketIds } },
        { entityId: { in: cleanup.customerIds } },
        { entityId: { in: cleanup.userIds } },
      ],
    },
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

async function startStubServer(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function readJsonBody(request) {
  return new Promise((resolve) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
    });
    request.on("end", () => resolve(JSON.parse(raw || "{}")));
  });
}

async function requiredRole(name) {
  const role = await prisma.role.findUnique({
    where: { name },
    select: { id: true },
  });
  assert.ok(role, `Role ${name} harus tersedia di database.`);
  return role;
}

test("validasi broadcastEnabled: default true untuk tiga jenis tiket, Terminasi tidak menerima field", () => {
  const baseNonTermination = {
    customerId: randomUUID(),
  };

  for (const payload of [
    {
      type: "MAINTENANCE",
      ...baseNonTermination,
    },
    {
      type: "LAPORAN_KHUSUS",
      ...baseNonTermination,
    },
    {
      type: "INSTALASI",
      customerName: `${RUN_ID} Pelanggan`,
      packageId: randomUUID(),
    },
  ]) {
    const defaulted = createTicketSchema.parse(payload);
    assert.equal(
      defaulted.broadcastEnabled,
      true,
      `${payload.type} tanpa field harus default true`
    );

    const disabled = createTicketSchema.parse({
      ...payload,
      broadcastEnabled: false,
    });
    assert.equal(disabled.broadcastEnabled, false, payload.type);

    const enabled = createTicketSchema.safeParse({
      ...payload,
      broadcastEnabled: "false",
    });
    assert.equal(enabled.success, false, `${payload.type} harus menolak non-boolean`);
  }

  const termination = createTicketSchema.parse({
    type: "TERMINASI",
    aktivitas: `${RUN_ID} Pembukaan Jalur`,
    broadcastEnabled: false,
  });
  assert.equal("broadcastEnabled" in termination, false);

  const terminationNonBoolean = createTicketSchema.safeParse({
    type: "TERMINASI",
    aktivitas: `${RUN_ID} Pembukaan Jalur`,
    broadcastEnabled: "false",
  });
  assert.equal(terminationNonBoolean.success, true);
  assert.equal("broadcastEnabled" in terminationNonBoolean.data, false);
});

test("createTicket menghormati opsi broadcast: nonaktif tetap Telegram tanpa WhatsApp, in-app tetap; aktif dan Terminasi mengirim keduanya", async () => {
  const keys = [
    "OPS_NOTIFIER_URL",
    "OPS_NOTIFIER_API_TOKEN",
    "OPS_NOTIFIER_SEND_TIMEOUT_MS",
    "WA_NOTIFIER_URL",
    "WA_NOTIFIER_API_TOKEN",
    "WA_NOTIFIER_SEND_TIMEOUT_MS",
    "NODE_TEST_CONTEXT",
    "OPS_NOTIFIER_DISABLED",
    "WA_NOTIFIER_DISABLED",
    "APP_BASE_URL",
  ];
  const originals = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const requests = [];
  const stub = await startStubServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/status") {
      requests.push({ method: "GET", url: "/status" });
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "connected", lastSentAt: null }));
      return;
    }
    const body = await readJsonBody(request);
    requests.push({ method: request.method, url: request.url, body });
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        status: "sent",
        channel: body.channel,
        messageId: `MSG-${requests.length}`,
        sentAt: "2026-12-24T04:15:02.418Z",
      })
    );
  });

  try {
    for (const key of keys) delete process.env[key];
    process.env.OPS_NOTIFIER_URL = stub.url;
    process.env.OPS_NOTIFIER_API_TOKEN = "test-token";
    process.env.APP_BASE_URL = "https://ops.example.com";

    const [technicianRole, helpdeskRole] = await Promise.all([
      requiredRole(ROLES.TEKNISI),
      requiredRole(ROLES.HELPDESK),
    ]);
    const technician = await prisma.user.create({
      data: {
        name: `${RUN_ID}-TECH`,
        email: `${RUN_ID.toLowerCase()}-tech@test.local`,
        password: "not-used-in-test",
        isActive: true,
        roleId: technicianRole.id,
      },
      select: { id: true, name: true },
    });
    cleanup.userIds.push(technician.id);
    const helpdesk = await prisma.user.create({
      data: {
        name: `${RUN_ID}-HELPDESK`,
        email: `${RUN_ID.toLowerCase()}-helpdesk@test.local`,
        password: "not-used-in-test",
        isActive: true,
        roleId: helpdeskRole.id,
      },
      select: { id: true, name: true },
    });
    cleanup.userIds.push(helpdesk.id);

    const customer = await prisma.customer.create({
      data: {
        name: `${RUN_ID} Customer`,
        phone: "081234567890",
      },
      select: { id: true },
    });
    cleanup.customerIds.push(customer.id);

    const helpdeskActor = {
      id: helpdesk.id,
      name: helpdesk.name,
      roleName: ROLES.HELPDESK,
      permissions: [
        PERMISSIONS.TICKETS_CREATE,
        PERMISSIONS.TICKETS_VIEW,
        PERMISSIONS.TICKETS_UPDATE,
      ],
    };

    // Nonaktif: tidak ada request broadcast keluar, notifikasi in-app tetap.
    requests.length = 0;
    const disabledTicket = await createTicket({
      actor: helpdeskActor,
      data: createTicketSchema.parse({
        type: "MAINTENANCE",
        customerId: customer.id,
        kendala: `${RUN_ID} Gangguan`,
        assigneeId: technician.id,
        broadcastEnabled: false,
      }),
      meta: {},
    });
    cleanup.ticketIds.push(disabledTicket.id);

    assert.equal(disabledTicket.broadcastEnabled, false);
    const disabledSends = requests.filter(
      (entry) => entry.method === "POST" && entry.url === "/send"
    );
    assert.equal(
      disabledSends.length,
      1,
      "broadcast nonaktif tetap mengirim Telegram tanpa WhatsApp"
    );
    assert.equal(disabledSends[0].body.channel, "telegram");
    assert.equal(
      requests.some((entry) => entry.body?.channel === "whatsapp"),
      false
    );

    const storedDisabled = await prisma.ticket.findUnique({
      where: { id: disabledTicket.id },
      select: { broadcastEnabled: true },
    });
    assert.equal(storedDisabled.broadcastEnabled, false);

    const auditDisabled = await prisma.auditLog.findFirst({
      where: { entityId: disabledTicket.id, action: "TICKET_CREATED" },
      select: { newData: true },
    });
    assert.equal(auditDisabled.newData.broadcastEnabled, false);

    const notificationsDisabled = await prisma.notification.findMany({
      where: { ticketId: disabledTicket.id },
      select: { userId: true, title: true },
    });
    assert.ok(
      notificationsDisabled.some(
        (notification) =>
          notification.userId === technician.id &&
          notification.title === "Ditugaskan ke Tiket"
      ),
      "notifikasi in-app penugasan harus tetap terbentuk"
    );

    // Aktif/default: broadcast Telegram + WhatsApp terkirim.
    requests.length = 0;
    const enabledTicket = await createTicket({
      actor: helpdeskActor,
      data: createTicketSchema.parse({
        type: "LAPORAN_KHUSUS",
        customerId: customer.id,
        layanan: "Update Data",
        assigneeId: technician.id,
      }),
      meta: {},
    });
    cleanup.ticketIds.push(enabledTicket.id);

    assert.equal(enabledTicket.broadcastEnabled, true);
    const statusCalls = requests.filter(
      (entry) => entry.method === "GET" && entry.url === "/status"
    );
    const sendCalls = requests.filter(
      (entry) => entry.method === "POST" && entry.url === "/send"
    );
    assert.equal(statusCalls.length, 1);
    assert.equal(sendCalls.length, 2);
    assert.deepEqual(
      sendCalls.map((entry) => entry.body.channel).sort(),
      ["telegram", "whatsapp"]
    );

    const storedEnabled = await prisma.ticket.findUnique({
      where: { id: enabledTicket.id },
      select: { broadcastEnabled: true },
    });
    assert.equal(storedEnabled.broadcastEnabled, true);

    // Terminasi tidak menerima field dan tetap selalu broadcast.
    requests.length = 0;
    const terminationTicket = await createTicket({
      actor: helpdeskActor,
      data: createTicketSchema.parse({
        type: "TERMINASI",
        aktivitas: `${RUN_ID} Pembukaan Jalur`,
        broadcastEnabled: false,
      }),
      meta: {},
    });
    cleanup.ticketIds.push(terminationTicket.id);

    assert.equal(terminationTicket.broadcastEnabled, true);
    const terminationSends = requests.filter(
      (entry) => entry.method === "POST" && entry.url === "/send"
    );
    assert.equal(terminationSends.length, 2);

    // Cancel tiket: broadcast Telegram lengkap ke topic audit, tanpa WhatsApp.
    const cancellationTicket = await createTicket({
      actor: helpdeskActor,
      data: createTicketSchema.parse({
        type: "MAINTENANCE",
        customerId: customer.id,
        kendala: `${RUN_ID} Akan Dibatalkan`,
        assigneeId: technician.id,
      }),
      meta: {},
    });
    cleanup.ticketIds.push(cancellationTicket.id);
    requests.length = 0;
    await cancelTicketWithAudit({
      actor: helpdeskActor,
      ticketId: cancellationTicket.id,
      reason: "Salah input pelanggan",
      meta: {},
    });
    const cancelSends = requests.filter(
      (entry) => entry.method === "POST" && entry.url === "/send"
    );
    assert.equal(cancelSends.length, 1);
    assert.equal(cancelSends[0].body.channel, "telegram");
    assert.match(cancelSends[0].body.message, /🔔 PermataOps · Tiket Dibatalkan/);
    assert.match(cancelSends[0].body.message, /Status: Dibatalkan/);
    assert.match(cancelSends[0].body.message, /Status Sebelumnya: Proses/);
    assert.match(cancelSends[0].body.message, /Dibatalkan oleh: /);
    assert.match(cancelSends[0].body.message, /Alasan: Salah input pelanggan/);
    assert.match(cancelSends[0].body.message, /Teknisi: /);
    assert.ok(
      cancelSends[0].body.button?.url?.includes(cancellationTicket.id),
      "Tiket Dibatalkan harus memiliki tombol Lihat Tiket"
    );
    assert.equal(
      requests.some((entry) => entry.body?.channel === "whatsapp"),
      false
    );
  } finally {
    for (const key of keys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
    await stub.close();
  }
});
