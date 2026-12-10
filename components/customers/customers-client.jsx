"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Eye,
  Loader2,
  Map,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Store,
  Upload,
  UserCheck,
  Users,
  Wifi,
} from "lucide-react";
import { CustomerFormDialog } from "@/components/customers/customer-dialogs";
import { CustomerImportDialog } from "@/components/customers/customer-import-dialog";
import { Pagination, SearchInput } from "@/components/shared/data-controls";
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

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  const isFirstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchCustomers = useCallback(
    async ({ targetPage, targetSearch, signal }) => {
      setLoading(true);
      setErrorMessage("");

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: "10",
        });
        if (targetSearch) {
          params.set("search", targetSearch);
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
      targetSearch: debouncedSearch,
      signal: controller.signal,
    });

    return () => controller.abort();
  }, [page, debouncedSearch, fetchCustomers]);

  function refreshCurrentList(message) {
    if (message) {
      toast.success(message);
    }
    fetchCustomers({
      targetPage: page,
      targetSearch: debouncedSearch,
    });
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
        />
        <StatCard
          title="Memiliki Paket"
          value={summary.withPackage}
          subtitle="Terhubung paket internet"
          icon={Wifi}
          tone="success"
        />
        <StatCard
          title="Belum Ada Paket"
          value={summary.withoutPackage}
          subtitle="Perlu dipilihkan paket"
          icon={UserCheck}
          tone="muted"
        />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex-1 sm:max-w-md">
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
                : "Belum ada data pelanggan"
            }
            description={
              debouncedSearch
                ? "Ubah kata kunci nama atau nomor WhatsApp untuk mencari pelanggan lain."
                : "Tambahkan data pelanggan terlebih dahulu agar dapat dipilih pada form tiket."
            }
            action={
              canManageCustomers && !debouncedSearch ? (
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

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/dashboard/customers/${customer.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "flex-1 justify-center",
                      )}
                    >
                      <Eye className="size-3.5" />
                      Detail
                    </Link>
                    {canManageCustomers ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEditTarget(customer)}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Pelanggan</TableHead>
                    <TableHead>Reseller</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Paket</TableHead>
                    <TableHead>Nomor WhatsApp</TableHead>
                    <TableHead>Alamat</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((customer) => (
                    <TableRow key={customer.id}>
                      <TableCell>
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
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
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
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setEditTarget(customer)}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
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
        </>
      ) : null}

      {canImportCustomers ? (
        <CustomerImportDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          onSuccess={(msg) => {
            toast.success(msg);
            setPage(1);
            fetchCustomers({ targetPage: 1, targetSearch: debouncedSearch });
          }}
        />
      ) : null}
    </div>
  );
}
