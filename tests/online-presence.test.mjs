import test from "node:test";
import assert from "node:assert/strict";
import {
  HEARTBEAT_INTERVAL_MS,
  ONLINE_TIMEOUT_MS,
  isUserOnline,
  sanitizeActivePath,
  serializeUserPresence,
} from "../lib/online-presence.js";

test("konstanta interval heartbeat 30 detik dan timeout 90 detik", () => {
  assert.equal(HEARTBEAT_INTERVAL_MS, 30_000);
  assert.equal(ONLINE_TIMEOUT_MS, 90_000);
});

test("sanitizeActivePath membersihkan query/hash dan menolak URL eksternal", () => {
  assert.equal(
    sanitizeActivePath("/dashboard/tickets?status=BARU#top"),
    "/dashboard/tickets"
  );
  assert.equal(sanitizeActivePath("//evil.com/phish"), null);
  assert.equal(sanitizeActivePath("https://evil.com"), null);
  assert.equal(sanitizeActivePath(""), null);
  assert.equal(sanitizeActivePath(null), null);
});

test("isUserOnline menganggap ONLINE maksimal 90 detik dan OFFLINE setelahnya", () => {
  const now = 1_700_000_000_000;

  assert.equal(
    isUserOnline({ isOnline: true, lastSeenAt: new Date(now - 30_000) }, now),
    true
  );
  assert.equal(
    isUserOnline({ isOnline: true, lastSeenAt: new Date(now - 90_000) }, now),
    true
  );
  assert.equal(
    isUserOnline({ isOnline: true, lastSeenAt: new Date(now - 90_001) }, now),
    false
  );
  assert.equal(
    isUserOnline({ isOnline: false, lastSeenAt: new Date(now - 1_000) }, now),
    false
  );
  assert.equal(isUserOnline({ isOnline: true, lastSeenAt: null }, now), false);
});

test("serializeUserPresence menyembunyikan data sensitif dan membersihkan activePath saat offline", () => {
  const now = 1_700_000_000_000;
  const offlineUser = serializeUserPresence(
    {
      id: "u1",
      name: "Budi",
      email: "budi@example.com",
      password: "secret-hash",
      role: { name: "TEKNISI" },
      isOnline: true,
      lastLoginAt: new Date(now - 600_000),
      lastSeenAt: new Date(now - 120_000),
      activePath: "/dashboard/tickets",
    },
    now
  );

  assert.equal(offlineUser.isOnline, false);
  assert.equal(offlineUser.status, "OFFLINE");
  assert.equal(offlineUser.activePath, null);
  assert.equal("password" in offlineUser, false);
  assert.equal("email" in offlineUser, false);
});
