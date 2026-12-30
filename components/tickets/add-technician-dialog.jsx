"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, UserPlus, X } from "lucide-react";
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

export function AddTechnicianDialog({
  open,
  onOpenChange,
  ticketId,
  assignedTechnicianIds = [],
  onSaved,
}) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selectedTechnicianId, setSelectedTechnicianId] = useState("");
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
          `/api/tickets/technician-options?${params.toString()}`
        );
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          setLoadError(payload.message || "Gagal memuat daftar teknisi.");
          setOptions([]);
          return;
        }

        setOptions(payload.data || []);
      } catch {
        setLoadError("Gagal memuat daftar teknisi.");
        setOptions([]);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [open, search]);

  const comboboxOptions = useMemo(() => {
    const assigned = new Set(assignedTechnicianIds);
    const roleLabel = (roleName) =>
      roleName === "HELPDESK" ? "Helpdesk" : "Teknisi";
    return options
      .filter((technician) => !assigned.has(technician.id))
      .map((technician) => ({
        value: technician.id,
        label: technician.name,
        sublabel: `${roleLabel(technician.roleName)}${
          technician.email ? ` · ${technician.email}` : ""
        }`,
        searchText: `${technician.name} ${technician.email || ""} ${
          technician.roleName || ""
        }`,
      }));
  }, [options, assignedTechnicianIds]);

  function handleOpenChange(nextOpen) {
    if (!nextOpen) {
      setSearch("");
      setSelectedTechnicianId("");
      setLoadError("");
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selectedTechnicianId) {
      toast.error("Pilih teknisi terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/tickets/${ticketId}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ technicianId: selectedTechnicianId }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menambahkan teknisi.");
        return;
      }

      toast.success("Teknisi berhasil ditambahkan ke tiket ini.");
      handleOpenChange(false);
      onSaved?.();
    } catch {
      toast.error("Terjadi kesalahan saat menambahkan teknisi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent maxWidth="max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Tambah Petugas</DialogTitle>
            <DialogDescription>
              Pilih teknisi atau helpdesk tambahan untuk tiket ini. Petugas
              yang ditambahkan langsung bergabung pada pengerjaan tiket.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-foreground">
              Teknisi / Helpdesk
            </label>
            <SearchableCombobox
              value={selectedTechnicianId}
              onChange={setSelectedTechnicianId}
              onSearchChange={setSearch}
              options={comboboxOptions}
              loading={loading}
              disabled={submitting}
              placeholder="Cari nama teknisi atau helpdesk..."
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
              Petugas yang sudah ditugaskan ke tiket ini tidak ditampilkan.
            </p>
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
              disabled={submitting || !selectedTechnicianId}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserPlus className="size-4" />
              )}
              {submitting ? "Menambahkan..." : "Tambah Petugas"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
