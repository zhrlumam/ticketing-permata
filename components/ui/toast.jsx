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
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from "lucide-react";
import { cn } from "@/lib/utils";

const ToastContext = createContext(null);

const TONE_MAP = {
  success: {
    icon: CheckCircle2,
    classes: "border-success/30 bg-card text-foreground",
    iconClass: "bg-success-soft text-success",
  },
  error: {
    icon: AlertCircle,
    classes: "border-danger/30 bg-card text-foreground",
    iconClass: "bg-danger-soft text-danger",
  },
  warning: {
    icon: AlertTriangle,
    classes: "border-warning/30 bg-card text-foreground",
    iconClass: "bg-warning-soft text-warning",
  },
  info: {
    icon: Info,
    classes: "border-primary/20 bg-card text-foreground",
    iconClass: "bg-info-soft text-info",
  },
};

/**
 * Provider global untuk notifikasi toast sukses, error, warning, dan info.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
    };
  }, []);

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }

    const removeKey = `${id}:remove`;
    if (timersRef.current.has(removeKey)) return;

    setToasts((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, leaving: true } : item
      )
    );
    const removeTimer = setTimeout(() => {
      timersRef.current.delete(removeKey);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 160);
    timersRef.current.set(removeKey, removeTimer);
  }, []);

  const showToast = useCallback(
    ({ title, message, variant = "info", duration = 4500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [
        ...prev.slice(-3),
        { id, title, message, variant, leaving: false },
      ]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  const api = useMemo(
    () => ({
      showToast,
      dismissToast,
      success: (message, title = "Berhasil") =>
        showToast({ title, message, variant: "success" }),
      error: (message, title = "Terjadi Kesalahan") =>
        showToast({ title, message, variant: "error" }),
      warning: (message, title = "Perhatian") =>
        showToast({ title, message, variant: "warning" }),
      info: (message, title = "Informasi") =>
        showToast({ title, message, variant: "info" }),
    }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed right-4 bottom-20 left-4 z-50 flex flex-col gap-2 sm:right-6 sm:bottom-6 sm:left-auto sm:w-full sm:max-w-sm"
      >
        {toasts.map((item) => {
          const config = TONE_MAP[item.variant] || TONE_MAP.info;
          const Icon = config.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-[14px] border p-3.5 shadow-[0_8px_24px_rgba(15,23,42,0.1)]",
                config.classes,
                item.leaving
                  ? "pointer-events-none animate-out fade-out-0 slide-out-to-bottom-2 duration-150 ease-out fill-mode-forwards"
                  : "animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-out"
              )}
            >
              <div
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-xl",
                  config.iconClass
                )}
              >
                <Icon className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                {item.title ? (
                  <p className="text-xs font-semibold text-foreground">
                    {item.title}
                  </p>
                ) : null}
                {item.message ? (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {item.message}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Tutup notifikasi"
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
      dismissToast: () => {},
      success: () => {},
      error: () => {},
      warning: () => {},
      info: () => {},
    };
  }
  return ctx;
}
