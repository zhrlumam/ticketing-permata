"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Eye,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  UserX,
} from "lucide-react";
import {
  EntriesSelector,
  FilterDropdown,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { UserAvatar } from "@/components/shared/user-avatar";
import { StatCard } from "@/components/shared/stat-card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/states";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import {
  CreateUserDialog,
  DeleteUserDialog,
  EditUserDialog,
  ResetPasswordDialog,
  ToggleUserStatusDialog,
} from "@/components/users/user-dialogs";
import { ROLES } from "@/lib/rbac-constants";
import { cn } from "@/lib/utils";

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatDate(iso) {
  if (!iso) return "-";
  return DATE_FORMATTER.format(new Date(iso));
}

function UserRoleBadges({ user }) {
  const additionalRoles = (user.additionalRoles || []).filter(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <RoleBadge roleName={user.role?.name} />
      {additionalRoles.map((role) => (
        <RoleBadge key={role.id || role.name} roleName={role.name} />
      ))}
    </div>
  );
}

export function UsersClient({
  initialData,
  roles,
  canManageUsers,
  actorId,
  actorRoleName,
}) {
  const toast = useToast();
  const [users, setUsers] = useState(initialData.items);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [summary, setSummary] = useState(initialData.summary);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleId, setRoleId] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialData.pagination?.limit ?? 10);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const isFirstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchUsers = useCallback(
    async ({
      targetPage,
      targetSearch,
      targetRoleId,
      targetStatus,
      targetLimit = limit,
      signal,
    } = {}) => {
      setLoading(true);
      setErrorMessage("");

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit),
          roleId: targetRoleId,
          status: targetStatus,
        });
        if (targetSearch) {
          params.set("search", targetSearch);
        }

        const response = await fetch(`/api/users?${params.toString()}`, {
          signal,
        });
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          setErrorMessage(
            payload.message || "Gagal memuat daftar pengguna."
          );
          return;
        }

        setUsers(payload.data);
        setPagination(payload.pagination);
        setSummary(payload.summary);
      } catch (err) {
        if (err.name === "AbortError") return;
        setErrorMessage("Terjadi kesalahan saat mengambil data pengguna.");
      } finally {
        setLoading(false);
      }
    },
    [limit]
  );

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    fetchUsers({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetRoleId: roleId,
      targetStatus: status,
      targetLimit: limit,
      signal: controller.signal,
    });

    return () => controller.abort();
  }, [page, debouncedSearch, roleId, status, limit, fetchUsers]);

  function refreshCurrentList(message) {
    if (message) {
      toast.success(message);
    }
    fetchUsers({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetRoleId: roleId,
      targetStatus: status,
    });
  }

  function handleResetFilters() {
    setSearch("");
    setDebouncedSearch("");
    setRoleId("all");
    setStatus("all");
    setPage(1);
  }

  function canEditRow(targetUser) {
    if (!canManageUsers) return false;
    if (
      targetUser.role?.name === ROLES.SUPER_ADMIN &&
      actorRoleName !== ROLES.SUPER_ADMIN
    ) {
      return false;
    }
    return true;
  }

  const hasActiveFilters =
    Boolean(debouncedSearch) || roleId !== "all" || status !== "all";

  const roleOptions = [
    { value: "all", label: "Semua Role" },
    ...(roles || [])
      .filter((r) => r.name !== ROLES.SERPO)
      .map((r) => ({ value: r.id, label: r.name })),
  ];

  const statusOptions = [
    { value: "all", label: "Semua Status" },
    { value: "active", label: "Aktif" },
    { value: "inactive", label: "Nonaktif" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sistem & Otorisasi"
        title="Manajemen Pengguna"
        description="Kelola akun pengguna internal PermataOps, penetapan role akses, aktivasi akun, dan reset password secara aman."
        actions={
          canManageUsers ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Tambah Pengguna
            </Button>
          ) : null
        }
      />

      {/* Ringkasan Pengguna */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          title="Total Pengguna"
          value={summary.total}
          subtitle="Seluruh akun terdaftar di sistem"
          icon={Users}
          tone="primary"
        />
        <StatCard
          title="Akun Aktif"
          value={summary.active}
          subtitle="Dapat login dan mengakses sistem"
          icon={UserCheck}
          tone="success"
        />
        <StatCard
          className="col-span-2 sm:col-span-1"
          title="Akun Nonaktif"
          value={summary.inactive}
          subtitle="Akses masuk dinonaktifkan sementara"
          icon={UserX}
          tone="muted"
        />
      </section>

      {/* Tabel & Filter Pengguna */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-border bg-muted/25 p-4 sm:grid sm:grid-cols-12 sm:gap-3 sm:px-6">
          <div className="order-1 col-span-1 flex min-w-0 items-center sm:order-none sm:col-span-12">
            <EntriesSelector
              value={limit}
              disabled={loading}
              options={[
                { value: "10", label: "10" },
                { value: "20", label: "20" },
                { value: "40", label: "40" },
                { value: "50", label: "50" },
              ]}
              onChange={(value) => {
                setLimit(value);
                setPage(1);
              }}
            />
          </div>

          <div className="order-3 col-span-2 min-w-0 sm:order-none sm:col-span-5">
            <SearchInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onClear={() => {
                setSearch("");
                setPage(1);
              }}
              placeholder="Cari nama, email, atau nomor telepon..."
              ariaLabel="Cari pengguna"
            />
          </div>

          <div className="order-4 col-span-1 min-w-0 sm:order-none sm:col-span-3">
            <FilterDropdown
              value={roleId}
              onChange={(e) => {
                setRoleId(e.target.value);
                setPage(1);
              }}
              options={roleOptions}
              ariaLabel="Filter role"
            />
          </div>

          <div className="order-5 col-span-1 min-w-0 sm:order-none sm:col-span-2">
            <FilterDropdown
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              options={statusOptions}
              ariaLabel="Filter status akun"
            />
          </div>

          <div className="order-2 col-span-1 flex items-center justify-end gap-2 sm:order-none sm:col-span-2">
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={handleResetFilters}
                className="w-full sm:w-auto"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={() => refreshCurrentList()}
                disabled={loading}
                className="w-full sm:w-auto"
              >
                <RefreshCw
                  className={cn("size-3.5", loading && "animate-spin")}
                />
                Muat Ulang
              </Button>
            )}
          </div>
        </div>

        {errorMessage ? (
          <ErrorState
            title="Gagal memuat data pengguna"
            message={errorMessage}
            onRetry={() => refreshCurrentList()}
          />
        ) : loading && users.length === 0 ? (
          <LoadingState message="Memuat daftar pengguna..." />
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title={
              hasActiveFilters
                ? "Tidak ada pengguna yang cocok"
                : "Belum ada pengguna terdaftar"
            }
            description={
              hasActiveFilters
                ? "Ubah kata kunci pencarian atau reset filter untuk melihat seluruh akun."
                : "Tambahkan pengguna baru untuk mulai mengelola akses tim operasional."
            }
            action={
              hasActiveFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  Reset Filter
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="relative">
            {loading ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
                <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground shadow-sm">
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                  Memperbarui...
                </span>
              </div>
            ) : null}

            {/* Mobile Card List */}
            <div className="divide-y divide-border md:hidden">
              {users.map((item) => {
                const manageable = canEditRow(item);
                const isSelf = item.id === actorId;

                return (
                  <div key={item.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          name={item.name}
                          avatarUrl={item.avatarUrl}
                          className="size-10 rounded-xl"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/dashboard/users/${item.id}`}
                            className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                          >
                            {item.name}
                          </Link>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.email}
                          </p>
                        </div>
                      </div>
                      <StatusBadge isActive={item.isActive} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                      <UserRoleBadges user={item} />
                      <span>
                        {item.phone || "Tanpa telepon"} ·{" "}
                        {formatDate(item.createdAt)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-2.5 sm:flex sm:flex-wrap sm:items-center">
                      <Link
                        href={`/dashboard/users/${item.id}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "w-full justify-center gap-1 sm:w-auto"
                        )}
                      >
                        <Eye className="size-3.5" />
                        Detail
                      </Link>

                      {manageable ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full justify-center sm:w-auto"
                            onClick={() => setEditTarget(item)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full justify-center sm:w-auto"
                            onClick={() => setResetTarget(item)}
                          >
                            <KeyRound className="size-3.5" />
                            Reset
                          </Button>
                          <Button
                            type="button"
                            variant={item.isActive ? "destructive" : "outline"}
                            size="sm"
                            className="col-span-2 w-full justify-center sm:col-span-1 sm:w-auto"
                            disabled={isSelf && item.isActive}
                            onClick={() => setStatusTarget(item)}
                          >
                            {item.isActive ? (
                              <>
                                <UserMinus className="size-3.5" />
                                Nonaktifkan
                              </>
                            ) : (
                              <>
                                <UserCheck className="size-3.5" />
                                Aktifkan
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            className="col-span-2 w-full justify-center sm:col-span-1 sm:w-auto"
                            disabled={isSelf}
                            title={
                              isSelf
                                ? "Tidak dapat menghapus akun sendiri"
                                : "Hapus Pengguna"
                            }
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 className="size-3.5" />
                            Hapus
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pengguna</TableHead>
                    <TableHead>Telepon</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Terdaftar</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((item) => {
                    const manageable = canEditRow(item);
                    const isSelf = item.id === actorId;

                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              name={item.name}
                              avatarUrl={item.avatarUrl}
                              className="size-9 rounded-xl"
                            />
                            <div className="min-w-0">
                              <Link
                                href={`/dashboard/users/${item.id}`}
                                className="font-semibold text-foreground transition-colors hover:text-primary"
                              >
                                {item.name}
                              </Link>
                              <p className="truncate text-xs text-muted-foreground">
                                {item.email}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.phone || "-"}
                        </TableCell>
                        <TableCell>
                          <UserRoleBadges user={item} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge isActive={item.isActive} />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(item.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/dashboard/users/${item.id}`}
                              title="Lihat Detail"
                              className={buttonVariants({
                                variant: "outline",
                                size: "xs",
                              })}
                            >
                              <Eye className="size-3.5" />
                              Detail
                            </Link>

                            {manageable ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  title="Edit Pengguna"
                                  onClick={() => setEditTarget(item)}
                                >
                                  <Pencil className="size-3.5" />
                                  Edit
                                </Button>

                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  title="Reset Password"
                                  onClick={() => setResetTarget(item)}
                                >
                                  <KeyRound className="size-3.5" />
                                  <span className="hidden lg:inline">
                                    Reset
                                  </span>
                                </Button>

                                <Button
                                  type="button"
                                  variant={
                                    item.isActive ? "destructive" : "outline"
                                  }
                                  size="xs"
                                  disabled={isSelf && item.isActive}
                                  title={
                                    isSelf && item.isActive
                                      ? "Tidak dapat menonaktifkan akun sendiri"
                                      : item.isActive
                                      ? "Nonaktifkan Akun"
                                      : "Aktifkan Akun"
                                  }
                                  onClick={() => setStatusTarget(item)}
                                >
                                  {item.isActive ? (
                                    <>
                                      <UserMinus className="size-3.5" />
                                      <span className="hidden xl:inline">
                                        Nonaktifkan
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="size-3.5" />
                                      <span className="hidden xl:inline">
                                        Aktifkan
                                      </span>
                                    </>
                                  )}
                                </Button>

                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="xs"
                                  disabled={isSelf}
                                  title={
                                    isSelf
                                      ? "Tidak dapat menghapus akun sendiri"
                                      : "Hapus Pengguna"
                                  }
                                  onClick={() => setDeleteTarget(item)}
                                >
                                  <Trash2 className="size-3.5" />
                                  <span className="hidden xl:inline">Hapus</span>
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          currentCount={users.length}
          limit={pagination.limit ?? limit}
          itemLabel="pengguna"
          loading={loading}
          onPageChange={setPage}
        />
      </Card>

      {canManageUsers ? (
        <>
          <CreateUserDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            roles={roles}
            actorRoleName={actorRoleName}
            onSuccess={(_created, msg) => {
              setPage(1);
              refreshCurrentList(msg);
            }}
          />

          <EditUserDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            user={editTarget}
            roles={roles}
            actorRoleName={actorRoleName}
            onSuccess={(_updated, msg) => refreshCurrentList(msg)}
            onAvatarChanged={(updated) => {
              if (!updated?.id) return;
              setUsers((prev) =>
                prev.map((row) =>
                  row.id === updated.id
                    ? { ...row, avatarUrl: updated.avatarUrl }
                    : row
                )
              );
              setEditTarget((prev) =>
                prev && prev.id === updated.id
                  ? { ...prev, avatarUrl: updated.avatarUrl }
                  : prev
              );
            }}
          />

          <ResetPasswordDialog
            open={Boolean(resetTarget)}
            onOpenChange={(open) => {
              if (!open) setResetTarget(null);
            }}
            user={resetTarget}
            onSuccess={(msg) => refreshCurrentList(msg)}
          />

          <ToggleUserStatusDialog
            open={Boolean(statusTarget)}
            onOpenChange={(open) => {
              if (!open) setStatusTarget(null);
            }}
            user={statusTarget}
            onSuccess={(_updated, msg) => refreshCurrentList(msg)}
          />

          <DeleteUserDialog
            open={Boolean(deleteTarget)}
            onOpenChange={(open) => {
              if (!open) setDeleteTarget(null);
            }}
            user={deleteTarget}
            onSuccess={(_deleted, msg) => {
              const isLastItemOnPage = users.length === 1 && page > 1;
              if (isLastItemOnPage) {
                setPage(page - 1);
                fetchUsers({
                  targetPage: page - 1,
                  targetSearch: debouncedSearch,
                  targetRoleId: roleId,
                  targetStatus: status,
                  targetLimit: limit,
                }).then(() => toast.success(msg));
                return;
              }
              refreshCurrentList(msg);
            }}
          />
        </>
      ) : null}
    </div>
  );
}
