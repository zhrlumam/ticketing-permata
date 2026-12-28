"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Radio, RefreshCw, Users, Wifi, WifiOff } from "lucide-react";
import {
  FilterDropdown,
  SearchInput,
} from "@/components/shared/data-controls";
import { RoleBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ONLINE_POLL_INTERVAL_MS } from "@/lib/online-presence";
import { cn } from "@/lib/utils";

const TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return TIME_FORMATTER.format(date);
}

export function OnlineUsersWidget({ initialData }) {
  const [data, setData] = useState(
    initialData || {
      summary: { total: 0, online: 0, offline: 0 },
      roles: [],
      users: [],
      fetchedAt: null,
    }
  );
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const fetchSnapshot = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/presence/users", {
        cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setErrorMessage(
          payload.message || "Gagal memuat status pengguna online."
        );
        return;
      }
      setData(payload.data);
    } catch {
      setErrorMessage("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchSnapshot();
    }, ONLINE_POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [fetchSnapshot]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.users || []).filter((user) => {
      if (q && !user.name.toLowerCase().includes(q)) return false;
      if (roleFilter !== "ALL" && user.roleName !== roleFilter) return false;
      if (statusFilter === "ONLINE" && !user.isOnline) return false;
      if (statusFilter === "OFFLINE" && user.isOnline) return false;
      return true;
    });
  }, [data.users, search, roleFilter, statusFilter]);

  const roleOptions = useMemo(
    () => [
      { value: "ALL", label: "Semua Role" },
      ...(data.roles || []).map((role) => ({ value: role, label: role })),
    ],
    [data.roles]
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col gap-3 border-b border-border bg-muted/20 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success">
            <Radio className="size-4" />
          </div>
          <div>
            <CardTitle className="text-base">
              Pengguna Sedang Online
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Pembaruan otomatis setiap 30 detik • Offline otomatis setelah 90
              detik tanpa aktivitas
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={fetchSnapshot}
          disabled={loading}
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          Muat Ulang
        </Button>
      </CardHeader>

      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/25 p-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
              <Wifi className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">
                Online
              </p>
              <p className="font-stat text-lg font-semibold leading-tight text-success">
                {data.summary?.online ?? 0}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/25 p-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <WifiOff className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">
                Offline
              </p>
              <p className="font-stat text-lg font-semibold leading-tight text-foreground">
                {data.summary?.offline ?? 0}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/25 p-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-primary">
              <Users className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">
                Total Aktif
              </p>
              <p className="font-stat text-lg font-semibold leading-tight text-foreground">
                {data.summary?.total ?? 0}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="flex-1 min-w-0">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Cari nama pengguna..."
              ariaLabel="Cari nama pengguna online"
            />
          </div>
          <div className="flex items-center gap-2">
            <FilterDropdown
              ariaLabel="Filter role pengguna"
              className="w-40"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              options={roleOptions}
            />
            <FilterDropdown
              ariaLabel="Filter status online"
              className="w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: "ALL", label: "Semua Status" },
                { value: "ONLINE", label: "Online" },
                { value: "OFFLINE", label: "Offline" },
              ]}
            />
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="overflow-x-auto rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama Pengguna</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Waktu Login</TableHead>
                <TableHead>Aktivitas Terakhir</TableHead>
                <TableHead>Halaman Aktif</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-6 text-center text-xs text-muted-foreground"
                  >
                    Tidak ada pengguna yang sesuai dengan filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredUsers.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-semibold text-foreground">
                      {user.name}
                    </TableCell>
                    <TableCell>
                      <RoleBadge roleName={user.roleName} />
                    </TableCell>
                    <TableCell>
                      {user.isOnline ? (
                        <Badge
                          variant="outline"
                          className="border-success/30 bg-success-soft text-success"
                        >
                          <span className="mr-1.5 inline-block size-1.5 rounded-full bg-success" />
                          Online
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-border bg-muted/60 text-muted-foreground"
                        >
                          <span className="mr-1.5 inline-block size-1.5 rounded-full bg-muted-foreground/50" />
                          Offline
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(user.lastLoginAt)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(user.lastSeenAt)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {user.activePath || "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
