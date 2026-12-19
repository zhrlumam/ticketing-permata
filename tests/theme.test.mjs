import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeThemeMode,
  resolveThemeMode,
  THEME_INIT_SCRIPT,
  THEME_MODES,
  THEME_OPTIONS,
  THEME_STORAGE_KEY,
} from "@/lib/theme";

test("pilihan tema mencakup Terang, Gelap, dan Sistem", () => {
  assert.deepEqual(
    THEME_OPTIONS.map((option) => option.value),
    ["light", "dark", "system"]
  );
  assert.equal(new Set(THEME_OPTIONS.map((option) => option.label)).size, 3);
});

test("nilai tema tidak dikenal dinormalisasi ke Sistem", () => {
  assert.equal(normalizeThemeMode("dark"), THEME_MODES.DARK);
  assert.equal(normalizeThemeMode("light"), THEME_MODES.LIGHT);
  assert.equal(normalizeThemeMode("system"), THEME_MODES.SYSTEM);
  assert.equal(normalizeThemeMode(null), THEME_MODES.SYSTEM);
  assert.equal(normalizeThemeMode("sepia"), THEME_MODES.SYSTEM);
});

test("tema Sistem mengikuti preferensi perangkat", () => {
  assert.equal(resolveThemeMode("system", true), "dark");
  assert.equal(resolveThemeMode("system", false), "light");
  assert.equal(resolveThemeMode("light", true), "light");
  assert.equal(resolveThemeMode("dark", false), "dark");
});

test("script awal tema membaca localStorage dan prefers-color-scheme", () => {
  assert.ok(THEME_INIT_SCRIPT.includes(JSON.stringify(THEME_STORAGE_KEY)));
  assert.ok(THEME_INIT_SCRIPT.includes("prefers-color-scheme: dark"));
  assert.ok(THEME_INIT_SCRIPT.includes('classList.toggle("dark"'));
});
