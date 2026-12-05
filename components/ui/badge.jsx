import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-sans text-xs font-medium whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "border-primary/20 bg-brand-soft text-primary",
        secondary: "border-purple/20 bg-purple-soft text-purple",
        outline: "border-border bg-card text-foreground",
        info: "border-primary/20 bg-info-soft text-info",
        success: "border-emerald-500/20 bg-success-soft text-success",
        warning: "border-amber-500/25 bg-warning-soft text-warning",
        warm: "border-purple-light/25 bg-purple-soft text-purple",
        destructive: "border-red-500/20 bg-danger-soft text-danger",
        muted: "border-border bg-muted text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export function Badge({ className, variant, ...props }) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}
