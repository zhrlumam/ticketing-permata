import { BrandLogo } from "@/components/shared/brand-logo";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { cn } from "@/lib/utils";

/**
 * Identitas visual aplikasi: logo + wordmark.
 *
 * `showTagline` mengatur apakah keterangan "Operational Management System"
 * ditampilkan di bawah wordmark.
 */
export function BrandIdentity({
  size = "md",
  collapsed = false,
  showTagline = true,
  className,
  logoClassName,
  taglineClassName,
}) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center",
        collapsed ? "gap-1.5" : "gap-2.5",
        className
      )}
    >
      <BrandLogo
        size={36}
        className={cn(
          collapsed ? "size-7" : "size-8 sm:size-9",
          logoClassName
        )}
      />

      <BrandWordmark
        size={size}
        collapsed={collapsed}
        showTagline={showTagline}
        taglineClassName={taglineClassName}
      />
    </span>
  );
}
