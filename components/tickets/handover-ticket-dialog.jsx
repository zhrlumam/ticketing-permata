"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Loader2, X } from "lucide-react";
import { SearchableCombobox } from "@/components/shared/searchable-combobox";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

const ROLE_LABELS = {
  TEKNISI: "Teknisi",
  HELPDESK: "Helpdesk",
  NOC: "NOC",
};

function getRoleLabel(roleName) {
  if (!roleName) return "Petugas";
  return ROLE_LABELS[roleName] || roleName;
}

export function HandoverTicketDialog({
  open,
  onOpenChange,
  ticketId,
  currentUserId,
  actorRoleName = "",
  excludedUserIds = [],
  onSaved,
}) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return undefined;

    const timer = setTimeout(async () => {
      setLoading(true);
      setLoadError("");

      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        const response = await fetch(
          `/api/tickets/handover-options?${params.toString()}`
        );
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          setLoadError(payload.message || "Gagal memuat daftar petugas.");
          setOptions([]);
          return;
        }

        setOptions(payload.data || []);
      } catch {
        setLoadError("Gagal memuat daftar petugas.");
        setOptions([]);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [open, search]);

  const comboboxOptions = useMemo(() => {
    const excluded = new Set([
      currentUserId,
      ...excludedUserIds.filter(Boolean),
    ]);
    return options
      .filter((user) => user?.id && !excluded.has(user.id))
      .map((user) => ({
        value: user.id,
        label: user.name,
        sublabel: `${getRoleLabel(user.roleName)}${user.email ? ` · ${user.email}` : ""}`,
        meta: getRoleLabel(user.roleName),
        searchText: `${user.name} ${user.email || ""} ${user.roleName || ""}`,
      }));
  }, [options, currentUserId, excludedUserIds]);

  function handleOpenChange(nextOpen) {
    if (!nextOpen) {
      setSearch("");
      setSelectedUserId("");
      setNotes("");
      setLoadError("");
    }
    onOpenChange(nextOpen);
  }

  const targetDescription =
    actorRoleName === "NOC"
      ? "NOC hanya dapat menyerahkan tiket kepada Teknisi aktif yang berwenang."
      : actorRoleName === "HELPDESK"
        ? "Helpdesk dapat menyerahkan tiket kepada Helpdesk lain atau Teknisi aktif yang berwenang."
        : "Teknisi hanya dapat menyerahkan tiket kepada Teknisi aktif lain yang berwenang.";

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selectedUserId) {
      toast.error("Pilih petugas tujuan terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/tickets/${ticketId}/handover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: selectedUserId,
          notes: notes.trim() || null,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal melakukan serah terima tiket.");
        return;
      }

      toast.success("Tiket berhasil diserahterimakan.");
      handleOpenChange(false);
      onSaved?.();
    } catch {
      toast.error("Terjadi kesalahan saat serah terima tiket.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent maxWidth="max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Handover Ticket</DialogTitle>
            <DialogDescription>
              Serahkan tiket ini kepada petugas tujuan yang berwenang, misalnya
              saat pergantian shift. Penugasan Anda akan dipindahkan dan tiket
              tetap berstatus PROSES atau DITOLAK.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-foreground">
              Petugas Tujuan
            </label>
            <SearchableCombobox
              value={selectedUserId}
              onChange={setSelectedUserId}
              onSearchChange={setSearch}
              options={comboboxOptions}
              loading={loading}
              disabled={submitting}
              placeholder="Pilih petugas tujuan..."
              searchPlaceholder="Ketik nama atau email petugas..."
              emptyText={
                loading
                  ? "Memuat petugas..."
                  : "Tidak ada petugas yang tersedia."
              }
            />
            {loadError ? (
              <p className="text-[11px] font-medium text-danger">{loadError}</p>
            ) : null}
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {targetDescription}
            </p>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-foreground">
              Catatan Serah Terima{" "}
              <span className="font-normal text-muted-foreground">
                (opsional)
              </span>
            </label>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              maxLength={500}
              disabled={submitting}
              placeholder="Contoh: kendala lokasi, progres pekerjaan, atau instruksi lanjutan..."
              className="w-full rounded-xl border border-input bg-card px-3.5 py-2.5 font-sans text-sm text-foreground outline-none transition placeholder:text-muted-foreground/80 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="flex-1 justify-center sm:flex-none"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              <X className="size-4" />
              Batal
            </Button>
            <Button
              type="submit"
              className="flex-1 justify-center sm:flex-none"
              disabled={submitting || !selectedUserId}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ArrowLeftRight className="size-4" />
              )}
              {submitting ? "Memproses..." : "Serahkan Tiket"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
