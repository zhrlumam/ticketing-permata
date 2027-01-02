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
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

const MOBILE_BREAKPOINT = 640;
const VIEWPORT_GUTTER = 8;
const ANCHOR_GAP = 6;
const PANEL_MAX_HEIGHT = 280;
const PANEL_MIN_HEIGHT = 120;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Combobox teks bebas: pengguna dapat memilih dari daftar saran atau mengetik
 * nilai baru. Daftar saran dirender lewat portal agar tidak terpotong dialog.
 */
export function FreeTextCombobox({
  id,
  name,
  value = "",
  onChange,
  options = [],
  placeholder = "Pilih atau ketik...",
  emptyText = "Belum ada saran.",
  disabled = false,
  required = false,
  autoComplete = "off",
  className,
}) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const listboxId = `${controlId}-listbox`;

  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [portalContainer, setPortalContainer] = useState(null);
  const [position, setPosition] = useState(null);

  const filteredOptions = useMemo(() => {
    const query = filterText.trim().toLowerCase();
    const unique = [];
    const seen = new Set();
    for (const raw of options || []) {
      const label = String(raw ?? "").trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(label);
    }
    if (!query) return unique;
    return unique.filter((label) => label.toLowerCase().includes(query));
  }, [options, filterText]);

  const trimmedValue = String(value ?? "").trim();
  const typedNotInList =
    filterText.trim().length > 0 &&
    !filteredOptions.some(
      (label) => label.toLowerCase() === filterText.trim().toLowerCase()
    );
  const optionsCount = filteredOptions.length + (typedNotInList ? 1 : 0);

  const updatePosition = useCallback(() => {
    const input = inputRef.current;
    if (!input || typeof window === "undefined") return;

    const rect = input.getBoundingClientRect();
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
      spaceBelow < PANEL_MIN_HEIGHT && spaceAbove > spaceBelow;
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
      setFilterText("");
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function commitValue(nextValue) {
    onChange?.(String(nextValue ?? "").trim());
    setFilterText("");
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleSelect(label) {
    commitValue(label);
  }

  function handleInputChange(event) {
    const next = event.target.value;
    onChange?.(next);
    setFilterText(next);
    setActiveIndex(-1);
    if (!open) {
      setOpen(true);
      updatePosition();
    }
  }

  function handleKeyDown(event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(-1);
        updatePosition();
        return;
      }
      if (optionsCount > 0) {
        setActiveIndex((prev) => (prev + 1) % optionsCount);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        updatePosition();
        return;
      }
      if (optionsCount > 0) {
        setActiveIndex((prev) =>
          prev <= 0 ? optionsCount - 1 : prev - 1
        );
      }
      return;
    }
    if (event.key === "Enter") {
      if (open) {
        event.preventDefault();
        if (activeIndex >= 0 && activeIndex < filteredOptions.length) {
          handleSelect(filteredOptions[activeIndex]);
        } else if (typedNotInList) {
          commitValue(filterText);
        } else if (filteredOptions.length === 1) {
          handleSelect(filteredOptions[0]);
        } else {
          setOpen(false);
          setFilterText("");
        }
      }
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setFilterText("");
    }
  }

  const canRenderListbox = Boolean(
    open &&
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
    >
      <div
        id={listboxId}
        role="listbox"
        style={{ maxHeight: `${position.maxHeight}px` }}
        className="overflow-y-auto overscroll-contain rounded-[14px] border border-border bg-card p-1 shadow-[0_14px_36px_rgba(15,23,42,0.18)]"
      >
        {typedNotInList ? (
          <button
            type="button"
            role="option"
            aria-selected={false}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => commitValue(filterText)}
            className={cn(
              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition hover:bg-muted/70",
              activeIndex === filteredOptions.length
                ? "bg-brand-soft text-primary"
                : "text-foreground"
            )}
          >
            <span className="min-w-0 truncate">
              Gunakan &ldquo;{filterText.trim()}&rdquo;
            </span>
            <span className="shrink-0 text-[10px] text-muted-foreground">
              ketik baru
            </span>
          </button>
        ) : null}

        {filteredOptions.length === 0 && !typedNotInList ? (
          <p className="px-3 py-4 text-center text-xs text-muted-foreground">
            {emptyText}
          </p>
        ) : (
          filteredOptions.map((label, index) => {
            const isSelected =
              trimmedValue.toLowerCase() === label.toLowerCase();
            const isActive = activeIndex === index;
            return (
              <button
                key={label}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleSelect(label)}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition",
                  isSelected
                    ? "bg-brand-soft font-semibold text-primary"
                    : isActive
                      ? "bg-muted/70 text-foreground"
                      : "text-foreground hover:bg-muted/70"
                )}
              >
                <span className="min-w-0 truncate">{label}</span>
                {isSelected ? (
                  <Check className="size-3.5 shrink-0 text-primary" />
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  ) : null;

  return (
    <div
      ref={containerRef}
      className={cn("relative w-full min-w-0 max-w-full", className)}
    >
      <div className="relative flex min-w-0 items-center">
        <input
          ref={inputRef}
          id={controlId}
          name={name}
          type="text"
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(-1);
            updatePosition();
          }}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          required={required}
          placeholder={placeholder}
          autoComplete={autoComplete}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-autocomplete="list"
          className="h-11 w-full min-w-0 max-w-full rounded-xl border border-input bg-card px-3.5 py-2 pr-16 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-60 sm:h-10"
        />
        {value && !disabled ? (
          <button
            type="button"
            onClick={() => commitValue("")}
            aria-label="Hapus nama sales"
            className="absolute right-8 inline-flex size-6 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => {
            if (!open) {
              inputRef.current?.focus();
              setOpen(true);
              updatePosition();
            } else {
              setOpen(false);
            }
          }}
          aria-label="Buka daftar saran"
          className="absolute right-2.5 inline-flex size-6 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <ChevronDown
            className={cn(
              "size-4 transition-transform duration-150 ease-out",
              open && "rotate-180"
            )}
          />
        </button>
      </div>

      {canRenderListbox ? createPortal(listbox, portalContainer) : null}
    </div>
  );
}
