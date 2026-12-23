import { cn } from "@/lib/utils";

/**
 * Header halaman internal ringkas dengan heading, deskripsi singkat, dan slot aksi.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  badge,
  actions,
  className,
}) {
  return (
    <section
      className={cn(
        "flex flex-wrap items-center justify-between gap-3",
        className
      )}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            {eyebrow}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-lg font-semibold tracking-tight text-foreground sm:text-xl">
            {title}
          </h2>
          {badge}
        </div>
        {description ? (
          <p className="max-w-2xl text-xs text-muted-foreground sm:text-sm">
            {description}
          </p>
        ) : null}
      </div>

      {actions ? (
        <div className="flex w-full min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 [&>*]:min-w-0 [&>*]:max-w-full [&>*]:w-full sm:w-auto sm:[&>*]:w-auto">
          {actions}
        </div>
      ) : null}
    </section>
  );
}
