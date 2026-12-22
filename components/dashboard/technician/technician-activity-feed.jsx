"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, Inbox, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function TechnicianActivityFeed({ activities, currentUserId }) {
  const router = useRouter();
  const [scope, setScope] = useState("all");
  const [isRefreshing, startRefresh] = useTransition();

  const visibleActivities = useMemo(
    () =>
      scope === "mine"
        ? activities.filter((activity) => activity.actorId === currentUserId)
        : activities,
    [activities, scope, currentUserId]
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="min-w-0">
          <CardTitle>Aktivitas Terbaru Teknisi</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Aktivitas sesama teknisi pada tiket.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScope("all")}
            className={cn(
              "cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
              scope === "all"
                ? "border-primary bg-brand-soft text-primary"
                : "border-border bg-card text-muted-foreground hover:border-primary/40"
            )}
          >
            Semua Teknisi
          </button>
          <button
            type="button"
            onClick={() => setScope("mine")}
            className={cn(
              "cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
              scope === "mine"
                ? "border-primary bg-brand-soft text-primary"
                : "border-border bg-card text-muted-foreground hover:border-primary/40"
            )}
          >
            Aktivitas Saya
          </button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => startRefresh(() => router.refresh())}
            disabled={isRefreshing}
            title="Muat ulang aktivitas"
            aria-label="Muat ulang aktivitas"
          >
            <RefreshCw
              className={cn("size-3.5", isRefreshing && "animate-spin")}
            />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0 sm:p-0">
        {activities.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="Belum ada aktivitas teknisi"
            description="Aktivitas tiket akan tampil setelah teknisi mulai bekerja."
            className="py-10"
          />
        ) : visibleActivities.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="Belum ada aktivitas Anda"
            description="Aktivitas Anda akan tampil di sini setelah menerima penugasan atau mengerjakan tiket."
            className="py-10"
          />
        ) : (
          <ul className="divide-y divide-border">
            {visibleActivities.map((activity) => (
              <li key={activity.id} className="px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm text-foreground">
                      <span className="font-semibold">
                        {activity.actorName}
                      </span>{" "}
                      <span className="text-muted-foreground">
                        {activity.actionLabel.toLowerCase()}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {activity.canOpen ? (
                        <Link
                          href={`/dashboard/tickets/${activity.ticketId}`}
                          className="font-stat font-semibold text-primary hover:underline"
                        >
                          {activity.ticketNumber}
                        </Link>
                      ) : (
                        <span className="font-stat font-semibold text-foreground">
                          {activity.ticketNumber}
                        </span>
                      )}{" "}
                      · {activity.typeLabel} · {activity.customerName}
                    </p>
                  </div>

                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {activity.timeLabel}
                  </span>
                </div>

                {activity.description ? (
                  <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                    {activity.description}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
