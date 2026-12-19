export const THEME_STORAGE_KEY = "permataops-theme";

export const THEME_MODES = {
  LIGHT: "light",
  DARK: "dark",
  SYSTEM: "system",
};

export const THEME_OPTIONS = [
  {
    value: THEME_MODES.LIGHT,
    label: "Terang",
    description: "Tampilan light mode",
  },
  {
    value: THEME_MODES.DARK,
    label: "Gelap",
    description: "Tampilan dark mode",
  },
  {
    value: THEME_MODES.SYSTEM,
    label: "Sistem",
    description: "Ikuti pengaturan perangkat",
  },
];

export function isThemeMode(value) {
  return Object.values(THEME_MODES).includes(value);
}

export function normalizeThemeMode(value) {
  return isThemeMode(value) ? value : THEME_MODES.SYSTEM;
}

export function resolveThemeMode(theme, prefersDark) {
  if (theme === THEME_MODES.DARK) return THEME_MODES.DARK;
  if (theme === THEME_MODES.LIGHT) return THEME_MODES.LIGHT;
  return prefersDark ? THEME_MODES.DARK : THEME_MODES.LIGHT;
}

/**
 * Script inline yang dijalankan sebelum React hydrate agar tema tersimpan
 * langsung diterapkan tanpa kilatan tampilan terang.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(
  THEME_STORAGE_KEY
)};var s=localStorage.getItem(k);var t=(s==="light"||s==="dark"||s==="system")?s:"system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;
