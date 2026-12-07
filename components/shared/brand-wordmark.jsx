import { cn } from "@/lib/utils";

const NAME_SIZE_CLASSES = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg",
  xl: "text-xl",
};

/**
 * Wordmark teks identitas aplikasi.
 *
 * Dipakai sebagai pengganti sementara logo resmi: hanya teks, tanpa gambar
 * atau placeholder logo. Struktur komponen sengaja dibuat terpisah agar logo
 * asli dapat dipasang kemudian tanpa mengubah seluruh pemanggil.
 */
export function BrandWordmark({
  size = "md",
  collapsed = false,
  showTagline = true,
  className,
  taglineClassName,
}) {
  const nameSizeClass = NAME_SIZE_CLASSES[size] || NAME_SIZE_CLASSES.md;

  if (collapsed) {
    return (
      <span
        title="PermataOps"
        className={cn(
          "font-heading font-semibold tracking-tight text-primary",
          nameSizeClass,
          className
        )}
      >
        PO
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex min-w-0 flex-col justify-center leading-tight",
        className
      )}
    >
      <span
        className={cn(
          "font-heading font-semibold tracking-tight text-foreground",
          nameSizeClass
        )}
      >
        Permata<span className="text-primary">Ops</span>
      </span>

      {showTagline ? (
        <span
          className={cn(
            "truncate text-[10px] font-medium uppercase tracking-wider text-muted-foreground",
            taglineClassName
          )}
        >
          Operational Management System
        </span>
      ) : null}
    </span>
  );
}
