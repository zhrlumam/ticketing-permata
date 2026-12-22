"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePresence } from "@/lib/use-presence";

/**
 * Dropdown pencarian reusable untuk memilih item dari daftar besar atau hasil API.
 * Nyaman di desktop maupun layar HP tanpa overflow horizontal.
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
  const searchInputRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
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

  useEffect(() => {
    if (open && searchInputRef.current) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 10);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open]);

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

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <div className="relative flex items-center">
        <button
          id={controlId}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={ariaLabel || placeholder}
          onClick={() => {
            if (!disabled) {
              setOpen((prev) => !prev);
            }
          }}
          className={cn(
            "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-input bg-card px-3.5 py-2 text-left font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10",
            clearable && selectedOption && !disabled && "pr-16"
          )}
        >
          <span className="min-w-0 flex-1">
            {selectedOption ? (
              <span className="block truncate font-medium text-foreground">
                {selectedOption.label}
                {selectedOption.sublabel ? (
                  <span className="ml-1.5 hidden text-xs font-normal text-muted-foreground sm:inline">
                    · {selectedOption.sublabel}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="block truncate text-muted-foreground/80">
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

      {shouldRenderListbox ? (
        <div
          role="listbox"
          className={cn(
            "absolute right-0 left-0 z-50 mt-1.5 origin-top overflow-hidden rounded-[14px] border border-border bg-card shadow-[0_14px_36px_rgba(15,23,42,0.12)]",
            open
              ? "animate-in fade-in-0 zoom-in-95 slide-in-from-top-1 duration-150 ease-out"
              : "pointer-events-none animate-out fade-out-0 zoom-out-95 slide-out-to-top-1 duration-150 ease-out fill-mode-forwards"
          )}
        >
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 w-full rounded-lg border border-input bg-background pr-8 pl-8 font-sans text-xs text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15"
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

          <div className="max-h-60 overflow-y-auto p-1">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-primary" />
                <span>Mencari data...</span>
              </div>
            ) : error ? (
              <p className="px-3 py-4 text-center text-xs text-danger">
                {error}
              </p>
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
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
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
      ) : null}
    </div>
  );
}
