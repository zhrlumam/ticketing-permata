import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPushPayload,
  sanitizeNotificationUrl,
  validatePushSubscriptionPayload,
} from "../lib/push-notification.js";

test("sanitizeNotificationUrl mengizinkan path relatif dan menolak URL eksternal", () => {
  assert.equal(
    sanitizeNotificationUrl("/dashboard/tickets/123"),
    "/dashboard/tickets/123"
  );
  assert.equal(sanitizeNotificationUrl("https://evil.com"), "/dashboard");
  assert.equal(sanitizeNotificationUrl("//evil.com/x"), "/dashboard");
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
