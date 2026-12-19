"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  normalizeThemeMode,
  resolveThemeMode,
  THEME_MODES,
  THEME_STORAGE_KEY,
} from "@/lib/theme";

const ThemeContext = createContext(null);

function readStoredTheme() {
  try {
    return normalizeThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return THEME_MODES.SYSTEM;
  }
}

function getSystemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(THEME_MODES.SYSTEM);
  const [resolvedTheme, setResolvedTheme] = useState(THEME_MODES.LIGHT);
  const initializedRef = useRef(false);

  const applyTheme = useCallback((mode) => {
    const nextTheme = normalizeThemeMode(mode);
    const resolved = resolveThemeMode(nextTheme, getSystemPrefersDark());
    const root = document.documentElement;

    root.classList.toggle("dark", resolved === THEME_MODES.DARK);
    root.style.colorScheme = resolved;

    setResolvedTheme((prev) => (prev === resolved ? prev : resolved));
  }, []);

  const setTheme = useCallback(
    (nextTheme) => {
      const normalized = normalizeThemeMode(nextTheme);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
      } catch {
        // Abaikan jika storage tidak tersedia (mode privat/restriksi browser).
      }
      applyTheme(normalized);
      setThemeState(normalized);
    },
    [applyTheme]
  );

  useEffect(() => {
    const initial = initializedRef.current ? theme : readStoredTheme();
    initializedRef.current = true;
    if (initial !== theme) {
      setThemeState(initial);
    }
    applyTheme(initial);

    if (initial !== THEME_MODES.SYSTEM) {
      return undefined;
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = () => applyTheme(THEME_MODES.SYSTEM);
    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, [theme, applyTheme]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const nextTheme = normalizeThemeMode(event.newValue);
      applyTheme(nextTheme);
      setThemeState(nextTheme);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [applyTheme]);

  const value = useMemo(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
    }),
    [theme, resolvedTheme, setTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme harus dipakai di dalam ThemeProvider.");
  }
  return context;
}
