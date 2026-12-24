"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePresence } from "@/lib/use-presence";

const MOBILE_BREAKPOINT = 640;
const VIEWPORT_GUTTER = 8;
const ANCHOR_GAP = 6;
const PANEL_MAX_HEIGHT = 320;
const PANEL_MIN_HEIGHT = 140;
const PANEL_PREFERRED_HEIGHT = 240;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Dropdown pencarian reusable untuk memilih item dari daftar besar atau hasil API.
 * Listbox dirender lewat portal dengan posisi fixed yang selalu dibatasi viewport:
 * di mobile selebar layar (tanpa gutter), di desktop mengikuti lebar kontrol dan
 * digeser agar tidak keluar layar. Popup juga flip ke atas bila ruang bawah kurang,
 * sehingga tidak terpotong card/dialog yang memakai overflow hidden/auto.
 */
export function SearchableCombobox({
  id,
  value = "",
  onChange,
  options = [],
  placeholder = "Pilih data...",
  searchPlaceholder = "Ketik untuk mencari...",
  emptyText = "Data tidak ditemukan.",
  loading = false,
  error = "",
  disabled = false,
  onSearchChange,
  clearable = true,
  ariaLabel,
  className,
}) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [portalContainer, setPortalContainer] = useState(null);
  const [position, setPosition] = useState(null);
  const shouldRenderListbox = usePresence(open, 160);

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter((opt) => {
      const haystack = [
        opt.label,
        opt.sublabel,
        opt.meta,
        opt.searchText,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(trimmed);
    });
  }, [options, query]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") return;

    const rect = trigger.getBoundingClientRect();
    const visualViewport = window.visualViewport;
    const viewportWidth = Math.max(
      0,
      visualViewport?.width ?? window.innerWidth
    );
    const viewportHeight = Math.max(
      0,
      visualViewport?.height ?? window.innerHeight
    );
    const viewportLeft = visualViewport?.offsetLeft ?? 0;
    const viewportTop = visualViewport?.offsetTop ?? 0;
    const viewportBottom = viewportTop + viewportHeight;
    const maxWidth = Math.max(0, viewportWidth - VIEWPORT_GUTTER * 2);
    const isMobile = viewportWidth < MOBILE_BREAKPOINT;

    let width;
    let left;
    if (isMobile) {
      width = maxWidth;
      left = viewportLeft + VIEWPORT_GUTTER;
    } else {
      width = Math.min(Math.max(rect.width, 220), maxWidth);
      left = Math.min(
        Math.max(rect.left, viewportLeft + VIEWPORT_GUTTER),
        viewportLeft + viewportWidth - VIEWPORT_GUTTER - width
      );
    }

    const belowTop = rect.bottom + ANCHOR_GAP;
    const aboveTop = rect.top - ANCHOR_GAP;
    const spaceBelow = Math.max(
      0,
      viewportBottom - belowTop - VIEWPORT_GUTTER
    );
    const spaceAbove = Math.max(
      0,
      aboveTop - viewportTop - VIEWPORT_GUTTER
    );
    const placeAbove =
      spaceBelow < PANEL_PREFERRED_HEIGHT && spaceAbove > spaceBelow;
    const available = placeAbove ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(
      PANEL_MAX_HEIGHT,
      Math.max(PANEL_MIN_HEIGHT, available)
    );

    const next = {
      left: Math.max(viewportLeft, Math.round(left)),
      width: Math.max(0, Math.round(width)),
      top: Math.round(placeAbove ? aboveTop : belowTop),
      placement: placeAbove ? "above" : "below",
      maxHeight: Math.round(maxHeight),
    };

    setPosition((previous) => {
      if (
        previous &&
        previous.left === next.left &&
        previous.width === next.width &&
        previous.top === next.top &&
        previous.placement === next.placement &&
        previous.maxHeight === next.maxHeight
      ) {
        return previous;
      }
      return next;
    });
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (!open) return undefined;

    const host = containerRef.current;
    if (host) {
      // Tetap di dalam DOM dialog (bila ada) supaya focus trap & outside-press
      // dialog tidak menganggap interaksi combobox sebagai klik di luar dialog.
      const dialog = host.closest('[role="dialog"]');
      setPortalContainer(dialog || document.body);
    }

    updatePosition();

    const visualViewport = window.visualViewport;
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    visualViewport?.addEventListener("resize", updatePosition);
    visualViewport?.addEventListener("scroll", updatePosition);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      visualViewport?.removeEventListener("resize", updatePosition);
      visualViewport?.removeEventListener("scroll", updatePosition);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      const target = event.target;
      if (containerRef.current?.contains(target)) return;
      if (dropdownRef.current?.contains(target)) return;
      setOpen(false);
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !shouldRenderListbox) return undefined;

    const timer = setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 10);
    return () => clearTimeout(timer);
  }, [open, shouldRenderListbox]);

  function handleQueryChange(nextValue) {
    setQuery(nextValue);
    if (onSearchChange) {
      onSearchChange(nextValue);
    }
  }

  function handleSelect(option) {
    if (option.disabled) return;
    onChange(option.value, option);
    setOpen(false);
    setQuery("");
  }

  function handleClear(event) {
    event.stopPropagation();
    onChange("", null);
    setQuery("");
    if (onSearchChange) {
      onSearchChange("");
    }
  }

  const canRenderListbox = Boolean(
    shouldRenderListbox &&
      portalContainer &&
      position &&
      typeof document !== "undefined"
  );

  const listbox = canRenderListbox ? (
    <div
      ref={dropdownRef}
      style={{
        position: "fixed",
        left: `${position.left}px`,
        top: `${position.top}px`,
        width: `${position.width}px`,
        zIndex: 80,
        ...(position.placement === "above"
          ? { transform: "translateY(-100%)" }
          : null),
      }}
      className={open ? undefined : "pointer-events-none"}
    >
      <div
        id={`${controlId}-listbox`}
        role="listbox"
        style={{ maxHeight: `${position.maxHeight}px` }}
        className={cn(
          "flex flex-col overflow-hidden rounded-[14px] border border-border bg-card shadow-[0_14px_36px_rgba(15,23,42,0.18)]",
          position.placement === "above" ? "origin-bottom" : "origin-top",
          open
            ? cn(
                "animate-in fade-in-0 zoom-in-95 duration-150 ease-out",
                position.placement === "above"
                  ? "slide-in-from-bottom-1"
                  : "slide-in-from-top-1"
              )
            : cn(
                "pointer-events-none animate-out fade-out-0 zoom-out-95 duration-150 ease-out fill-mode-forwards",
                position.placement === "above"
                  ? "slide-out-to-bottom-1"
                  : "slide-out-to-top-1"
              )
        )}
      >
        <div className="shrink-0 border-b border-border p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 w-full min-w-0 rounded-lg border border-input bg-background pr-8 pl-8 font-sans text-xs text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
            {query ? (
              <button
                type="button"
                onClick={() => handleQueryChange("")}
                aria-label="Bersihkan kata kunci"
                className="absolute top-1/2 right-1.5 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-primary" />
              <span>Mencari data...</span>
            </div>
          ) : error ? (
            <p className="px-3 py-4 text-center text-xs text-danger">{error}</p>
          ) : filteredOptions.length === 0 ? (
            <p className="px-3 py-5 text-center text-xs text-muted-foreground">
              {emptyText}
            </p>
          ) : (
            filteredOptions.map((option) => {
              const isSelected = String(option.value) === String(value);
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={option.disabled}
                  onClick={() => handleSelect(option)}
                  className={cn(
                    "flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl px-3 py-2 text-left transition",
                    isSelected
                      ? "bg-brand-soft text-primary"
                      : "text-foreground hover:bg-muted/70",
                    option.disabled && "cursor-not-allowed opacity-50"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">
                      {option.label}
                    </p>
                    {option.sublabel ? (
                      <p className="truncate text-[11px] text-muted-foreground">
                        {option.sublabel}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {option.meta ? (
                      <span className="max-w-[55%] truncate rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {option.meta}
                      </span>
                    ) : null}
                    {isSelected ? (
                      <Check className="size-3.5 text-primary" />
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div ref={containerRef} className={cn("relative w-full min-w-0 max-w-full", className)}>
      <div className="relative flex min-w-0 items-center">
        <button
          ref={triggerRef}
          id={controlId}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? `${controlId}-listbox` : undefined}
          aria-label={ariaLabel || placeholder}
          onClick={() => {
            if (!disabled) {
              setOpen((prev) => !prev);
            }
          }}
          className={cn(
            "flex min-h-11 w-full min-w-0 max-w-full cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-xl border border-input bg-card px-3.5 py-2 text-left font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10",
            clearable && selectedOption && !disabled && "pr-16"
          )}
        >
          <span className="min-w-0 max-w-full flex-1">
            {selectedOption ? (
              <span className="block max-w-full truncate font-medium text-foreground">
                {selectedOption.label}
                {selectedOption.sublabel ? (
                  <span className="ml-1.5 hidden text-xs font-normal text-muted-foreground sm:inline">
                    · {selectedOption.sublabel}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="block max-w-full truncate text-muted-foreground/80">
                {placeholder}
              </span>
            )}
          </span>

          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out",
              open && "rotate-180"
            )}
          />
        </button>

        {clearable && selectedOption && !disabled ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Hapus pilihan"
            className="absolute right-9 inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {canRenderListbox ? createPortal(listbox, portalContainer) : null}
    </div>
  );
}
