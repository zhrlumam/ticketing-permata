"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";
import { THEME_MODES, THEME_OPTIONS } from "@/lib/theme";
import { usePresence } from "@/lib/use-presence";

const THEME_ICONS = {
  [THEME_MODES.LIGHT]: Sun,
  [THEME_MODES.DARK]: Moon,
  [THEME_MODES.SYSTEM]: Monitor,
};

export function ThemeToggle({ className }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const shouldRenderMenu = usePresence(open, 160);

  const ActiveIcon =
    resolvedTheme === THEME_MODES.DARK ? Moon : Sun;

  useEffect(() => {
    if (!open) return undefined;

    function handleClickOutside(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const activeLabel =
    THEME_OPTIONS.find((option) => option.value === theme)?.label || "Sistem";

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Ubah tema, saat ini ${activeLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Tema: ${activeLabel}`}
        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-foreground transition hover:border-primary/40 hover:bg-brand-soft/50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/20 sm:h-9"
      >
        <ActiveIcon className="size-4" aria-hidden="true" />
        <span className="hidden text-xs font-medium xl:inline">{activeLabel}</span>
        <ChevronDown
          className={cn(
            "size-3.5 text-muted-foreground transition-transform duration-150 ease-out",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>

      {shouldRenderMenu ? (
        <div
          role="menu"
          aria-label="Pilih tema tampilan"
          className={cn(
            "fixed top-15 right-3 z-50 w-56 max-w-[calc(100vw-1.5rem)] origin-top-right overflow-hidden rounded-[14px] border border-border bg-card p-1.5 shadow-[0_14px_36px_rgba(15,23,42,0.16)] sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2",
            open
              ? "animate-in fade-in-0 zoom-in-95 duration-150 ease-out"
              : "pointer-events-none animate-out fade-out-0 zoom-out-95 duration-150 ease-out fill-mode-forwards"
          )}
        >
          <p className="px-3 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Tampilan
          </p>
          {THEME_OPTIONS.map((option) => {
            const Icon = THEME_ICONS[option.value] || Monitor;
            const isActive = theme === option.value;

            return (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                onClick={() => {
                  setTheme(option.value);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left transition-colors",
                  isActive
                    ? "bg-brand-soft text-primary"
                    : "text-foreground hover:bg-muted/70"
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold">
                    {option.label}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    {option.description}
                  </span>
                </span>
                {isActive ? (
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
