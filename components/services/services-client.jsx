"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  CustomerServiceDialog,
  ServicePackageDialog,
} from "@/components/services/service-dialogs";
import {
  FilterDropdown,
  Pagination,
  SearchInput,
} from "@/components/shared/data-controls";
import { PageHeader } from "@/components/shared/page-header";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { StatCard } from "@/components/shared/stat-card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { SERVICE_STATUS_OPTIONS } from "@/lib/validations/service";

const SERVICE_STATUS_BADGE_MAP = {
  AKTIF: "success",
  ISOLIR: "warning",
  NONAKTIF: "muted",
  TERMINASI: "destructive",
};

export function ServicesClient({
  initialServices,
  initialPackages,
  customerOptions,
  packageOptions: initialPackageOptions,
  canManageServices,
}) {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("services");

  // Layanan pelanggan state
  const [services, setServices] = useState(initialServices.items);
  const [pagination, setPagination] = useState(initialServices.pagination);
  const [summary, setSummary] = useState(initialServices.summary);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [customerId, setCustomerId] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const [loadingServices, setLoadingServices] = useState(false);
  const [servicesError, setServicesError] = useState("");

  // Paket internet state
  const [packages, setPackages] = useState(initialPackages);
  const [pkgSearch, setPkgSearch] = useState("");
  const [loadingPackages, setLoadingPackages] = useState(false);
  const [packagesError, setPackagesError] = useState("");
  const [activePackageOptions, setActivePackageOptions] = useState(
    initialPackageOptions
  );

  // Dialogs
  const [createServiceOpen, setCreateServiceOpen] = useState(false);
  const [editServiceTarget, setEditServiceTarget] = useState(null);
  const [createPkgOpen, setCreatePkgOpen] = useState(false);
  const [editPkgTarget, setEditPkgTarget] = useState(null);

  const isFirstRender = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchServices = useCallback(
    async ({ targetPage, targetSearch, targetCustomerId, targetStatus, signal }) => {
      setLoadingServices(true);
      setServicesError("");

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: "10",
          customerId: targetCustomerId || "all",
          status: targetStatus || "all",
        });
        if (targetSearch) {
          params.set("search", targetSearch);
        }

        const response = await fetch(
          `/api/customer-services?${params.toString()}`,
          { signal }
        );
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          setServicesError(payload.message || "Gagal memuat layanan pelanggan.");
          return;
        }

        setServices(payload.data);
        setPagination(payload.pagination);
        setSummary(payload.summary);
      } catch (err) {
        if (err.name === "AbortError") return;
        setServicesError("Terjadi kesalahan saat mengambil layanan pelanggan.");
      } finally {
        setLoadingServices(false);
      }
    },
    []
  );

  const fetchPackages = useCallback(async (searchValue = "") => {
    setLoadingPackages(true);
    setPackagesError("");

    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) {
        params.set("search", searchValue.trim());
      }
      const response = await fetch(
        `/api/service-packages?${params.toString()}`
      );
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setPackagesError(payload.message || "Gagal memuat paket internet.");
        return;
      }

      setPackages(payload.data);
      if (!searchValue.trim()) {
        setActivePackageOptions(
          payload.data
            .filter((p) => p.isActive)
            .map((p) => ({
              id: p.id,
              name: p.name,
              speedMbps: p.speedMbps,
            }))
        );
      }
    } catch {
      setPackagesError("Terjadi kesalahan saat mengambil paket internet.");
    } finally {
      setLoadingPackages(false);
    }
  }, []);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    fetchServices({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetCustomerId: customerId,
      targetStatus: status,
      signal: controller.signal,
    });

    return () => controller.abort();
  }, [page, debouncedSearch, customerId, status, fetchServices]);

  const customerFilterOptions = useMemo(
    () => [
      { value: "all", label: "Semua Pelanggan", searchText: "semua pelanggan" },
      ...customerOptions.map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: c.phone || "Tanpa WhatsApp",
        searchText: `${c.name} ${c.phone || ""}`,
      })),
    ],
    [customerOptions]
  );

  const statusFilterOptions = [
    { value: "all", label: "Semua Status" },
    ...SERVICE_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
  ];

  const filteredPackages = useMemo(() => {
    const q = pkgSearch.trim().toLowerCase();
    if (!q) return packages;
    return packages.filter(
      (pkg) =>
        pkg.name.toLowerCase().includes(q) ||
        (pkg.description && pkg.description.toLowerCase().includes(q))
    );
  }, [packages, pkgSearch]);

  function refreshServices(msg) {
    if (msg) toast.success(msg);
    fetchServices({
      targetPage: page,
      targetSearch: debouncedSearch,
      targetCustomerId: customerId,
      targetStatus: status,
    });
  }

  function refreshPackages(msg) {
    if (msg) toast.success(msg);
    fetchPackages("");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operasional"
        title="Paket & Layanan"
        description="Kelola katalog paket internet dan layanan aktif tiap pelanggan untuk integrasi otomatis pada form tiket."
        actions={
          canManageServices ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreatePkgOpen(true)}
              >
                <Layers className="size-4" />
                Tambah Paket
              </Button>
              <Button type="button" onClick={() => setCreateServiceOpen(true)}>
                <Plus className="size-4" />
                Tambah Layanan
              </Button>
            </div>
          ) : null
        }
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Layanan"
          value={summary.total}
          subtitle="Layanan pelanggan tercatat"
          icon={Wifi}
          tone="primary"
        />
        <StatCard
          title="Layanan Aktif"
          value={summary.active}
          subtitle="Siap dipilih di tiket"
          icon={Wifi}
          tone="success"
        />
        <StatCard
          title="Paket Internet"
          value={packages.filter((p) => p.isActive).length}
          subtitle={`${packages.length} total paket terdaftar`}
          icon={Layers}
          tone="purple"
        />
      </section>

      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("services")}
          className={cn(
            "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold transition",
            activeTab === "services"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-foreground hover:bg-muted/60"
          )}
        >
          <Wifi className="size-4" />
          Layanan Pelanggan
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px]",
              activeTab === "services"
                ? "bg-white/20 text-white"
                : "bg-muted text-muted-foreground"
            )}
          >
            {summary.total}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("packages")}
          className={cn(
            "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold transition",
            activeTab === "packages"
              ? "bg-purple text-white"
              : "border border-border bg-card text-foreground hover:bg-muted/60"
          )}
        >
          <Layers className="size-4" />
          Paket Internet
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px]",
              activeTab === "packages"
                ? "bg-white/20 text-white"
                : "bg-muted text-muted-foreground"
            )}
          >
            {packages.length}
          </span>
        </button>
      </div>

      {activeTab === "services" ? (
        <Card className="overflow-hidden">
          <div className="grid gap-2.5 border-b border-border bg-muted/25 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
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
              placeholder="Cari kode layanan, nama, WhatsApp, paket..."
              ariaLabel="Cari layanan pelanggan"
            />

            <SearchableCombobox
              value={customerId}
              onChange={(val) => {
                setCustomerId(val || "all");
                setPage(1);
              }}
              options={customerFilterOptions}
              placeholder="Filter pelanggan..."
              searchPlaceholder="Cari nama atau WhatsApp..."
              clearable={false}
              ariaLabel="Filter pelanggan"
            />

            <FilterDropdown
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              options={statusFilterOptions}
              ariaLabel="Filter status layanan"
            />

            <Button
              type="button"
              variant="outline"
              onClick={() => refreshServices()}
              disabled={loadingServices}
              className="w-full"
            >
              <RefreshCw
                className={cn("size-3.5", loadingServices && "animate-spin")}
              />
              Muat Ulang
            </Button>
          </div>

          {servicesError ? (
            <ErrorState
              title="Gagal memuat layanan"
              message={servicesError}
              onRetry={() => refreshServices()}
            />
          ) : loadingServices && services.length === 0 ? (
            <LoadingState message="Memuat layanan pelanggan..." />
          ) : services.length === 0 ? (
            <EmptyState
              icon={WifiOff}
              title="Belum ada layanan pelanggan"
              description={
                debouncedSearch || customerId !== "all" || status !== "all"
                  ? "Tidak ada layanan yang cocok dengan filter pencarian."
                  : "Tambahkan layanan pelanggan agar paket internet terhubung ke tiket."
              }
              action={
                canManageServices ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setCreateServiceOpen(true)}
                  >
                    <Plus className="size-3.5" />
                    Tambah Layanan
                  </Button>
                ) : null
              }
            />
          ) : (
            <div className="relative">
              {loadingServices ? (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
                  <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground shadow-sm">
                    <Loader2 className="size-3.5 animate-spin text-primary" />
                    Memperbarui...
                  </span>
                </div>
              ) : null}

              {/* Mobile Card View */}
              <div className="divide-y divide-border md:hidden">
                {services.map((service) => (
                  <div key={service.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-stat text-xs font-semibold text-primary">
                          {service.serviceCode || "Tanpa Kode"}
                        </p>
                        <Link
                          href={`/dashboard/customers/${service.customerId}`}
                          className="mt-0.5 block truncate text-sm font-semibold text-foreground hover:text-primary"
                        >
                          {service.customer?.name || "-"}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {service.customer?.phone || "Tanpa WhatsApp"}
                        </p>
                      </div>
                      <Badge
                        variant={
                          SERVICE_STATUS_BADGE_MAP[service.status] || "outline"
                        }
                      >
                        {service.status}
                      </Badge>
                    </div>

                    <div className="rounded-xl bg-background/70 px-3 py-2 text-xs">
                      <span className="font-medium text-foreground">
                        {service.servicePackage?.name || "-"}
                      </span>
                      {service.servicePackage?.speedMbps ? (
                        <span className="ml-1.5 text-muted-foreground">
                          ({service.servicePackage.speedMbps} Mbps)
                        </span>
                      ) : null}
                    </div>

                    {canManageServices ? (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditServiceTarget(service)}
                        >
                          <Pencil className="size-3.5" />
                          Edit Layanan
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode Layanan</TableHead>
                      <TableHead>Pelanggan</TableHead>
                      <TableHead>Paket Internet</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Catatan</TableHead>
                      {canManageServices ? (
                        <TableHead className="text-right">Aksi</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {services.map((service) => (
                      <TableRow key={service.id}>
                        <TableCell className="font-stat text-xs font-semibold text-primary">
                          {service.serviceCode || "-"}
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/dashboard/customers/${service.customerId}`}
                            className="font-semibold text-foreground hover:text-primary"
                          >
                            {service.customer?.name || "-"}
                          </Link>
                          <p className="text-[11px] text-muted-foreground">
                            {service.customer?.phone || "-"}
                          </p>
                        </TableCell>
                        <TableCell>
                          <span className="font-medium text-foreground">
                            {service.servicePackage?.name || "-"}
                          </span>
                          {service.servicePackage?.speedMbps ? (
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              ({service.servicePackage.speedMbps} Mbps)
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              SERVICE_STATUS_BADGE_MAP[service.status] ||
                              "outline"
                            }
                          >
                            {service.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                          {service.notes || "-"}
                        </TableCell>
                        {canManageServices ? (
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setEditServiceTarget(service)}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                          </TableCell>
                        ) : null}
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
            currentCount={services.length}
            itemLabel="layanan"
            loading={loadingServices}
            onPageChange={setPage}
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex-1 sm:max-w-md">
              <SearchInput
                value={pkgSearch}
                onChange={(e) => setPkgSearch(e.target.value)}
                onClear={() => setPkgSearch("")}
                placeholder="Cari nama atau deskripsi paket..."
                ariaLabel="Cari paket internet"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => refreshPackages()}
              disabled={loadingPackages}
              className="w-full sm:w-auto"
            >
              <RefreshCw
                className={cn("size-3.5", loadingPackages && "animate-spin")}
              />
              Muat Ulang
            </Button>
          </div>

          {packagesError ? (
            <ErrorState
              title="Gagal memuat paket"
              message={packagesError}
              onRetry={() => refreshPackages()}
            />
          ) : loadingPackages && packages.length === 0 ? (
            <LoadingState message="Memuat paket internet..." />
          ) : filteredPackages.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="Belum ada paket internet"
              description="Tambahkan paket internet yang ditawarkan perusahaan agar dapat dipilih pada layanan pelanggan."
              action={
                canManageServices ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setCreatePkgOpen(true)}
                  >
                    <Plus className="size-3.5" />
                    Tambah Paket
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="divide-y divide-border md:hidden">
                {filteredPackages.map((pkg) => (
                  <div key={pkg.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {pkg.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {pkg.speedMbps
                            ? `Kecepatan ${pkg.speedMbps} Mbps`
                            : "Tanpa info kecepatan"}
                        </p>
                      </div>
                      <StatusBadge isActive={pkg.isActive} />
                    </div>
                    {pkg.description ? (
                      <p className="text-xs text-muted-foreground">
                        {pkg.description}
                      </p>
                    ) : null}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-muted-foreground">
                        {pkg.servicesCount} layanan terhubung
                      </span>
                      {canManageServices ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditPkgTarget(pkg)}
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama Paket</TableHead>
                      <TableHead>Kecepatan</TableHead>
                      <TableHead>Deskripsi</TableHead>
                      <TableHead>Layanan Terhubung</TableHead>
                      <TableHead>Status</TableHead>
                      {canManageServices ? (
                        <TableHead className="text-right">Aksi</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPackages.map((pkg) => (
                      <TableRow key={pkg.id}>
                        <TableCell className="font-semibold text-foreground">
                          {pkg.name}
                        </TableCell>
                        <TableCell className="font-stat text-xs">
                          {pkg.speedMbps ? `${pkg.speedMbps} Mbps` : "-"}
                        </TableCell>
                        <TableCell className="max-w-sm truncate text-xs text-muted-foreground">
                          {pkg.description || "-"}
                        </TableCell>
                        <TableCell className="font-stat text-xs text-muted-foreground">
                          {pkg.servicesCount}
                        </TableCell>
                        <TableCell>
                          <StatusBadge isActive={pkg.isActive} />
                        </TableCell>
                        {canManageServices ? (
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setEditPkgTarget(pkg)}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </Card>
      )}

      {canManageServices ? (
        <>
          <ServicePackageDialog
            open={createPkgOpen}
            onOpenChange={setCreatePkgOpen}
            mode="create"
            onSuccess={(_created, msg) => refreshPackages(msg)}
          />

          <ServicePackageDialog
            open={Boolean(editPkgTarget)}
            onOpenChange={(open) => {
              if (!open) setEditPkgTarget(null);
            }}
            mode="edit"
            pkg={editPkgTarget}
            onSuccess={(_updated, msg) => {
              refreshPackages(msg);
              refreshServices();
            }}
          />

          <CustomerServiceDialog
            open={createServiceOpen}
            onOpenChange={setCreateServiceOpen}
            mode="create"
            customerOptions={customerOptions}
            packageOptions={activePackageOptions}
            onSuccess={(_created, msg) => {
              setPage(1);
              refreshServices(msg);
            }}
          />

          <CustomerServiceDialog
            open={Boolean(editServiceTarget)}
            onOpenChange={(open) => {
              if (!open) setEditServiceTarget(null);
            }}
            mode="edit"
            service={editServiceTarget}
            customerOptions={customerOptions}
            packageOptions={activePackageOptions}
            onSuccess={(_updated, msg) => refreshServices(msg)}
          />
        </>
      ) : null}
    </div>
  );
}
