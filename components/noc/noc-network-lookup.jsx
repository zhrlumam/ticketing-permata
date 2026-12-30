"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Loader2,
  Network,
  SearchX,
} from "lucide-react";
import { SearchInput } from "@/components/shared/data-controls";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatDate(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return DATE_FORMATTER.format(new Date(Date.UTC(year, month - 1, day)));
}

function getTypeBadgeClass(type) {
  const normalized = String(type || "").trim().toLowerCase();
  if (normalized === "ip" || normalized.startsWith("ip")) {
    return "border-info/25 bg-info-soft text-info";
  }
  if (normalized.includes("vlan")) {
    return "border-purple/25 bg-purple-soft text-purple";
  }
  if (normalized === "subnet") {
    return "border-success/25 bg-success-soft text-success";
  }
  if (normalized === "gateway") {
    return "border-warning/25 bg-warning-soft text-warning";
  }
  return "border-border bg-muted text-muted-foreground";
}

export function NocNetworkLookup() {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [examples, setExamples] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function loadExamples() {
      try {
        const response = await fetch("/api/noc-network-usage?examples=1", {
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (
          !cancelled &&
          response.ok &&
          payload.success &&
          Array.isArray(payload.data?.examples)
        ) {
          setExamples(payload.data.examples);
        }
      } catch {
        // Contoh bersifat opsional; abaikan bila gagal dimuat.
      }
    }

    loadExamples();
    return () => {
      cancelled = true;
    };
  }, []);

  const trimmedQuery = query.trim();
  const activeQuery = submittedQuery.trim();
  const isTooShort = trimmedQuery.length > 0 && trimmedQuery.length < 2;

  useEffect(() => {
    if (activeQuery.length < 2) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const response = await fetch(
          `/api/noc-network-usage?q=${encodeURIComponent(activeQuery)}`,
          { cache: "no-store" }
        );
        const payload = await response.json().catch(() => ({}));
        if (cancelled) return;

        if (!response.ok || !payload.success) {
          setErrorMessage(
            payload.message || "Gagal mencari pemakaian IP Address / VLAN."
          );
          setResults([]);
          setTotal(0);
          setSearchedQuery(activeQuery);
          return;
        }

        setResults(payload.data?.results || []);
        setTotal(payload.data?.total || 0);
        setSearchedQuery(activeQuery);
      } catch {
        if (cancelled) return;
        setErrorMessage(
          "Terjadi kesalahan saat mencari pemakaian IP Address / VLAN."
        );
        setResults([]);
        setTotal(0);
        setSearchedQuery(activeQuery);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeQuery]);

  function applyQuery(value) {
    setQuery(value);
    setSubmittedQuery(value);
    if (value.trim().length < 2) {
      setResults([]);
      setTotal(0);
      setErrorMessage("");
      setSearchedQuery("");
      setLoading(false);
    }
  }

  function handleQueryChange(event) {
    applyQuery(event.target.value);
  }

  function handleClearQuery() {
    applyQuery("");
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-col gap-1 space-y-0">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Network className="size-3.5" />
              </span>
              Cek Pemakaian IP Address / VLAN
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Cari IP Address, VLAN, Subnet, atau Gateway untuk mengecek
              riwayat pemakaian di seluruh kegiatan NOC.
            </p>
          </div>
          <Badge variant="secondary" className="shrink-0">
            Pengecekan
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 p-3 sm:p-5">
        <div className="rounded-xl border border-border bg-muted/25 p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              value={query}
              onChange={handleQueryChange}
              onClear={handleClearQuery}
              placeholder="Cari IP, VLAN, Subnet, Gateway"
              ariaLabel="Cari pemakaian IP Address atau VLAN"
              className="w-full flex-1"
            />
            <span className="inline-flex shrink-0 items-center gap-1.5 px-0.5 text-[11px] leading-none text-muted-foreground sm:w-28 sm:px-0">
              {loading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Mencari...
                </>
              ) : (
                "Minimal 2 karakter"
              )}
            </span>
          </div>

          {examples.length > 0 ? (
            <div className="mt-3 border-t border-border/70 pt-2.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Contoh yang sudah tercatat:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {examples.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => applyQuery(item.value)}
                    disabled={loading}
                    className="inline-flex min-w-0 flex-1 basis-[calc(50%-0.375rem)] cursor-pointer items-center justify-center gap-1 rounded-lg border border-border bg-card px-2.5 py-2 text-[11px] font-medium text-muted-foreground transition hover:border-primary/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none sm:basis-auto sm:py-1.5"
                  >
                    <span className="shrink-0 text-primary">{item.label}</span>
                    <span className="min-w-0 truncate">{item.value}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {isTooShort ? (
          <p className="rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
            Ketik minimal 2 karakter untuk mulai mencari.
          </p>
        ) : null}

        {errorMessage ? (
          <p className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
            {errorMessage}
          </p>
        ) : null}

        {searchedQuery && !loading && !errorMessage ? (
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/25 px-3.5 py-2.5">
              <p className="text-xs text-muted-foreground">
                Hasil untuk{" "}
                <span className="font-semibold text-foreground">
                  &quot;{searchedQuery}&quot;
                </span>
              </p>
              <Badge variant={total > 0 ? "warning" : "success"}>
                {total > 0
                  ? `${total} riwayat penggunaan ditemukan`
                  : "Tidak ditemukan"}
              </Badge>
            </div>

            {total === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
                <span className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <SearchX className="size-4" />
                </span>
                <p className="text-xs font-medium text-foreground">
                  Belum ada catatan pemakaian untuk &quot;{searchedQuery}&quot;
                </p>
                <p className="max-w-md text-[11px] leading-relaxed text-muted-foreground">
                  Tidak ditemukan di kegiatan NOC. Tetap periksa kembali sebelum
                  memakai alamat atau VLAN tersebut.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {results.map((item) => (
                  <li
                    key={item.id}
                    className="p-3.5 transition hover:bg-muted/20"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={getTypeBadgeClass(item.type)}
                          >
                            {item.type}
                          </Badge>
                          <span className="break-all text-sm font-semibold text-foreground">
                            {item.value}
                          </span>
                        </div>

                        {item.subnet || item.gateway || item.note ? (
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                            {item.subnet ? (
                              <span>
                                Subnet:{" "}
                                <span className="font-medium text-foreground">
                                  {item.subnet}
                                </span>
                              </span>
                            ) : null}
                            {item.gateway ? (
                              <span>
                                Gateway:{" "}
                                <span className="font-medium text-foreground">
                                  {item.gateway}
                                </span>
                              </span>
                            ) : null}
                            {item.note ? (
                              <span>
                                Keterangan:{" "}
                                <span className="font-medium text-foreground">
                                  {item.note}
                                </span>
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>

                      <Link
                        href={`/dashboard/noc-form/${item.activityId}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium text-primary transition hover:border-primary/40 hover:bg-primary/5"
                      >
                        Lihat Kegiatan
                        <ArrowUpRight className="size-3.5" />
                      </Link>
                    </div>

                    <div className="mt-2 rounded-lg bg-muted/30 px-3 py-2">
                      <p className="text-[11px] font-medium text-foreground">
                        {formatDate(item.activityDate)} · {item.activityTitle}
                      </p>
                      <p className="mt-0.5 line-clamp-2 whitespace-pre-line break-words text-[11px] text-muted-foreground">
                        {item.workDescription}
                      </p>
                    </div>

                    {item.createdByName ? (
                      <p className="mt-1.5 text-[10px] text-muted-foreground">
                        Diinput oleh {item.createdByName}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
