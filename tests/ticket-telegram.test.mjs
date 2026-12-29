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
    assert.equal(getTicketTopicThreadId("Tiket Dibatalkan"), undefined);
    assert.equal(getTicketTopicThreadId("Aktivitas Pengerjaan"), undefined);

    process.env.TELEGRAM_TOPIC_TIKET_BARU = "111";
    process.env.TELEGRAM_TOPIC_AKTIVITAS_TEKNISI = "222";
    process.env.TELEGRAM_TOPIC_AUDIT_HAPUS = "333";

    assert.equal(getTicketTopicThreadId("Tiket Baru"), "111");
    assert.equal(getTicketTopicThreadId("Tiket Diambil"), "222");
    assert.equal(getTicketTopicThreadId("Serah Terima Tiket"), "222");
    assert.equal(getTicketTopicThreadId("Tiket Selesai"), "222");
    assert.equal(getTicketTopicThreadId("Aktivitas Pengerjaan"), "222");
    assert.equal(getTicketTopicThreadId("Tiket Dipending"), "222");
    assert.equal(getTicketTopicThreadId("Tiket Dilanjutkan"), "222");
    assert.equal(getTicketTopicThreadId("Tiket Dihapus"), "333");
    assert.equal(getTicketTopicThreadId("Tiket Dibatalkan"), "333");
    assert.equal(getTicketTopicThreadId("Aksi Lain"), undefined);
  } finally {
    for (const key of keys) {
      if (originals[key] === undefined) delete process.env[key];
      else process.env[key] = originals[key];
    }
  }
});

test("tombol Lihat Tiket dibuat untuk semua aksi Telegram kecuali tiket dihapus", () => {
  const originalBase = process.env.APP_BASE_URL;
  try {
    process.env.APP_BASE_URL = "https://ops.example.com/";
    const ticket = { id: "ticket-uuid-123" };
    const expectedButton = {
      text: "Lihat Tiket",
      url: "https://ops.example.com/dashboard/tickets/ticket-uuid-123",
    };

    for (const action of [
      "Tiket Baru",
      "Tiket Diambil",
      "Tiket Selesai",
      "Tiket Dibatalkan",
      "Aktivitas Pengerjaan",
    ]) {
      assert.deepEqual(getTicketTelegramButton(action, ticket), expectedButton);
    }
    assert.equal(getTicketTelegramButton("Tiket Dihapus", ticket), undefined);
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
    maintenance: {
      kendala: "No Internet",
      kategoriGangguan: "TINGGI",
      keterangan: "Catatan helpdesk untuk teknisi",
    },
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
      "*Keterangan:* Catatan helpdesk untuk teknisi",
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
  assert.match(telegram, /Keterangan: Catatan helpdesk untuk teknisi/);
  assert.doesNotMatch(telegram, /🛠️ \*TIKET MAINTENANCE BARU\*/);
});

test("template WA dan Telegram semua jenis tiket menampilkan keterangan dari pembuat", () => {
  const base = {
    id: "ticket-note-1",
    ticketNumber: "X1",
    status: "BARU",
    statusLabel: "Baru",
    customerName: "Pelanggan Catatan",
    createdAt: "2026-12-21T04:15:02.418Z",
    createdBy: { name: "Helpdesk" },
  };
  const actor = { name: "Helpdesk", roleName: "HELPDESK" };
  const cases = [
    {
      type: "MAINTENANCE",
      detail: { maintenance: { kendala: "No Internet", keterangan: "Catatan MAINTENANCE" } },
      expected: "Catatan MAINTENANCE",
    },
    {
      type: "INSTALASI",
      detail: { installation: { layanan: "Instalasi Baru", keterangan: "Catatan INSTALASI" } },
      expected: "Catatan INSTALASI",
    },
    {
      type: "LAPORAN_KHUSUS",
      detail: { specialReport: { layanan: "Upgrade", keterangan: "Catatan LAPORAN KHUSUS" } },
      expected: "Catatan LAPORAN KHUSUS",
    },
    {
      type: "TERMINASI",
      detail: { termination: { aktivitas: "Tarik Jalur", keterangan: "Catatan TERMINASI" } },
      expected: "Catatan TERMINASI",
    },
    {
      type: "PEMELIHARAAN",
      detail: { pemeliharaan: { keteranganTambahan: "Catatan PEMELIHARAAN" } },
      expected: "Catatan PEMELIHARAAN",
    },
    {
      type: "MAINTENANCE",
      detail: { maintenance: { kendala: "Lemot" }, generalNotes: "Catatan umum dari generalNotes" },
      expected: "Catatan umum dari generalNotes",
    },
  ];

  for (const item of cases) {
    const ticket = {
      ...base,
      type: item.type,
      typeLabel: item.type,
      ...item.detail,
    };
    const wa = buildTicketWhatsAppMessage({
      action: "Tiket Baru",
      ticket,
      actor,
      url: "https://ops.example.com/dashboard/tickets/ticket-note-1",
    });
    assert.ok(
      wa.includes(`*Keterangan:* ${item.expected}`),
      `WA ${item.type} harus memuat keterangan pembuat`
    );
    const telegram = buildTicketTelegramMessage({
      action: "Tiket Baru",
      ticket,
      actor,
    });
    assert.ok(
      telegram.includes(`Keterangan: ${item.expected}`),
      `Telegram ${item.type} harus memuat keterangan pembuat`
    );
  }
});

test("template Telegram lengkap untuk semua jenis tiket, cancel, dan hapus", () => {
  const base = {
    id: "ticket-lengkap-1",
    ticketNumber: "M55",
    status: "PROSES",
    customerName: "Pelanggan Lengkap",
    createdAt: "2026-12-21T04:15:02.418Z",
    createdBy: { name: "Helpdesk" },
    packageName: "50 MBPS",
    salesName: "Sales Uji",
    assignments: [
      { status: "DIAMBIL", technician: { name: "Teknisi A" } },
    ],
  };
  const actor = { name: "Helpdesk", roleName: "HELPDESK" };
  const typeCases = [
    {
      type: "MAINTENANCE",
      detail: {
        maintenance: {
          kendala: "No Internet",
          kategoriGangguan: "TINGGI",
          keterangan: "Catatan maintenance",
        },
      },
      expected: [
        /Kategori Layanan: No Internet/,
        /Kategori Gangguan: Tinggi/,
        /Keterangan: Catatan maintenance/,
      ],
    },
    {
      type: "INSTALASI",
      detail: {
        installation: {
          layanan: "Instalasi Baru",
          keterangan: "Catatan instalasi",
        },
      },
      expected: [
        /Kategori Layanan: Instalasi Baru/,
        /Paket: 50 MBPS/,
        /Sales: Sales Uji/,
        /Keterangan: Catatan instalasi/,
      ],
    },
    {
      type: "LAPORAN_KHUSUS",
      detail: {
        specialReport: {
          layanan: "Upgrade Paket",
          toPackageName: "100 MBPS",
          keterangan: "Catatan laporan",
        },
      },
      expected: [
        /Kategori Layanan: Upgrade Paket/,
        /Paket: 50 MBPS/,
        /Paket Tujuan: 100 MBPS/,
        /Keterangan: Catatan laporan/,
      ],
    },
    {
      type: "TERMINASI",
      detail: {
        termination: {
          aktivitas: "Tarik Jalur",
          odpType: "ODC",
          lokasiOdp: "Jl. Merdeka",
          keterangan: "Catatan terminasi",
        },
      },
      expected: [
        /Aktivitas\/Jalur: Tarik Jalur/,
        /Tipe ODP: ODC/,
        /Lokasi ODP: Jl\. Merdeka/,
        /Keterangan: Catatan terminasi/,
      ],
    },
    {
      type: "PEMELIHARAAN",
      detail: {
        pemeliharaan: {
          jenisPemeliharaan: "Preventive Maintenance",
          objek: "ODP",
          namaObjek: "ODP-01",
          lokasi: "Jl. Melati",
          alamatLengkap: "Jl. Melati No. 1",
          uraianPekerjaan: "Pengecekan rutin",
          prioritas: "TINGGI",
          keteranganTambahan: "Catatan pemeliharaan",
        },
      },
      expected: [
        /Jenis Pemeliharaan: Preventive Maintenance/,
        /Objek: ODP/,
        /Nama\/ID Objek: ODP-01/,
        /Lokasi: Jl\. Melati/,
        /Alamat: Jl\. Melati No\. 1/,
        /Uraian Pekerjaan: Pengecekan rutin/,
        /Prioritas: TINGGI/,
        /Keterangan: Catatan pemeliharaan/,
      ],
    },
  ];

  for (const item of typeCases) {
    const message = buildTicketTelegramMessage({
      action: "Tiket Baru",
      ticket: { ...base, type: item.type, ...item.detail },
      actor,
      occurredAt: base.createdAt,
    });
    assert.match(message, /^🔔 PermataOps · Tiket Baru/);
    assert.match(message, /Dibuat oleh: Helpdesk/);
    assert.match(message, /Teknisi: Teknisi A/);
    assert.match(message, /Waktu: .* WIB/);
    assert.doesNotMatch(message, /Link Tiket:/);
    for (const pattern of item.expected) {
      assert.match(message, pattern, `${item.type} harus memuat ${pattern}`);
    }
  }

  const cancelled = buildTicketTelegramMessage({
    action: "Tiket Dibatalkan",
    ticket: {
      ...base,
      type: "MAINTENANCE",
      status: "DIBATALKAN",
      cancelledFromStatus: "PROSES",
      cancelledByName: "Helpdesk",
      cancelledReason: "Salah input tiket",
      assignments: [{ status: "DIBATALKAN", technician: { name: "Teknisi A" } }],
      maintenance: { kendala: "No Internet", keterangan: "Catatan maintenance" },
    },
    actor,
    details: ["Material dikembalikan: 2 transaksi"],
    occurredAt: base.createdAt,
  });
  assert.match(cancelled, /^🔔 PermataOps · Tiket Dibatalkan/);
  assert.match(cancelled, /Status: Dibatalkan/);
  assert.match(cancelled, /Status Sebelumnya: Proses/);
  assert.match(cancelled, /Dibatalkan oleh: Helpdesk/);
  assert.match(cancelled, /Alasan: Salah input tiket/);
  assert.match(cancelled, /Teknisi: Teknisi A/);
  assert.match(cancelled, /Material dikembalikan: 2 transaksi/);
  assert.match(cancelled, /Keterangan: Catatan maintenance/);
  assert.doesNotMatch(cancelled, /Link Tiket:/);

  const deleted = buildTicketTelegramMessage({
    action: "Tiket Dihapus",
    ticket: {
      ...base,
      type: "PEMELIHARAAN",
      status: "PROSES",
      assignments: [{ status: "DIBATALKAN", technician: { name: "Teknisi B" } }],
      pemeliharaan: { jenisPemeliharaan: "Inspeksi", keteranganTambahan: "Catatan hapus" },
    },
    actor,
    details: ["Material dikembalikan ke stok: 1"],
    occurredAt: base.createdAt,
  });
  assert.match(deleted, /^🔔 PermataOps · Tiket Dihapus/);
  assert.match(deleted, /Dihapus oleh: Helpdesk \(HELPDESK\)/);
  assert.match(deleted, /Jenis Pemeliharaan: Inspeksi/);
  assert.match(deleted, /Teknisi: Teknisi B/);
  assert.match(deleted, /Material dikembalikan ke stok: 1/);
  assert.doesNotMatch(deleted, /Link Tiket:/);
});

test("template Telegram aktivitas pengerjaan kumulatif format INFO TIKET / AKTIVITAS", () => {
  const ticket = {
    id: "ticket-activity-1",
    ticketNumber: "M77",
    type: "MAINTENANCE",
    customerName: "Pelanggan Aktivitas",
    status: "PROSES",
    assignments: [{ status: "DIAMBIL", technician: { name: "Teknisi A" } }],
    maintenance: { kendala: "No Internet" },
  };

  const first = buildTicketTelegramMessage({
    action: "Aktivitas Pengerjaan",
    ticket,
    activities: [
      { description: "Cek kabel di rumah pelanggan", createdAt: "2026-12-21T03:15:00.000Z" },
    ],
  });
  assert.equal(
    first,
    [
      "INFO TIKET",
      "Tiket: M77",
      "Jenis: Maintenance",
      "Pelanggan: Pelanggan Aktivitas",
      "Status: Proses",
      "Teknisi: Teknisi A",
      "",
      "AKTIVITAS",
      "10:15 - Cek kabel di rumah pelanggan",
    ].join("\n")
  );

  const second = buildTicketTelegramMessage({
    action: "Aktivitas Pengerjaan",
    ticket,
    activities: [
      { description: "Cek kabel di rumah pelanggan", createdAt: "2026-12-21T03:15:00.000Z" },
      { description: "Ganti konektor", createdAt: "2026-12-21T03:40:00.000Z" },
    ],
  });
  assert.match(second, /\nAKTIVITAS\n10:15 - Cek kabel di rumah pelanggan\n10:40 - Ganti konektor$/);
  assert.equal(second, buildTicketTelegramMessage({
    action: "Aktivitas Pengerjaan",
    ticket,
    activities: [
      { description: "Cek kabel di rumah pelanggan", createdAt: "2026-12-21T03:15:00.000Z" },
      { description: "Ganti konektor", createdAt: "2026-12-21T03:40:00.000Z" },
    ],
  }));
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
    "Aktivitas Pengerjaan": "3",
    "Tiket Dipending": "3",
    "Tiket Dilanjutkan": "3",
    "Tiket Dihapus": "4",
    "Tiket Dibatalkan": "4",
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
      if (action === "Aktivitas Pengerjaan") {
        assert.match(posts[0].message, /^INFO TIKET/);
      } else {
        assert.match(posts[0].message, new RegExp(`🔔 PermataOps · ${action}`));
      }
      assert.doesNotMatch(posts[0].message, /TIKET MAINTENANCE BARU/);
      assert.equal(posts[0].threadId, expectedThreadByAction[action], action);
      if (action === "Tiket Dihapus") {
        assert.equal("button" in posts[0], false, action);
      } else {
        assert.deepEqual(
          posts[0].button,
          {
            text: "Lihat Tiket",
            url: "https://ops.example.com/dashboard/tickets/ticket-route-1",
          },
          action
        );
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
      "Tiket Dibatalkan",
      "Aktivitas Pengerjaan",
      "Tiket Dipending",
      "Tiket Dilanjutkan",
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
      if (action === "Aktivitas Pengerjaan") {
        assert.match(posts[0].message, /^INFO TIKET/);
      } else {
        assert.match(posts[0].message, new RegExp(`🔔 PermataOps · ${action}`));
      }
      assert.equal(posts[0].threadId, expectedThreadByAction[action], action);
      if (action === "Tiket Dihapus") {
        assert.equal("button" in posts[0], false, action);
      } else {
        assert.deepEqual(
          posts[0].button,
          {
            text: "Lihat Tiket",
            url: "https://ops.example.com/dashboard/tickets/ticket-route-1",
          },
          action
        );
      }
    }

    // Opsi Gunakan Broadcast nonaktif: Tiket Baru tetap ke Telegram, WhatsApp
    // tidak dikirim.
    posts.length = 0;
    const disabledBroadcast = await notifyTicketAction({
      action: "Tiket Baru",
      ticket,
      actor,
      whatsappEnabled: false,
    });
    assert.equal(disabledBroadcast.ok, true);
    assert.equal(disabledBroadcast.mode, "whatsapp");
    assert.equal(disabledBroadcast.telegram.ok, true);
    assert.equal(disabledBroadcast.whatsapp.skipped, true);
    assert.equal(disabledBroadcast.whatsapp.error, "broadcast_disabled");
    assert.equal(posts.length, 1);
    assert.equal(posts[0].channel, "telegram");
    assert.equal(
      posts.some((post) => post.channel === "whatsapp"),
      false
    );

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
