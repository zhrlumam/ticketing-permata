import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  buildPaymentReminderMessage,
  buildWhatsappUrl,
  resolveWhatsappContact,
} from "@/lib/phone";
import { getRevenueReport } from "@/lib/revenue-service";

const RUN_ID = `WA-${Date.now()}`;
const PREV_PERIOD = "2099-01";
const CURR_PERIOD = "2099-02";
const cleanup = { customerIds: [], importIds: [] };

test.after(async () => {
  await prisma.revenueEntry.deleteMany({ where: { importId: { in: cleanup.importIds } } });
  await prisma.revenueImport.deleteMany({ where: { id: { in: cleanup.importIds } } });
  await prisma.customer.deleteMany({ where: { id: { in: cleanup.customerIds } } });
  await prisma.$disconnect();
});

test("validasi nomor WhatsApp: kosong, tidak valid, dan valid", () => {
  assert.deepEqual(
    (({ status, message, normalized }) => ({ status, message, normalized }))(
      resolveWhatsappContact(null)
    ),
    { status: "empty", message: "Nomor WhatsApp belum terisi.", normalized: "" }
  );
  assert.equal(resolveWhatsappContact("   ").status, "empty");
  assert.equal(resolveWhatsappContact("123").status, "invalid");
  assert.equal(resolveWhatsappContact("123").message, "Nomor WhatsApp tidak valid.");
  assert.equal(resolveWhatsappContact("0812").status, "invalid");

  const valid = resolveWhatsappContact("0812-3456-7890");
  assert.equal(valid.status, "valid");
  assert.equal(valid.normalized, "6281234567890");
  assert.equal(resolveWhatsappContact("+62 812 3456 7890").normalized, "6281234567890");
});

test("pesan tagihan memuat nama pelanggan dan URL wa.me sesuai nomor ternormalisasi", () => {
  const message = buildPaymentReminderMessage("Budi Santoso");
  assert.equal(
    message,
    "Halo Kak Budi Santoso, kami dari Permata Fiber. Apakah pembayaran internet bulan ini sudah dilakukan? Jika belum, apakah ingin menunda berlangganan dulu? Mohon konfirmasinya. Terima kasih."
  );

  const url = buildWhatsappUrl("6281234567890", message);
  assert.ok(url.startsWith("https://wa.me/6281234567890?text="));
  assert.ok(decodeURIComponent(url.split("?text=")[1]).includes("Budi Santoso"));
});

test("pelanggan tidak bayar dilengkapi nomor WhatsApp dari master Customer", async () => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user di database untuk pengujian.");

  const phoneCustomer = await prisma.customer.create({
    data: { name: `${RUN_ID} Pelanggan Telepon`, phone: "0812-3456-7890" },
    select: { id: true },
  });
  cleanup.customerIds.push(phoneCustomer.id);

  const invalidCustomer = await prisma.customer.create({
    data: { name: `${RUN_ID} Pelanggan Invalid`, phone: "123" },
    select: { id: true },
  });
  cleanup.customerIds.push(invalidCustomer.id);

  const prevImport = await prisma.revenueImport.create({
    data: {
      periodKey: PREV_PERIOD,
      fileName: "wa-test-prev.xlsx",
      totalAmount: 300000,
      entryCount: 3,
      uploadedById: user.id,
    },
    select: { id: true },
  });
  const currImport = await prisma.revenueImport.create({
    data: {
      periodKey: CURR_PERIOD,
      fileName: "wa-test-curr.xlsx",
      totalAmount: 100000,
      entryCount: 1,
      uploadedById: user.id,
    },
    select: { id: true },
  });
  cleanup.importIds.push(prevImport.id, currImport.id);

  await prisma.revenueEntry.createMany({
    data: [
      {
        importId: prevImport.id,
        rowNumber: 1,
        customerName: `${RUN_ID} Pelanggan Telepon`,
        username: "pelanggan.telepon",
        resellerName: "Reseller Tes",
        amount: 100000,
      },
      {
        importId: prevImport.id,
        rowNumber: 2,
        customerName: `${RUN_ID} Pelanggan Invalid`,
        username: "pelanggan.invalid",
        resellerName: "Reseller Tes",
        amount: 100000,
      },
      {
        importId: prevImport.id,
        rowNumber: 3,
        customerName: `${RUN_ID} Pelanggan Tanpa Data`,
        username: "pelanggan.kosong",
        resellerName: "Reseller Tes",
        amount: 100000,
      },
      {
        importId: currImport.id,
        rowNumber: 1,
        customerName: `${RUN_ID} Pelanggan Bertahan`,
        username: "pelanggan.bertahan",
        resellerName: "Reseller Tes",
        amount: 100000,
      },
    ],
  });

  const report = await getRevenueReport({ periodKey: CURR_PERIOD });
  const lost = report.customerComparison.lostCustomers;

  // Perhitungan comparison tidak berubah: 3 pelanggan hilang senilai 300000.
  assert.equal(report.customerComparison.lostCount, 3);
  assert.equal(report.customerComparison.lostAmount, 300000);

  const byUsername = new Map(lost.map((customer) => [customer.username, customer]));
  assert.equal(byUsername.get("pelanggan.telepon")?.phone, "0812-3456-7890");
  assert.equal(
    resolveWhatsappContact(byUsername.get("pelanggan.telepon")?.phone).status,
    "valid"
  );
  assert.equal(byUsername.get("pelanggan.invalid")?.phone, "123");
  assert.equal(
    resolveWhatsappContact(byUsername.get("pelanggan.invalid")?.phone).status,
    "invalid"
  );
  assert.equal(byUsername.get("pelanggan.kosong")?.phone ?? null, null);
  assert.equal(
    resolveWhatsappContact(byUsername.get("pelanggan.kosong")?.phone).status,
    "empty"
  );
});
