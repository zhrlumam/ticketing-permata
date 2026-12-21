import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { notifyTicketViaWhatsApp } from "@/lib/wa-notifier";
import { buildTicketTelegramMessage } from "@/lib/ticket-telegram-message";
import {
  getTicketTelegramButton,
  getTicketTopicThreadId,
} from "@/lib/ticket-telegram-notifier";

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

test("pesan Telegram tiket deterministik dan berisi informasi utama", () => {
  const ticket = {
    id: "ticket-1",
    ticketNumber: "M12",
    type: "MAINTENANCE",
    customerName: "Pelanggan Uji",
    status: "PROSES",
    updatedAt: "2026-12-21T04:15:02.418Z",
    assignments: [
      { status: "DIAMBIL", technician: { name: "Teknisi A" } },
      { status: "DIBATALKAN", technician: { name: "Teknisi B" } },
    ],
  };
  const actor = { name: "Helpdesk", roleName: "HELPDESK" };

  const message = buildTicketTelegramMessage({
    action: "Tiket Diambil",
    ticket,
    actor,
    details: ["Catatan: dikerjakan"],
  });

  assert.match(message, /PermataOps · Tiket Diambil/);
  assert.match(message, /Tiket: M12/);
  assert.match(message, /Jenis: Maintenance/);
  assert.match(message, /Pelanggan: Pelanggan Uji/);
  assert.match(message, /Status: Proses/);
  assert.match(message, /Oleh: Helpdesk \(HELPDESK\)/);
  assert.match(message, /Teknisi: Teknisi A/);
  assert.doesNotMatch(message, /Teknisi B/);
  assert.match(message, /Catatan: dikerjakan/);
  assert.match(message, /Waktu: /);

  const messageAgain = buildTicketTelegramMessage({
    action: "Tiket Diambil",
    ticket,
    actor,
    details: ["Catatan: dikerjakan"],
  });
  assert.equal(messageAgain, message);
});

test("pemetaan topic Telegram mengikuti jenis aksi dan kosong jika env belum diisi", () => {
  const keys = [
    "TELEGRAM_TOPIC_TIKET_BARU",
    "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
    "TELEGRAM_TOPIC_AUDIT_HAPUS",
  ];
  const originals = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    assert.equal(getTicketTopicThreadId("Tiket Baru"), undefined);
    assert.equal(getTicketTopicThreadId("Tiket Diambil"), undefined);
    assert.equal(getTicketTopicThreadId("Tiket Dihapus"), undefined);

    process.env.TELEGRAM_TOPIC_TIKET_BARU = "111";
    process.env.TELEGRAM_TOPIC_AKTIVITAS_TEKNISI = "222";
    process.env.TELEGRAM_TOPIC_AUDIT_HAPUS = "333";

    assert.equal(getTicketTopicThreadId("Tiket Baru"), "111");
    assert.equal(getTicketTopicThreadId("Tiket Diambil"), "222");
    assert.equal(getTicketTopicThreadId("Serah Terima Tiket"), "222");
    assert.equal(getTicketTopicThreadId("Tiket Selesai"), "222");
    assert.equal(getTicketTopicThreadId("Tiket Dihapus"), "333");
    assert.equal(getTicketTopicThreadId("Aksi Lain"), undefined);
  } finally {
    for (const key of keys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
  }
});

test("tombol Lihat Tiket hanya dibuat untuk pengumuman tiket baru", () => {
  const originalBase = process.env.APP_BASE_URL;
  try {
    process.env.APP_BASE_URL = "https://ops.example.com/";
    const ticket = { id: "ticket-uuid-123" };

    assert.deepEqual(getTicketTelegramButton("Tiket Baru", ticket), {
      text: "Lihat Tiket",
      url: "https://ops.example.com/dashboard/tickets/ticket-uuid-123",
    });
    assert.equal(getTicketTelegramButton("Tiket Diambil", ticket), undefined);
    assert.equal(getTicketTelegramButton("Tiket Selesai", ticket), undefined);
    assert.equal(getTicketTelegramButton("Tiket Baru", null), undefined);
  } finally {
    if (originalBase === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = originalBase;
  }
});

test("klien wa-notifier mengirim POST /send dengan Bearer token dan memetakan sukses", async () => {
  const originalUrl = process.env.WA_NOTIFIER_URL;
  const originalToken = process.env.WA_NOTIFIER_API_TOKEN;
  const originalTimeout = process.env.WA_NOTIFIER_SEND_TIMEOUT_MS;
  const received = [];
  const stub = await startStubServer(async (request, response) => {
    received.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
      body: await readJsonBody(request),
    });
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        status: "sent",
        channel: "telegram",
        messageId: "4242",
        sentAt: "2026-12-21T04:15:02.418Z",
      })
    );
  });

  try {
    process.env.WA_NOTIFIER_URL = stub.url;
    process.env.WA_NOTIFIER_API_TOKEN = "test-token";
    process.env.WA_NOTIFIER_SEND_TIMEOUT_MS = "5000";

    const result = await notifyTicketViaWhatsApp({
      ticketId: "ticket-123",
      message: "🎫 Tes pesan",
    });
    await notifyTicketViaWhatsApp({
      ticketId: "ticket-123",
      message: "🎫 Tes pesan topic",
      threadId: 12345,
    });
    await notifyTicketViaWhatsApp({
      ticketId: "ticket-123",
      message: "🎫 Tes pesan tombol",
      threadId: 2,
      button: {
        text: "Lihat Tiket",
        url: "https://ops.example.com/dashboard/tickets/ticket-123",
      },
    });

    assert.deepEqual(result, {
      ok: true,
      channel: "telegram",
      messageId: "4242",
      sentAt: "2026-12-21T04:15:02.418Z",
      duplicate: false,
    });
    assert.equal(received.length, 3);
    assert.equal(received[0].method, "POST");
    assert.equal(received[0].url, "/send");
    assert.equal(received[0].authorization, "Bearer test-token");
    assert.deepEqual(received[0].body, {
      ticketId: "ticket-123",
      message: "🎫 Tes pesan",
    });
    assert.deepEqual(received[1].body, {
      ticketId: "ticket-123",
      message: "🎫 Tes pesan topic",
      threadId: 12345,
    });
    assert.deepEqual(received[2].body, {
      ticketId: "ticket-123",
      message: "🎫 Tes pesan tombol",
      threadId: 2,
      button: {
        text: "Lihat Tiket",
        url: "https://ops.example.com/dashboard/tickets/ticket-123",
      },
    });
  } finally {
    if (originalUrl === undefined) delete process.env.WA_NOTIFIER_URL;
    else process.env.WA_NOTIFIER_URL = originalUrl;
    if (originalToken === undefined) delete process.env.WA_NOTIFIER_API_TOKEN;
    else process.env.WA_NOTIFIER_API_TOKEN = originalToken;
    if (originalTimeout === undefined)
      delete process.env.WA_NOTIFIER_SEND_TIMEOUT_MS;
    else process.env.WA_NOTIFIER_SEND_TIMEOUT_MS = originalTimeout;
    await stub.close();
  }
});

test("klien wa-notifier memetakan response gagal dan duplicate", async () => {
  const originalUrl = process.env.WA_NOTIFIER_URL;
  const originalToken = process.env.WA_NOTIFIER_API_TOKEN;
  let responseMode = "duplicate";
  const stub = await startStubServer((_request, response) => {
    response.writeHead(responseMode === "duplicate" ? 200 : 502, {
      "Content-Type": "application/json",
    });
    if (responseMode === "duplicate") {
      response.end(
        JSON.stringify({
          status: "sent",
          channel: "telegram",
          messageId: "4242",
          sentAt: "2026-12-21T04:15:02.418Z",
          duplicate: true,
        })
      );
    } else {
      response.end(
        JSON.stringify({
          status: "failed",
          error: "send_error",
          fallback: "telegram_failed",
        })
      );
    }
  });

  try {
    process.env.WA_NOTIFIER_URL = stub.url;
    process.env.WA_NOTIFIER_API_TOKEN = "test-token";

    const duplicate = await notifyTicketViaWhatsApp({
      ticketId: "ticket-123",
      message: "pesan sama",
    });
    assert.equal(duplicate.ok, true);
    assert.equal(duplicate.duplicate, true);

    responseMode = "failed";
    const failed = await notifyTicketViaWhatsApp({
      ticketId: "ticket-123",
      message: "pesan gagal",
    });
    assert.equal(failed.ok, false);
    assert.equal(failed.error, "send_error");
    assert.equal(failed.fallback, "telegram_failed");
    assert.equal(failed.httpStatus, 502);
  } finally {
    if (originalUrl === undefined) delete process.env.WA_NOTIFIER_URL;
    else process.env.WA_NOTIFIER_URL = originalUrl;
    if (originalToken === undefined) delete process.env.WA_NOTIFIER_API_TOKEN;
    else process.env.WA_NOTIFIER_API_TOKEN = originalToken;
    await stub.close();
  }
});
