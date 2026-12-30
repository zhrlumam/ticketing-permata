"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Loader2,
  Map,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Store,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Wifi,
} from "lucide-react";
import { CustomerFormDialog } from "@/components/customers/customer-dialogs";
import { CustomerImportDialog } from "@/components/customers/customer-import-dialog";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  FilterDropdown,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";

export function CustomersClient({
  initialData,
  initialPackages = [],
  initialAreas = [],
  initialResellers = [],
  canManageCustomers,
  canImportCustomers = false,
}) {
  const toast = useToast();
  const [customers, setCustomers] = useState(initialData.items);
  const [packages] = useState(initialPackages);
  const [areas] = useState(initialAreas);
  const [resellers] = useState(initialResellers);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [summary, setSummary] = useState(initialData.summary);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialData.pagination?.limit ?? 10);
  const [sortBy, setSortBy] = useState("name");
  const [sortOrder, setSortOrder] = useState("asc");
  const [packageStatus, setPackageStatus] = useState("all");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const isFirstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchCustomers = useCallback(
    async ({
      targetPage,
      targetLimit,
      targetSearch,
      targetSortBy,
      targetSortOrder,
      targetPackageStatus,
      signal,
    }) => {
      setLoading(true);
      setErrorMessage("");

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit),
          sortBy: targetSortBy || "name",
          sortOrder: targetSortOrder || "asc",
        });
        if (targetSearch) {
          params.set("search", targetSearch);
        }
        if (targetPackageStatus && targetPackageStatus !== "all") {
          params.set("packageStatus", targetPackageStatus);
        }

        const response = await fetch(`/api/customers?${params.toString()}`, {
          signal,
        });
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          setErrorMessage(payload.message || "Gagal memuat data pelanggan.");
          return;
        }

        setCustomers(payload.data);
        setPagination(payload.pagination);
        setSummary(payload.summary);
      } catch (err) {
        if (err.name === "AbortError") return;
        setErrorMessage("Terjadi kesalahan saat mengambil data pelanggan.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    fetchCustomers({
      targetPage: page,
      targetLimit: limit,
      targetSearch: debouncedSearch,
      targetSortBy: sortBy,
      targetSortOrder: sortOrder,
      targetPackageStatus: packageStatus,
      signal: controller.signal,
    });

    return () => controller.abort();
  }, [
    page,
    limit,
    debouncedSearch,
    sortBy,
    sortOrder,
    packageStatus,
    fetchCustomers,
  ]);

  function handleSort(column) {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder(column === "package" ? "desc" : "asc");
    }
    setPage(1);
  }

  function refreshCurrentList(message) {
    if (message) {
      toast.success(message);
    }
    fetchCustomers({
      targetPage: page,
      targetLimit: limit,
      targetSearch: debouncedSearch,
      targetSortBy: sortBy,
      targetSortOrder: sortOrder,
      targetPackageStatus: packageStatus,
    });
  }

  function togglePackageStatus(status) {
    setPackageStatus((prev) => (prev === status ? "all" : status));
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operasional"
        title="Data Pelanggan"
        description="Kelola data identitas pelanggan, nomor WhatsApp, alamat, dan keterhubungan layanan internet."
        actions={
          canManageCustomers ? (
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {canImportCustomers ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setImportOpen(true)}
                >
                  <Upload className="size-4" />
                  Import Pelanggan
                </Button>
              ) : null}
              <Button type="button" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                Tambah Pelanggan
              </Button>
            </div>
          ) : null
        }
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Pelanggan"
          value={summary.total}
          subtitle="Terdaftar di database"
          icon={Users}
          tone="primary"
          active={packageStatus === "all"}
          onClick={() => {
            setPackageStatus("all");
            setPage(1);
          }}
        />
        <StatCard
          title="Memiliki Paket"
          value={summary.withPackage}
          subtitle="Terhubung paket internet"
          icon={Wifi}
          tone="success"
          active={packageStatus === "with"}
          onClick={() => togglePackageStatus("with")}
        />
        <StatCard
          title="Belum Ada Paket"
          value={summary.withoutPackage}
          subtitle="Klik untuk melihat daftar"
          icon={UserCheck}
          tone="muted"
          active={packageStatus === "without"}
          onClick={() => togglePackageStatus("without")}
        />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>Show</span>
            <FilterDropdown
              value={String(limit)}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              ariaLabel="Jumlah data per halaman"
              disabled={loading}
              className="w-24 sm:w-20"
              options={[
                { value: "10", label: "10" },
                { value: "20", label: "20" },
                { value: "40", label: "40" },
                { value: "50", label: "50" },
                { value: "100", label: "100" },
              ]}
            />
            <span>entries</span>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            {packageStatus !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setPackageStatus("all");
                  setPage(1);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-primary transition hover:border-primary/60"
                title="Hapus filter paket"
              >
                {packageStatus === "without"
                  ? "Belum Ada Paket"
                  : "Memiliki Paket"}
                <span aria-hidden="true">×</span>
              </button>
            ) : null}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 text-sm text-muted-foreground">Search:</span>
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
                placeholder="Cari nama, nomor WhatsApp, reseller, atau area..."
                ariaLabel="Cari pelanggan"
                className="min-w-0 flex-1 sm:w-72 sm:flex-none"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={() => refreshCurrentList()}
              disabled={loading}
              className="w-full sm:w-auto"
            >
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
              Muat Ulang
            </Button>
          </div>
        </div>

        {errorMessage ? (
          <ErrorState
            title="Gagal memuat pelanggan"
            message={errorMessage}
            onRetry={() => refreshCurrentList()}
          />
        ) : loading && customers.length === 0 ? (
          <LoadingState message="Memuat daftar pelanggan..." />
        ) : customers.length === 0 ? (
          <EmptyState
            icon={Users}
            title={
              debouncedSearch
                ? "Pelanggan tidak ditemukan"
                : packageStatus === "without"
                  ? "Semua pelanggan sudah memiliki paket"
                  : packageStatus === "with"
                    ? "Belum ada pelanggan yang memiliki paket"
                    : "Belum ada data pelanggan"
            }
            description={
              debouncedSearch
                ? "Ubah kata kunci nama atau nomor WhatsApp untuk mencari pelanggan lain."
                : packageStatus !== "all"
                  ? "Hapus filter paket untuk melihat seluruh data pelanggan."
                  : "Tambahkan data pelanggan terlebih dahulu agar dapat dipilih pada form tiket."
            }
            action={
              canManageCustomers && !debouncedSearch && packageStatus === "all" ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Tambah Pelanggan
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
              {customers.map((customer) => (
                <div key={customer.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/customers/${customer.id}`}
                        className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {customer.name}
                      </Link>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <Phone className="size-3 text-primary" />
                        {customer.phone || "Belum ada WhatsApp"}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <Store className="size-3 text-primary" />
                        {customer.reseller?.name || "Belum ada reseller"}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <Map className="size-3 text-primary" />
                        {customer.area
                          ? `${customer.area.code} — ${customer.area.name}`
                          : "Belum ada area"}
                      </p>
                    </div>
                    <Badge
                      variant={
                        customer.packageName || customer.servicePackage
                          ? "secondary"
                          : "muted"
                      }
                    >
                      {customer.packageName ||
                        customer.servicePackage?.name ||
                        "Belum ada paket"}
                    </Badge>
                  </div>

                  {customer.address ? (
                    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" />
                      <span className="line-clamp-2">{customer.address}</span>
                    </p>
                  ) : null}

                  <div
                    className={cn(
                      "grid gap-2",
                      canManageCustomers ? "grid-cols-3" : "grid-cols-1"
                    )}
                  >
                    <Link
                      href={`/dashboard/customers/${customer.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "w-full justify-center"
                      )}
                    >
                      <Eye className="size-3.5" />
                      Detail
                    </Link>
                    {canManageCustomers ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full justify-center"
                          onClick={() => setEditTarget(customer)}
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Hapus pelanggan ${customer.name}`}
                          className="w-full justify-center text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => {
                            setDeleteError("");
                            setDeleteTarget(customer);
                          }}
                        >
                          <Trash2 className="size-3.5" />
                          Hapus
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block [&>div]:overflow-x-hidden">
              <Table className="w-full table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => handleSort("name")}
                        className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-foreground transition-colors hover:text-primary"
                      >
                        <span>Nama Pelanggan</span>
                        {sortBy === "name" ? (
                          sortOrder === "asc" ? (
                            <ArrowUp className="size-3.5 text-primary" />
                          ) : (
                            <ArrowDown className="size-3.5 text-primary" />
                          )
                        ) : (
                          <ArrowUpDown className="size-3.5 text-muted-foreground" />
                        )}
                      </button>
                    </TableHead>
                    <TableHead>Reseller</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => handleSort("package")}
                        className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-foreground transition-colors hover:text-primary"
                      >
                        <span>Paket</span>
                        {sortBy === "package" ? (
                          sortOrder === "asc" ? (
                            <ArrowUp className="size-3.5 text-primary" />
                          ) : (
                            <ArrowDown className="size-3.5 text-primary" />
                          )
                        ) : (
                          <ArrowUpDown className="size-3.5 text-muted-foreground" />
                        )}
                      </button>
                    </TableHead>
                    <TableHead className="w-[15%]">Nomor WhatsApp</TableHead>
                    <TableHead className="w-[18%]">Alamat</TableHead>
                    <TableHead className="w-[180px] text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((customer) => (
                    <TableRow key={customer.id}>
                      <TableCell className="whitespace-normal break-words">
                        <Link
                          href={`/dashboard/customers/${customer.id}`}
                          className="font-semibold text-foreground transition-colors hover:text-primary"
                        >
                          {customer.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {customer.reseller ? (
                          customer.reseller.name
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {customer.area ? (
                          <span>
                            <span className="font-stat font-semibold text-primary">
                              {customer.area.code}
                            </span>
                            <span className="ml-1 text-muted-foreground">
                              ({customer.area.name})
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {customer.packageName || customer.servicePackage ? (
                          <Badge variant="secondary">
                            {customer.packageName ||
                              customer.servicePackage.name}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            -
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-foreground">
                        {customer.phone || "-"}
                      </TableCell>
                      <TableCell className="truncate text-xs text-muted-foreground">
                        {customer.address || "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/dashboard/customers/${customer.id}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "xs",
                            })}
                          >
                            <Eye className="size-3.5" />
                            Detail
                          </Link>
                          {canManageCustomers ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setEditTarget(customer)}
                              >
                                <Pencil className="size-3.5" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                aria-label={`Hapus pelanggan ${customer.name}`}
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => {
                                  setDeleteError("");
                                  setDeleteTarget(customer);
                                }}
                              >
                                <Trash2 className="size-3.5" />
                                Hapus
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          currentCount={customers.length}
          limit={limit}
          itemLabel="pelanggan"
          loading={loading}
          onPageChange={setPage}
        />
      </Card>

      {canManageCustomers ? (
        <>
          <CustomerFormDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            packages={packages}
            areas={areas}
            resellers={resellers}
            onSuccess={(_created, msg) => {
              setPage(1);
              refreshCurrentList(msg);
            }}
          />

          <CustomerFormDialog
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null);
            }}
            mode="edit"
            customer={editTarget}
            packages={packages}
            areas={areas}
            resellers={resellers}
            onSuccess={(_updated, msg) => refreshCurrentList(msg)}
          />

          <ConfirmDialog
            open={Boolean(deleteTarget)}
            onOpenChange={(open) => {
              if (!open) setDeleteTarget(null);
            }}
            title="Hapus Pelanggan?"
            description={
              deleteTarget
                ? `Pelanggan "${deleteTarget.name}" akan dihapus permanen dari data pelanggan.`
                : ""
            }
            confirmLabel="Hapus"
            variant="destructive"
            loading={deleteLoading}
            errorMessage={deleteError}
            onConfirm={async () => {
              if (!deleteTarget) return;
              setDeleteLoading(true);
              setDeleteError("");
              try {
                const res = await fetch(`/api/customers/${deleteTarget.id}`, {
                  method: "DELETE",
                });
                const json = await res.json();
                if (!res.ok || !json.success) {
                  throw new Error(json.message || "Gagal menghapus pelanggan.");
                }
                const deletedId = deleteTarget.id;
                setCustomers((prev) =>
                  prev.filter((item) => item.id !== deletedId)
                );
                setDeleteTarget(null);
                refreshCurrentList(json.message);
              } catch (err) {
                setDeleteError(err.message || "Gagal menghapus pelanggan.");
              } finally {
                setDeleteLoading(false);
              }
            }}
          />
        </>
      ) : null}

      {canImportCustomers ? (
        <CustomerImportDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          onSuccess={(msg) => {
            toast.success(msg);
            setPage(1);
            fetchCustomers({
              targetPage: 1,
              targetLimit: limit,
              targetSearch: debouncedSearch,
              targetSortBy: sortBy,
              targetSortOrder: sortOrder,
              targetPackageStatus: packageStatus,
            });
          }}
        />
      ) : null}
    </div>
  );
}
