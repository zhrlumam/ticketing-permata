"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function formatDateTime(value) {
  if (!value) return "-";
  return DATE_TIME_FORMATTER.format(new Date(value));
}

function formatDate(value) {
  if (!value) return "-";
  return DATE_FORMATTER.format(new Date(value));
}

function DetailRow({ label, value, className }) {
  const displayValue =
    value === null || value === undefined || value === "" ? "-" : value;

  return (
    <div className={className}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
        {displayValue}
      </dd>
    </div>
  );
}

function MapLink({ href }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="break-all text-primary hover:underline"
    >
      {href}
    </a>
  );
}

function TypeDetail({ ticket }) {
  if (ticket.type === "LAPORAN_KHUSUS") {
    const detail = ticket.specialReport || {};
    return (
      <dl className="grid gap-4 sm:grid-cols-2">
        <DetailRow label="LAYANAN" value={detail.layanan} />
        <DetailRow
          label="PAKET"
          value={ticket.packageName || ticket.servicePackage?.name}
        />
        <DetailRow label="NOC" value={detail.noc} />
        <DetailRow label="CS" value={detail.cs} />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan}
          className="sm:col-span-2"
        />
        {detail.mapUrl ? (
          <DetailRow
            label="MAP"
            value={<MapLink href={detail.mapUrl} />}
            className="sm:col-span-2"
          />
        ) : null}
      </dl>
    );
  }

  if (ticket.type === "INSTALASI") {
    const detail = ticket.installation || {};
    return (
      <dl className="grid gap-4 sm:grid-cols-2">
        <DetailRow label="NIK" value={detail.nik} />
        <DetailRow label="PASANG" value={detail.pasang} />
        <DetailRow label="SN MODEM" value={detail.snModem} />
        <DetailRow label="SALES" value={ticket.salesPartner?.name} />
        <DetailRow
          label="PAKET"
          value={ticket.packageName || ticket.servicePackage?.name}
        />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan}
          className="sm:col-span-2"
        />
        {detail.mapUrl ? (
          <DetailRow
            label="MAP"
            value={<MapLink href={detail.mapUrl} />}
            className="sm:col-span-2"
          />
        ) : null}
      </dl>
    );
  }

  if (ticket.type === "MAINTENANCE") {
    const detail = ticket.maintenance || {};
    return (
      <dl className="grid gap-4 sm:grid-cols-2">
        <DetailRow label="KENDALA" value={detail.kendala} className="sm:col-span-2" />
        <DetailRow label="JENIS GANGGUAN" value={detail.jenisGangguan} />
        <DetailRow label="KATEGORI GANGGUAN" value={detail.kategoriGangguan} />
        <DetailRow label="SN MODEM BARU" value={detail.snModemBaru} />
        <DetailRow label="SN MODEM LAMA" value={detail.snModemLama} />
        <DetailRow label="NOC" value={detail.noc} />
        <DetailRow label="CS" value={detail.cs} />
        <DetailRow
          label="KETERANGAN"
          value={detail.keterangan}
          className="sm:col-span-2"
        />
        {detail.mapUrl ? (
          <DetailRow
            label="MAP"
            value={<MapLink href={detail.mapUrl} />}
            className="sm:col-span-2"
          />
        ) : null}
      </dl>
    );
  }

  const detail = ticket.termination || {};
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <DetailRow label="LONG" value={detail.longitude} />
      <DetailRow label="LAT" value={detail.latitude} />
      <DetailRow label="LOKASI ODP" value={detail.lokasiOdp} />
      <DetailRow label="NAMA ODP" value={detail.namaOdp} />
      <DetailRow label="MATERIAL" value={detail.material} className="sm:col-span-2" />
      <DetailRow
        label="KETERANGAN"
        value={detail.keterangan}
        className="sm:col-span-2"
      />
      {detail.mapUrl ? (
        <DetailRow
          label="MAP"
          value={<MapLink href={detail.mapUrl} />}
          className="sm:col-span-2"
        />
      ) : null}
    </dl>
  );
}

export function TicketDetailView({
  ticket,
  currentUserId,
  canTake,
  canComplete,
  canUpdate,
  isTechnician,
  canManageMaterial = false,
  materialOptions = null,
}) {
  const router = useRouter();
  const toast = useToast();

  const [confirmAction, setConfirmAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notes, setNotes] = useState(ticket.generalNotes || "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [noMaterialConfirmed, setNoMaterialConfirmed] = useState(false);
  const [materialItemId, setMaterialItemId] = useState("");
  const [materialLocationId, setMaterialLocationId] = useState("");
  const [materialQuantity, setMaterialQuantity] = useState("");
  const [materialNotes, setMaterialNotes] = useState("");
  const [materialSaving, setMaterialSaving] = useState(false);
  const [materialError, setMaterialError] = useState("");
  const [removingUsageId, setRemovingUsageId] = useState(null);

  const activeAssignment = ticket.assignments.find(
    (assignment) => assignment.status !== "DIBATALKAN"
  );
  const isAssignedToMe = activeAssignment?.technicianId === currentUserId;

  const canTakeNow = ticket.status === "BARU" && canTake;
  const canCompleteNow =
    ticket.status === "PROSES" && isAssignedToMe && canComplete;
  const canEditNotes =
    ticket.status !== "DONE" &&
    canUpdate &&
    (!isTechnician || isAssignedToMe);
  const canEditThisTicket =
    canUpdate &&
    (!isTechnician || (isAssignedToMe && ticket.status !== "DONE"));

  const materialItems = materialOptions?.items || [];
  const materialLocations = materialOptions?.locations || [];
  const selectedBalance = (materialOptions?.balances || []).find(
    (balance) =>
      balance.itemId === materialItemId &&
      balance.locationId === materialLocationId
  );

  async function handleAction() {
    if (!confirmAction) return;

    setActionLoading(true);
    setActionError("");

    try {
      const endpoint = confirmAction === "take" ? "take" : "complete";
      const isCompleting = confirmAction === "complete";
      const response = await fetch(`/api/tickets/${ticket.id}/${endpoint}`, {
        method: "POST",
        ...(isCompleting
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                confirmNoMaterial: noMaterialConfirmed,
              }),
            }
          : {}),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setActionError(payload.message || "Aksi gagal diproses.");
        return;
      }

      toast.success(
        confirmAction === "take"
          ? "Tiket berhasil diambil."
          : "Tiket berhasil diselesaikan."
      );
      setConfirmAction(null);
      setNoMaterialConfirmed(false);
      router.refresh();
    } catch {
      setActionError("Terjadi kesalahan saat memproses tiket.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSaveNotes() {
    setSavingNotes(true);

    try {
      const response = await fetch(`/api/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generalNotes: notes }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menyimpan catatan.");
        return;
      }

      toast.success("Catatan pekerjaan disimpan.");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan catatan.");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleAddMaterial(event) {
    event.preventDefault();
    setMaterialSaving(true);
    setMaterialError("");

    try {
      const response = await fetch(`/api/tickets/${ticket.id}/materials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: materialItemId,
          locationId: materialLocationId,
          quantity: materialQuantity,
          notes: materialNotes,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setMaterialError(payload.message || "Gagal mencatat material.");
        return;
      }

      toast.success("Material berhasil dicatat.");
      setMaterialItemId("");
      setMaterialLocationId("");
      setMaterialQuantity("");
      setMaterialNotes("");
      router.refresh();
    } catch {
      setMaterialError("Terjadi kesalahan saat mencatat material.");
    } finally {
      setMaterialSaving(false);
    }
  }

  async function handleRemoveMaterial(usageId) {
    setRemovingUsageId(usageId);

    try {
      const response = await fetch(
        `/api/tickets/${ticket.id}/materials/${usageId}`,
        { method: "DELETE" }
      );
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menghapus material.");
        return;
      }

      toast.success("Material berhasil dihapus.");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menghapus material.");
    } finally {
      setRemovingUsageId(null);
    }
  }

  return (
    <div className="space-y-5">
      <Link
        href="/dashboard/tickets"
        className={cn(buttonVariants({ variant: "link", size: "sm" }), "px-0")}
      >
        <ArrowLeft className="size-3.5" />
        Kembali ke Manajemen Tiket
      </Link>

      <PageHeader
        eyebrow="Detail Tiket"
        title={ticket.ticketNumber}
        description={`${ticket.typeLabel} · ${ticket.customerName}`}
        badge={<StatusBadge status={ticket.status} />}
        actions={
          <>
            {canEditThisTicket ? (
              <Link
                href={`/dashboard/tickets/${ticket.id}/edit`}
                className={buttonVariants({
                  variant: "outline",
                  size: "default",
                })}
              >
                <Pencil className="size-4" />
                Edit Tiket
              </Link>
            ) : null}
            {canTakeNow ? (
              <Button
                type="button"
                onClick={() => {
                  setActionError("");
                  setConfirmAction("take");
                }}
              >
                <Wrench className="size-4" />
                Ambil Tiket
              </Button>
            ) : null}
            {canCompleteNow ? (
              <Button
                type="button"
                onClick={() => {
                  setActionError("");
                  setNoMaterialConfirmed(false);
                  setConfirmAction("complete");
                }}
              >
                <CheckCircle2 className="size-4" />
                Selesaikan Tiket
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Informasi Pelanggan</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <DetailRow label="NAMA" value={ticket.customerName} />
                <DetailRow label="TLP" value={ticket.customerPhone} />
                <DetailRow
                  label="ALAMAT"
                  value={ticket.customerAddress}
                  className="sm:col-span-2"
                />
                {ticket.customer?.mapUrl ? (
                  <DetailRow
                    label="MAP"
                    value={<MapLink href={ticket.customer.mapUrl} />}
                    className="sm:col-span-2"
                  />
                ) : null}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Detail {ticket.typeLabel}</CardTitle>
                <Badge variant="secondary">{ticket.typeLabel}</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <TypeDetail ticket={ticket} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Catatan Pekerjaan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {canEditNotes ? (
                <>
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={4}
                    placeholder="Tulis progres atau keterangan pekerjaan..."
                    className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveNotes}
                      disabled={savingNotes}
                    >
                      {savingNotes ? "Menyimpan..." : "Simpan Catatan"}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="whitespace-pre-line text-sm text-muted-foreground">
                  {ticket.generalNotes || "Belum ada catatan pekerjaan."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Aktivitas Tiket</CardTitle>
            </CardHeader>
            <CardContent className="p-0 sm:p-0">
              {ticket.activities.length === 0 ? (
                <EmptyState icon={Clock} title="Belum ada aktivitas" />
              ) : (
                <ul className="divide-y divide-border">
                  {ticket.activities.map((activity) => (
                    <li key={activity.id} className="px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {activity.action}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTime(activity.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {activity.actor?.name || "Sistem"}
                        {activity.description ? ` · ${activity.description}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Status &amp; Pelaksana</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3.5">
                <DetailRow
                  label="STATUS"
                  value={<StatusBadge status={ticket.status} />}
                />
                <DetailRow
                  label="PERIODE"
                  value={ticket.periodLabel || ticket.periodKey}
                />
                <DetailRow label="TGL" value={formatDate(ticket.ticketDate)} />
                <DetailRow
                  label="TEKNISI"
                  value={activeAssignment?.technician?.name || "Belum diambil"}
                />
                <DetailRow
                  label="DIAMBIL"
                  value={formatDateTime(activeAssignment?.acceptedAt)}
                />
                <DetailRow
                  label="SELESAI"
                  value={formatDateTime(activeAssignment?.completedAt)}
                />
                <DetailRow
                  label="DIBUAT OLEH"
                  value={ticket.createdBy?.name || "-"}
                />
                <DetailRow
                  label="DIBUAT"
                  value={formatDateTime(ticket.createdAt)}
                />
              </dl>
            </CardContent>
          </Card>

          {ticket.materialUsages.length > 0 || canManageMaterial ? (
            <Card>
              <CardHeader>
                <CardTitle>Pemakaian Material</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 p-0 sm:p-0">
                {ticket.materialUsages.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-muted-foreground sm:px-5">
                    Belum ada material yang dicatat. Isi material atau
                    konfirmasi tanpa material saat menyelesaikan tiket.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {ticket.materialUsages.map((usage) => (
                      <li
                        key={usage.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {usage.item?.name || "Material"}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {usage.location?.name || "-"}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right">
                            <p className="font-stat text-xs font-semibold text-foreground">
                              {usage.quantity} {usage.item?.unit || ""}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {usage.deductedAt
                                ? "Sudah dikurangi"
                                : "Belum dikurangi"}
                            </p>
                          </div>
                          {canManageMaterial && !usage.deductedAt ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label="Hapus material"
                              className="text-danger hover:bg-danger-soft"
                              disabled={removingUsageId === usage.id}
                              onClick={() => handleRemoveMaterial(usage.id)}
                            >
                              {removingUsageId === usage.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="size-3.5" />
                              )}
                            </Button>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {canManageMaterial ? (
                  <form
                    onSubmit={handleAddMaterial}
                    className="space-y-3 border-t border-border p-4 sm:p-5"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1.5 text-xs font-semibold text-foreground">
                        <span>Material</span>
                        <select
                          value={materialItemId}
                          onChange={(event) =>
                            setMaterialItemId(event.target.value)
                          }
                          required
                          className="h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                        >
                          <option value="">
                            {materialItems.length === 0
                              ? "Belum ada data material"
                              : "Pilih material"}
                          </option>
                          {materialItems.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name} ({item.unit})
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1.5 text-xs font-semibold text-foreground">
                        <span>Lokasi Stok</span>
                        <select
                          value={materialLocationId}
                          onChange={(event) =>
                            setMaterialLocationId(event.target.value)
                          }
                          required
                          className="h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                        >
                          <option value="">
                            {materialLocations.length === 0
                              ? "Belum ada lokasi stok"
                              : "Pilih lokasi"}
                          </option>
                          {materialLocations.map((location) => (
                            <option key={location.id} value={location.id}>
                              {location.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1.5 text-xs font-semibold text-foreground">
                        <span>Jumlah</span>
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={materialQuantity}
                          onChange={(event) =>
                            setMaterialQuantity(event.target.value)
                          }
                          required
                          className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                        />
                      </label>

                      <label className="space-y-1.5 text-xs font-semibold text-foreground">
                        <span>Catatan</span>
                        <input
                          type="text"
                          value={materialNotes}
                          onChange={(event) =>
                            setMaterialNotes(event.target.value)
                          }
                          placeholder="Opsional"
                          className="h-10 w-full rounded-xl border border-input bg-card px-3.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
                        />
                      </label>
                    </div>

                    {materialItemId && materialLocationId ? (
                      <p className="text-[11px] text-muted-foreground">
                        Stok tersedia:{" "}
                        {selectedBalance
                          ? `${selectedBalance.quantity} ${
                              materialItems.find(
                                (item) => item.id === materialItemId
                              )?.unit || ""
                            }`
                          : "0"}
                      </p>
                    ) : null}

                    {materialError ? (
                      <p className="text-xs text-danger">{materialError}</p>
                    ) : null}

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={
                          materialSaving ||
                          materialItems.length === 0 ||
                          materialLocations.length === 0
                        }
                      >
                        {materialSaving ? (
                          <>
                            <Loader2 className="size-3.5 animate-spin" />
                            Menyimpan...
                          </>
                        ) : (
                          <>
                            <Plus className="size-3.5" />
                            Tambah Material
                          </>
                        )}
                      </Button>
                    </div>

                    {materialItems.length === 0 ||
                    materialLocations.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        Data material/lokasi stok belum tersedia. Konfirmasi
                        tanpa material dapat digunakan saat menyelesaikan
                        tiket.
                      </p>
                    ) : null}
                  </form>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmAction === "take"}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title="Ambil Tiket Ini?"
        description={`${ticket.ticketNumber} · ${ticket.customerName}. Tiket akan berstatus PROSES dan tercatat atas nama Anda.`}
        confirmLabel="Ambil Tiket"
        variant="default"
        loading={actionLoading}
        errorMessage={actionError}
        onConfirm={handleAction}
      />

      <ConfirmDialog
        open={confirmAction === "complete"}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title="Selesaikan Tiket Ini?"
        description={
          ticket.materialUsages.length === 0
            ? "Tiket belum memiliki pemakaian material. Centang konfirmasi tanpa material untuk melanjutkan."
            : "Pastikan pekerjaan dan pemakaian material sudah benar. Status tiket akan menjadi DONE dan stok material terkait akan dikurangi."
        }
        confirmLabel="Selesaikan Tiket"
        variant="default"
        loading={actionLoading}
        errorMessage={actionError}
        confirmDisabled={
          ticket.materialUsages.length === 0 && !noMaterialConfirmed
        }
        onConfirm={handleAction}
      >
        {ticket.materialUsages.length === 0 ? (
          <label className="mt-3 flex items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3 text-xs">
            <input
              type="checkbox"
              checked={noMaterialConfirmed}
              onChange={(event) =>
                setNoMaterialConfirmed(event.target.checked)
              }
              className="mt-0.5 size-4 accent-[var(--brand)]"
            />
            <span>
              <strong className="block text-foreground">
                Pekerjaan tidak menggunakan material
              </strong>
              <span className="text-muted-foreground">
                Saya mengonfirmasi tiket ini diselesaikan tanpa pemakaian
                material.
              </span>
            </span>
          </label>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
