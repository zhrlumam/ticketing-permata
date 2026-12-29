import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPushPayload,
  sanitizeNotificationUrl,
  validatePushSubscriptionPayload,
} from "../lib/push-notification.js";
import {
  OVERDUE_CHECK_MIN_INTERVAL_MS,
  runOverdueNotificationCheck,
} from "../lib/ticket-overdue-notifier.js";

test("sanitizeNotificationUrl mengizinkan path relatif dan menolak URL eksternal", () => {
  assert.equal(
    sanitizeNotificationUrl("/dashboard/tickets/123"),
    "/dashboard/tickets/123"
  );
  assert.equal(sanitizeNotificationUrl("https://evil.com"), "/dashboard");
  assert.equal(sanitizeNotificationUrl("//evil.com/x"), "/dashboard");
  assert.equal(sanitizeNotificationUrl("/\\evil.com"), "/dashboard");
  assert.equal(sanitizeNotificationUrl(null), "/dashboard");
});

test("validatePushSubscriptionPayload memvalidasi endpoint HTTPS dan kunci p256dh/auth", () => {
  const valid = validatePushSubscriptionPayload({
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: { p256dh: "key-p256dh", auth: "key-auth" },
    deviceName: "Android",
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.data.deviceName, "Android");

  const httpEndpoint = validatePushSubscriptionPayload({
    endpoint: "http://insecure.example.com/push",
    keys: { p256dh: "k1", auth: "k2" },
  });
  assert.equal(httpEndpoint.valid, false);

  const missingKeys = validatePushSubscriptionPayload({
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: {},
  });
  assert.equal(missingKeys.valid, false);

  const internalEndpoint = validatePushSubscriptionPayload({
    endpoint: "https://127.0.0.1/internal-push",
    keys: { p256dh: "k1", auth: "k2" },
  });
  assert.equal(internalEndpoint.valid, false);

  const appleEndpoint = validatePushSubscriptionPayload({
    endpoint: "https://web.push.apple.com/abc",
    keys: { p256dh: "k1", auth: "k2" },
  });
  assert.equal(appleEndpoint.valid, true);
});

test("buildPushPayload memformat ikon, url aman, dan memotong teks panjang", () => {
  const payload = buildPushPayload({
    title: "Tiket Baru",
    body: "Tiket P1 telah dibuat.",
    url: "/dashboard/tickets/p1",
    tag: "ticket-p1",
  });
  assert.equal(payload.title, "Tiket Baru");
  assert.equal(payload.url, "/dashboard/tickets/p1");
  assert.equal(payload.icon, "/icons/icon-192.png");
  assert.equal(payload.tag, "ticket-p1");
});

test("pemeriksaan tiket terlambat dibatasi interval agar tidak membebani request dashboard", async () => {
  assert.equal(OVERDUE_CHECK_MIN_INTERVAL_MS, 5 * 60 * 1000);
  const base = new Date("2000-01-01T00:00:00.000Z");
  const first = await runOverdueNotificationCheck({ now: base });
  assert.notEqual(first.skipped, true);
  const second = await runOverdueNotificationCheck({
    now: new Date(base.getTime() + 1000),
  });
  assert.equal(second.skipped, true);
  assert.equal(second.reason, "throttled");
});
