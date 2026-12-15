import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeClientErrorPayload } from "@/lib/client-error-report";

test("payload error browser dibersihkan dan dibatasi panjangnya", () => {
  const payload = sanitizeClientErrorPayload({
    message: "  TypeError: x is not a function  ",
    path: "/dashboard/tickets/abc",
    source: "https://localhost:3000/_next/static/chunk.js",
    line: "42",
    column: 7.9,
    digest: "D123",
    stack: "x".repeat(5000),
  });
  assert.equal(payload.message, "TypeError: x is not a function");
  assert.equal(payload.path, "/dashboard/tickets/abc");
  assert.equal(payload.line, 42);
  assert.equal(payload.column, 7);
  assert.equal(payload.digest, "D123");
  assert.ok(payload.stack.length <= 2000);
});

test("payload tanpa pesan atau path tidak valid ditolak/dibersihkan", () => {
  assert.equal(sanitizeClientErrorPayload({}), null);
  assert.equal(sanitizeClientErrorPayload({ message: "   " }), null);
  const payload = sanitizeClientErrorPayload({
    message: "boom",
    path: "https://evil.example/phish",
    line: -1,
  });
  assert.equal(payload.path, null);
  assert.equal(payload.line, null);
});
