import { Wrench } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function HelpdeskTechnicianWorkload({ technicians }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="min-w-0">
          <CardTitle>Beban Teknisi</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Penugasan aktif saat ini.
          </p>
        </div>
        <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
          <Wrench className="size-4" />
        </div>
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        {technicians.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title="Belum ada teknisi aktif"
            description="Tambahkan pengguna role TEKNISI untuk memantau beban kerja."
            className="py-10"
          />
        ) : (
          <ul className="divide-y divide-border">
            {technicians.map((technician) => (
              <li
                key={technician.id}
                className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar
                    name={technician.name}
                    avatarUrl={technician.avatarUrl}
                    className="size-8 rounded-xl"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {technician.name}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {technician.email}
                    </p>
                  </div>
                </div>

                <Badge
                  variant={
                    technician.activeCount > 0 ? "warning" : "muted"
                  }
                  className="shrink-0"
                >
                  {technician.activeCount} tugas
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
