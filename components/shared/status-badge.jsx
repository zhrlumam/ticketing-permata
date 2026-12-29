import { Badge } from "@/components/ui/badge";
import { ROLES } from "@/lib/rbac-constants";
import { cn } from "@/lib/utils";

const TICKET_STATUS_CONFIG = {
  BARU: {
    label: "BARU",
    variant: "info",
    dot: "bg-info",
  },
  PROSES: {
    label: "PROSES",
    variant: "warning",
    dot: "bg-warning",
  },
  PENDING: {
    label: "PENDING",
    variant: "secondary",
    dot: "bg-purple",
  },
  MENUNGGU_VERIFIKASI: {
    label: "MENUNGGU VERIFIKASI",
    variant: "secondary",
    dot: "bg-purple",
  },
  DITOLAK: {
    label: "Verifikasi Ditolak",
    variant: "destructive",
    dot: "bg-destructive",
  },
  DONE: {
    label: "DONE",
    variant: "success",
    dot: "bg-success",
  },
  DIBATALKAN: {
    label: "DIBATALKAN",
    variant: "destructive",
    dot: "bg-destructive",
  },
};

const ROLE_VARIANT_MAP = {
  [ROLES.SUPER_ADMIN]: "default",
  [ROLES.DIREKTUR_KEUANGAN]: "secondary",
  [ROLES.DIREKTUR_OPERASIONAL]: "warm",
  [ROLES.HELPDESK]: "info",
  [ROLES.NOC]: "outline",
  [ROLES.TEKNISI]: "success",
  [ROLES.SERPO]: "secondary",
  [ROLES.KEPALA_TEKNISI]: "warning",
};

/**
 * Badge standar untuk status tiket (BARU=biru, PROSES=oranye, DONE=hijau)
 * maupun status akun pengguna (Aktif/Nonaktif).
 */
export function StatusBadge({ status, isActive, className }) {
  if (typeof isActive === "boolean") {
    return (
      <Badge
        variant={isActive ? "success" : "muted"}
        className={className}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full",
            isActive ? "bg-success" : "bg-muted-foreground/60"
          )}
        />
        {isActive ? "Aktif" : "Nonaktif"}
      </Badge>
    );
  }

  const config = TICKET_STATUS_CONFIG[status] || {
    label: status || "-",
    variant: "outline",
    dot: "bg-muted-foreground",
  };

  return (
    <Badge variant={config.variant} className={className}>
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", config.dot)}
      />
      {config.label}
    </Badge>
  );
}

/**
 * Badge standar untuk menampilkan role pengguna.
 */
export function RoleBadge({ roleName, className }) {
  const variant = ROLE_VARIANT_MAP[roleName] || "outline";
  return (
    <Badge variant={variant} className={className}>
      {roleName || "-"}
    </Badge>
  );
}
