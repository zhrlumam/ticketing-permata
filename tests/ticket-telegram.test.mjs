import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import {
  getNotifierChannel,
  getNotifierChannelFromStatus,
  notifyTicketViaWhatsApp,
} from "@/lib/wa-notifier";
import { buildTicketTelegramMessage } from "@/lib/ticket-telegram-message";
import { buildTicketWhatsAppMessage } from "@/lib/ticket-whatsapp-message";
import {
  getTicketTelegramButton,
  getTicketTopicThreadId,
  getTicketUrl,
  isActionEnabledForChannel,
  notifyTicketAction,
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
  const opsKeys = [
    "OPS_NOTIFIER_URL",
    "OPS_NOTIFIER_API_TOKEN",
    "OPS_NOTIFIER_SEND_TIMEOUT_MS",
  ];
  const originalOps = Object.fromEntries(
    opsKeys.map((key) => [key, process.env[key]])
  );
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
    for (const key of opsKeys) delete process.env[key];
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
    await notifyTicketViaWhatsApp({
      ticketId: "ticket-123",
      message: "🎫 Tes pesan channel",
      channel: "whatsapp",
    });

    assert.deepEqual(result, {
      ok: true,
      channel: "telegram",
      messageId: "4242",
      sentAt: "2026-12-21T04:15:02.418Z",
      duplicate: false,
    });
    assert.equal(received.length, 4);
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
    assert.deepEqual(received[3].body, {
      ticketId: "ticket-123",
      message: "🎫 Tes pesan channel",
      channel: "whatsapp",
    });
    assert.equal("channel" in received[0].body, false);
    assert.equal("channel" in received[1].body, false);
    assert.equal("channel" in received[2].body, false);
  } finally {
    for (const key of opsKeys) {
      if (originalOps[key] === undefined) delete process.env[key];
      else process.env[key] = originalOps[key];
    }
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

test("klien wa-notifier memetakan response gagal, duplicate, dan telegram_disabled", async () => {
  const originalUrl = process.env.WA_NOTIFIER_URL;
  const originalToken = process.env.WA_NOTIFIER_API_TOKEN;
  const originalTimeout = process.env.WA_NOTIFIER_SEND_TIMEOUT_MS;
  const opsKeys = [
    "OPS_NOTIFIER_URL",
    "OPS_NOTIFIER_API_TOKEN",
    "OPS_NOTIFIER_SEND_TIMEOUT_MS",
  ];
  const originalOps = Object.fromEntries(
    opsKeys.map((key) => [key, process.env[key]])
  );
  let responseMode = "duplicate";
  const stub = await startStubServer((_request, response) => {
    response.writeHead(
      responseMode === "duplicate"
        ? 200
        : responseMode === "telegram_disabled"
          ? 503
          : 502,
      { "Content-Type": "application/json" }
    );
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
    } else if (responseMode === "telegram_disabled") {
      response.end(
        JSON.stringify({
          status: "failed",
          error: "telegram_disabled",
          fallback: "disabled",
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
    for (const key of opsKeys) delete process.env[key];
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

    responseMode = "telegram_disabled";
    const telegramDisabled = await notifyTicketViaWhatsApp({
      ticketId: "ticket-123",
      message: "pesan telegram disabled",
      channel: "telegram",
    });
    assert.equal(telegramDisabled.ok, false);
    assert.equal(telegramDisabled.error, "telegram_disabled");
    assert.equal(telegramDisabled.fallback, "disabled");
    assert.equal(telegramDisabled.httpStatus, 503);
  } finally {
    for (const key of opsKeys) {
      if (originalOps[key] === undefined) delete process.env[key];
      else process.env[key] = originalOps[key];
    }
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

test("template WhatsApp per jenis tiket memakai formatting WA dan link tiket", () => {
  const baseTicket = {
    id: "ticket-wa-1",
    ticketNumber: "M12",
    type: "MAINTENANCE",
    typeLabel: "Maintenance",
    status: "PROSES",
    statusLabel: "Proses",
    customerName: "Pelanggan Uji",
    createdAt: "2026-12-21T04:15:02.418Z",
    packageName: "50 MBPS",
    createdBy: { name: "Helpdesk" },
    assignments: [
      { status: "DIAMBIL", technician: { name: "Teknisi A" } },
      { status: "DIBATALKAN", technician: { name: "Teknisi B" } },
    ],
    maintenance: { kendala: "No Internet", kategoriGangguan: "TINGGI" },
  };
  const actor = { name: "Helpdesk", roleName: "HELPDESK" };
  const url = "https://ops.example.com/dashboard/tickets/ticket-wa-1";

  const maintenance = buildTicketWhatsAppMessage({
    action: "Tiket Baru",
    ticket: baseTicket,
    actor,
    url,
  });
  assert.equal(
    maintenance,
    [
      "🛠️ *TIKET MAINTENANCE BARU*",
      "*Permata OPS* | M12",
      "",
      "Halo Tim, ada tiket maintenance yang perlu ditindaklanjuti.",
      "",
      "*Pelanggan:* Pelanggan Uji",
      "*Kategori Tiket:* Maintenance",
      "*Kategori Layanan:* No Internet",
      "*Kategori Gangguan:* Tinggi",
      "*Teknisi:* Teknisi A",
      "*Dibuat oleh:* Helpdesk",
      "*Waktu:* 21 Des 2026, 11.15 WIB",
      "*Status:* Proses",
      "*Link Tiket:* https://ops.example.com/dashboard/tickets/ticket-wa-1",
      "",
      "_Mohon teknisi terkait segera melakukan pengecekan dan memperbarui progres tiket._",
    ].join("\n")
  );
  assert.doesNotMatch(maintenance, /Teknisi B/);
  assert.equal(
    maintenance,
    buildTicketWhatsAppMessage({ action: "Tiket Baru", ticket: baseTicket, actor, url })
  );

  const instalasi = buildTicketWhatsAppMessage({
    action: "Tiket Baru",
    ticket: {
      ...baseTicket,
      ticketNumber: "N7",
      type: "INSTALASI",
      typeLabel: "Instalasi",
      installation: { layanan: "Instalasi Baru" },
      salesName: "Sales Uji",
      maintenance: null,
    },
    actor,
    url,
  });
  assert.match(instalasi, /^📡 \*TIKET INSTALASI BARU\*/);
  assert.match(instalasi, /\*Pelanggan:\* Pelanggan Uji/);
  assert.match(instalasi, /\*Kategori Tiket:\* Instalasi/);
  assert.match(instalasi, /\*Kategori Layanan:\* Instalasi Baru/);
  assert.match(instalasi, /\*Paket:\* 50 MBPS/);
  assert.match(instalasi, /\*Sales:\* Sales Uji/);
  assert.match(instalasi, /\*Link Tiket:\* https:\/\/ops\.example\.com\/dashboard\/tickets\/ticket-wa-1/);
  assert.match(
    instalasi,
    /_Mohon teknisi terkait menyiapkan perangkat dan berkoordinasi untuk pelaksanaan instalasi\._$/
  );

  const laporanKhusus = buildTicketWhatsAppMessage({
    action: "Tiket Baru",
    ticket: {
      ...baseTicket,
      ticketNumber: "L3",
      type: "LAPORAN_KHUSUS",
      typeLabel: "Laporan Khusus",
      specialReport: {
        layanan: "Upgrade",
        toPackageName: "100 MBPS",
      },
      maintenance: null,
    },
    actor,
    url,
  });
  assert.match(laporanKhusus, /^📋 \*TIKET LAPORAN KHUSUS BARU\*/);
  assert.match(laporanKhusus, /\*Kategori Layanan:\* Upgrade/);
  assert.match(laporanKhusus, /\*Paket Tujuan:\* 100 MBPS/);
  assert.match(
    laporanKhusus,
    /_Mohon teknisi terkait menindaklanjuti dan melaporkan hasilnya\._$/
  );

  const terminasi = buildTicketWhatsAppMessage({
    action: "Tiket Baru",
    ticket: {
      ...baseTicket,
      ticketNumber: "T5",
      type: "TERMINASI",
      typeLabel: "Terminasi",
      customerName: "Tanpa Pelanggan",
      termination: {
        aktivitas: "Penarikan Jalur ODP",
        odpType: "ODC",
        lokasiOdp: "Jl. Merdeka",
        keterangan: "Jalur lama tidak dipakai",
      },
      maintenance: null,
    },
    actor,
    url,
  });
  assert.match(terminasi, /^🔌 \*TIKET TERMINASI BARU\*/);
  assert.match(terminasi, /\*Aktivitas\/Jalur:\* Penarikan Jalur ODP/);
  assert.match(terminasi, /\*Tipe ODP:\* ODC/);
  assert.match(terminasi, /\*Lokasi ODP:\* Jl\. Merdeka/);
  assert.match(terminasi, /\*Keterangan:\* Jalur lama tidak dipakai/);
  assert.doesNotMatch(terminasi, /\*Pelanggan:\*/);
  assert.match(
    terminasi,
    /_Mohon teknisi terkait melaksanakan sesuai keterangan dan memperbarui status setelah selesai\._$/
  );

  const telegram = buildTicketTelegramMessage({
    action: "Tiket Baru",
    ticket: baseTicket,
    actor,
  });
  assert.match(telegram, /🔔 PermataOps · Tiket Baru/);
  assert.doesNotMatch(telegram, /🛠️ \*TIKET MAINTENANCE BARU\*/);
});

test("klien ops-notifier mendukung OPS env, multi-target WhatsApp, partial, dan error baru", async () => {
  const keys = [
    "OPS_NOTIFIER_URL",
    "OPS_NOTIFIER_API_TOKEN",
    "OPS_NOTIFIER_SEND_TIMEOUT_MS",
    "WA_NOTIFIER_URL",
    "WA_NOTIFIER_API_TOKEN",
    "WA_NOTIFIER_SEND_TIMEOUT_MS",
  ];
  const originals = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  let mode = "multi-sent";
  const received = [];
  const stub = await startStubServer(async (request, response) => {
    received.push(await readJsonBody(request));
    response.writeHead(
      mode === "multi-sent" || mode === "single-mirror-failed"
        ? 200
        : mode === "partial"
          ? 207
          : mode === "invalid"
            ? 400
            : 503,
      { "Content-Type": "application/json" }
    );
    if (mode === "multi-sent") {
      response.end(
        JSON.stringify({
          status: "sent",
          channel: "whatsapp",
          telegram: "sent",
          results: [
            { to: "a@g.us", status: "sent", channel: "whatsapp", messageId: "WA-A", sentAt: "2026-12-21T04:15:02.418Z", duplicate: true },
            { to: "b@g.us", status: "sent", channel: "whatsapp", messageId: "WA-B", sentAt: "2026-12-21T04:15:04.418Z", duplicate: true },
          ],
        })
      );
    } else if (mode === "single-mirror-failed") {
      response.end(
        JSON.stringify({
          status: "sent",
          channel: "whatsapp",
          messageId: "WA-C",
          sentAt: "2026-12-21T04:15:05.418Z",
          telegram: "failed",
        })
      );
    } else if (mode === "partial") {
      response.end(
        JSON.stringify({
          status: "partial",
          channel: "whatsapp",
          fallback: "telegram_sent",
          results: [
            { to: "a@g.us", status: "sent", channel: "whatsapp", messageId: "WA-A", sentAt: "2026-12-21T04:15:02.418Z" },
            { to: "b@g.us", status: "failed", error: "send_timeout", fallback: "telegram_sent" },
          ],
        })
      );
    } else if (mode === "invalid") {
      response.end(
        JSON.stringify({
          error: "invalid_request",
          issues: [{ path: "to.0", message: "invalid JID" }],
        })
      );
    } else {
      response.end(
        JSON.stringify({
          status: "failed",
          error: "whatsapp_disconnected",
          fallback: "telegram_sent",
        })
      );
    }
  });

  try {
    delete process.env.WA_NOTIFIER_URL;
    delete process.env.WA_NOTIFIER_API_TOKEN;
    delete process.env.WA_NOTIFIER_SEND_TIMEOUT_MS;
    delete process.env.OPS_NOTIFIER_SEND_TIMEOUT_MS;
    process.env.OPS_NOTIFIER_URL = stub.url;
    process.env.OPS_NOTIFIER_API_TOKEN = "test-token";

    const sent = await notifyTicketViaWhatsApp({
      ticketId: "ticket-wa",
      message: "pesan WA",
      to: ["a@g.us", "b@g.us"],
    });
    assert.equal(sent.ok, true);
    assert.equal(sent.channel, "whatsapp");
    assert.equal(sent.messageId, "WA-B");
    assert.equal(sent.results.length, 2);
    assert.equal(sent.duplicate, true);
    assert.equal(sent.telegram, "sent");
    assert.deepEqual(received[0].to, ["a@g.us", "b@g.us"]);

    mode = "single-mirror-failed";
    const mirrorFailed = await notifyTicketViaWhatsApp({
      ticketId: "ticket-wa",
      message: "pesan mirror gagal",
    });
    assert.equal(mirrorFailed.ok, true);
    assert.equal(mirrorFailed.channel, "whatsapp");
    assert.equal(mirrorFailed.telegram, "failed");

    mode = "partial";
    const partial = await notifyTicketViaWhatsApp({
      ticketId: "ticket-wa",
      message: "pesan parsial",
      to: ["a@g.us", "b@g.us"],
    });
    assert.equal(partial.ok, false);
    assert.equal(partial.error, "partial_failure");
    assert.equal(partial.fallback, "telegram_sent");
    assert.equal(partial.httpStatus, 207);
    assert.equal(partial.results.length, 2);

    mode = "invalid";
    const invalid = await notifyTicketViaWhatsApp({
      ticketId: "ticket-wa",
      message: "pesan invalid",
    });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.error, "invalid_request");
    assert.deepEqual(invalid.issues, [
      { path: "to.0", message: "invalid JID" },
    ]);

    mode = "disconnected";
    const disconnected = await notifyTicketViaWhatsApp({
      ticketId: "ticket-wa",
      message: "pesan WA mati",
    });
    assert.equal(disconnected.ok, false);
    assert.equal(disconnected.error, "whatsapp_disconnected");
    assert.equal(disconnected.fallback, "telegram_sent");
    assert.equal(disconnected.httpStatus, 503);
  } finally {
    for (const key of keys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
    await stub.close();
  }
});

test("status ops-notifier menentukan mode Telegram atau WhatsApp", async () => {
  assert.equal(getNotifierChannelFromStatus("telegram_only"), "telegram");
  assert.equal(getNotifierChannelFromStatus("connected"), "whatsapp");
  assert.equal(getNotifierChannelFromStatus("connecting"), "whatsapp");
  assert.equal(getNotifierChannelFromStatus("needs_qr"), "whatsapp");
  assert.equal(getNotifierChannelFromStatus("logged_out"), "whatsapp");
  assert.equal(getNotifierChannelFromStatus("unknown"), null);

  const keys = [
    "OPS_NOTIFIER_URL",
    "OPS_NOTIFIER_API_TOKEN",
    "OPS_NOTIFIER_SEND_TIMEOUT_MS",
    "WA_NOTIFIER_URL",
    "WA_NOTIFIER_API_TOKEN",
    "WA_NOTIFIER_SEND_TIMEOUT_MS",
  ];
  const originals = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  let currentStatus = "telegram_only";
  const stub = await startStubServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: currentStatus, lastSentAt: null }));
  });

  try {
    for (const key of keys) delete process.env[key];
    process.env.OPS_NOTIFIER_URL = stub.url;
    process.env.OPS_NOTIFIER_API_TOKEN = "test-token";

    const telegram = await getNotifierChannel();
    assert.equal(telegram.ok, true);
    assert.equal(telegram.channel, "telegram");

    currentStatus = "connected";
    const whatsapp = await getNotifierChannel();
    assert.equal(whatsapp.ok, true);
    assert.equal(whatsapp.channel, "whatsapp");
  } finally {
    for (const key of keys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
    await stub.close();
  }
});

test("routing notifikasi: Telegram 5 event; mode WhatsApp Telegram-only semua event + WhatsApp-only hanya Tiket Baru", async () => {
  const keys = [
    "OPS_NOTIFIER_URL",
    "OPS_NOTIFIER_API_TOKEN",
    "OPS_NOTIFIER_SEND_TIMEOUT_MS",
    "WA_NOTIFIER_URL",
    "WA_NOTIFIER_API_TOKEN",
    "WA_NOTIFIER_SEND_TIMEOUT_MS",
    "APP_BASE_URL",
    "TELEGRAM_TOPIC_TIKET_BARU",
    "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
    "TELEGRAM_TOPIC_AUDIT_HAPUS",
    "NODE_TEST_CONTEXT",
    "WA_NOTIFIER_DISABLED",
    "OPS_NOTIFIER_DISABLED",
  ];
  const originals = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  let currentStatus = "telegram_only";
  const posts = [];
  const stub = await startStubServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/status") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: currentStatus, lastSentAt: null }));
      return;
    }
    const body = await readJsonBody(request);
    posts.push(body);
    if (body.channel === "telegram") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          status: "sent",
          channel: "telegram",
          messageId: `TG-${posts.length}`,
          sentAt: "2026-12-21T04:15:02.418Z",
        })
      );
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        status: "sent",
        channel: "whatsapp",
        messageId: `WA-${posts.length}`,
        sentAt: "2026-12-21T04:15:02.418Z",
      })
    );
  });

  const ticket = {
    id: "ticket-route-1",
    ticketNumber: "M99",
    type: "MAINTENANCE",
    customerName: "Pelanggan Route",
    status: "BARU",
    createdAt: "2026-12-21T04:15:02.418Z",
    updatedAt: "2026-12-21T04:15:02.418Z",
  };
  const actor = { name: "Helpdesk", roleName: "HELPDESK" };
  const expectedThreadByAction = {
    "Tiket Baru": "2",
    "Tiket Diambil": "3",
    "Serah Terima Tiket": "3",
    "Tiket Selesai": "3",
    "Tiket Dihapus": "4",
  };

  try {
    for (const key of keys) delete process.env[key];
    process.env.OPS_NOTIFIER_URL = stub.url;
    process.env.OPS_NOTIFIER_API_TOKEN = "test-token";
    process.env.APP_BASE_URL = "https://ops.example.com";
    process.env.TELEGRAM_TOPIC_TIKET_BARU = "2";
    process.env.TELEGRAM_TOPIC_AKTIVITAS_TEKNISI = "3";
    process.env.TELEGRAM_TOPIC_AUDIT_HAPUS = "4";

    // Mode Telegram-only: 5 event inti -> masing-masing 1 request Telegram.
    for (const action of Object.keys(expectedThreadByAction)) {
      posts.length = 0;
      const result = await notifyTicketAction({ action, ticket, actor });
      assert.equal(result.ok, true, action);
      assert.equal(result.channel, "telegram", action);
      assert.equal(posts.length, 1, `${action} harus 1 request`);
      assert.equal(posts[0].channel, "telegram", action);
      assert.match(posts[0].message, new RegExp(`🔔 PermataOps · ${action}`));
      assert.doesNotMatch(posts[0].message, /TIKET MAINTENANCE BARU/);
      assert.equal(posts[0].threadId, expectedThreadByAction[action], action);
      if (action === "Tiket Baru") {
        assert.deepEqual(posts[0].button, {
          text: "Lihat Tiket",
          url: "https://ops.example.com/dashboard/tickets/ticket-route-1",
        });
      } else {
        assert.equal("button" in posts[0], false, action);
      }
    }

    // Mode WhatsApp: Tiket Baru -> 2 request terpisah (Telegram-only & WhatsApp-only).
    currentStatus = "connected";
    posts.length = 0;
    const waNew = await notifyTicketAction({
      action: "Tiket Baru",
      ticket,
      actor,
    });
    assert.equal(waNew.ok, true);
    assert.equal(waNew.mode, "whatsapp");
    assert.equal(waNew.telegram.ok, true);
    assert.equal(waNew.telegram.channel, "telegram");
    assert.equal(waNew.whatsapp.ok, true);
    assert.equal(waNew.whatsapp.channel, "whatsapp");
    assert.equal(posts.length, 2);
    const telegramPost = posts.find((post) => post.channel === "telegram");
    const whatsappPost = posts.find((post) => post.channel === "whatsapp");
    assert.ok(telegramPost, "request Telegram-only harus ada");
    assert.ok(whatsappPost, "request WhatsApp-only harus ada");
    assert.match(telegramPost.message, /🔔 PermataOps · Tiket Baru/);
    assert.equal(telegramPost.threadId, "2");
    assert.deepEqual(telegramPost.button, {
      text: "Lihat Tiket",
      url: "https://ops.example.com/dashboard/tickets/ticket-route-1",
    });
    assert.match(whatsappPost.message, /🛠️ \*TIKET MAINTENANCE BARU\*/);
    assert.match(whatsappPost.message, /\*Permata OPS\* \| M99/);
    assert.match(
      whatsappPost.message,
      /\*Link Tiket:\* https:\/\/ops\.example\.com\/dashboard\/tickets\/ticket-route-1/
    );
    assert.doesNotMatch(whatsappPost.message, /🔔 PermataOps/);
    assert.equal("threadId" in whatsappPost, false);
    assert.equal("button" in whatsappPost, false);

    // Mode WhatsApp: event selain Tiket Baru -> HANYA Telegram-only.
    for (const action of [
      "Tiket Diambil",
      "Serah Terima Tiket",
      "Tiket Selesai",
      "Tiket Dihapus",
    ]) {
      posts.length = 0;
      const result = await notifyTicketAction({ action, ticket, actor });
      assert.equal(result.ok, true, action);
      assert.equal(result.channel, "telegram", action);
      assert.equal(posts.length, 1, `${action} hanya boleh 1 request Telegram`);
      assert.equal(posts[0].channel, "telegram", action);
      assert.equal(
        posts.some((post) => post.channel === "whatsapp"),
        false,
        `${action} tidak boleh mengirim request WhatsApp`
      );
      assert.match(posts[0].message, new RegExp(`🔔 PermataOps · ${action}`));
      assert.equal(posts[0].threadId, expectedThreadByAction[action], action);
      assert.equal("button" in posts[0], false, action);
    }

    // Status whatsapp_disconnected pada event non-baru: tetap Telegram-only,
    // tidak ada request WhatsApp.
    currentStatus = "whatsapp_disconnected";
    posts.length = 0;
    const disconnectedTaken = await notifyTicketAction({
      action: "Tiket Diambil",
      ticket,
      actor,
    });
    assert.equal(disconnectedTaken.ok, true);
    assert.equal(disconnectedTaken.channel, "telegram");
    assert.equal(posts.length, 1);
    assert.equal(posts[0].channel, "telegram");
    assert.equal(
      posts.some((post) => post.channel === "whatsapp"),
      false
    );

    assert.equal(isActionEnabledForChannel("telegram", "Tiket Dihapus"), true);
    assert.equal(isActionEnabledForChannel("whatsapp", "Tiket Baru"), true);
    assert.equal(isActionEnabledForChannel("whatsapp", "Tiket Diambil"), false);
    assert.equal(isActionEnabledForChannel("whatsapp", "Serah Terima Tiket"), false);
    assert.equal(isActionEnabledForChannel("whatsapp", "Tiket Selesai"), false);
    assert.equal(isActionEnabledForChannel("whatsapp", "Tiket Dihapus"), false);
    assert.equal(
      getTicketUrl(ticket),
      "https://ops.example.com/dashboard/tickets/ticket-route-1"
    );
  } finally {
    for (const key of keys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
    await stub.close();
  }
});

test("mode WhatsApp: kegagalan salah satu channel dicatat dan tidak melempar", async () => {
  const keys = [
    "OPS_NOTIFIER_URL",
    "OPS_NOTIFIER_API_TOKEN",
    "OPS_NOTIFIER_SEND_TIMEOUT_MS",
    "WA_NOTIFIER_URL",
    "WA_NOTIFIER_API_TOKEN",
    "WA_NOTIFIER_SEND_TIMEOUT_MS",
    "APP_BASE_URL",
    "TELEGRAM_TOPIC_TIKET_BARU",
    "NODE_TEST_CONTEXT",
    "WA_NOTIFIER_DISABLED",
    "OPS_NOTIFIER_DISABLED",
  ];
  const originals = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const posts = [];
  const stub = await startStubServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/status") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "connected", lastSentAt: null }));
      return;
    }
    const body = await readJsonBody(request);
    posts.push(body);
    if (body.channel === "whatsapp") {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          status: "failed",
          error: "whatsapp_disconnected",
          fallback: "disabled",
        })
      );
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        status: "sent",
        channel: "telegram",
        messageId: "TG-1",
        sentAt: "2026-12-21T04:15:02.418Z",
      })
    );
  });
  const originalConsoleError = console.error;
  const errorLogs = [];
  console.error = (...args) => {
    errorLogs.push(args.join(" "));
  };
  try {
    for (const key of keys) delete process.env[key];
    process.env.OPS_NOTIFIER_URL = stub.url;
    process.env.OPS_NOTIFIER_API_TOKEN = "test-token";
    process.env.APP_BASE_URL = "https://ops.example.com";
    process.env.TELEGRAM_TOPIC_TIKET_BARU = "2";

    const result = await notifyTicketAction({
      action: "Tiket Baru",
      ticket: { id: "ticket-fail-1", ticketNumber: "M100" },
      actor: { name: "Helpdesk", roleName: "HELPDESK" },
    });

    assert.equal(result.ok, false);
    assert.equal(result.telegram.ok, true);
    assert.equal(result.whatsapp.ok, false);
    assert.equal(result.whatsapp.error, "whatsapp_disconnected");
    assert.equal(posts.length, 2);
    assert.equal(posts.some((post) => post.channel === "telegram"), true);
    assert.equal(posts.some((post) => post.channel === "whatsapp"), true);
    assert.equal(
      errorLogs.some((line) => line.includes("whatsapp-only") && line.includes("whatsapp_disconnected")),
      true
    );
  } finally {
    console.error = originalConsoleError;
    for (const key of keys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
    await stub.close();
  }
});
