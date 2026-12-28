import { cn } from "@/lib/utils";

const TONE_STYLES = {
  primary: {
    iconWrap: "bg-brand-soft text-primary",
  },
  sky: {
    iconWrap: "bg-info-soft text-info",
  },
  purple: {
    iconWrap: "bg-purple-soft text-purple",
  },
  warning: {
    iconWrap: "bg-warning-soft text-warning",
  },
  success: {
    iconWrap: "bg-success-soft text-success",
  },
  warm: {
    iconWrap: "bg-purple-soft text-purple",
  },
  muted: {
    iconWrap: "bg-muted text-muted-foreground",
  },
};

/**
 * Kartu statistik KPI operasional ringkas dengan font Poppins dan angka tabular.
 */
export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "primary",
  badge,
  className,
  onClick,
  active = false,
}) {
  const style = TONE_STYLES[tone] || TONE_STYLES.primary;
  const interactive = typeof onClick === "function";
  const Component = interactive ? "button" : "div";

  return (
    <Component
      type={interactive ? "button" : undefined}
      onClick={onClick}
      aria-pressed={interactive ? active : undefined}
      className={cn(
        "surface-card min-w-0 p-3.5 text-left sm:p-5",
        interactive &&
          "w-full cursor-pointer transition hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/15",
        active && "border-primary/60 ring-2 ring-primary/20",
        className
      )}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className="text-[11px] leading-snug font-medium text-muted-foreground sm:text-xs">
            {title}
          </p>
          <p className="font-stat mt-1.5 text-lg font-semibold tracking-tight text-foreground sm:text-2xl">
            {value}
          </p>
        </div>

        {Icon ? (
          <div
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-9",
              style.iconWrap
            )}
          >
            <Icon className="size-4" />
          </div>
        ) : null}
      </div>

      {subtitle || badge ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          {subtitle ? (
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : (
            <span />
          )}
          {badge}
        </div>
      ) : null}
    </Component>
  );
}
