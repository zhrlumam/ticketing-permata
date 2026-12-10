import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Inbox,
  Package,
  Ticket,
  UserCheck,
  Users,
} from "lucide-react";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { buttonVariants } from "@/components/ui/button";
import { LANDING_NAV_LINKS } from "@/lib/landing-navigation";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    title: "Manajemen Tiket",
    description:
      "Tiket Laporan Khusus, Instalasi, Maintenance, dan Terminasi dengan riwayat status.",
    icon: Ticket,
    tone: "bg-brand-soft text-primary",
  },
  {
    title: "Teknisi & Mitra",
    description:
      "Penugasan teknisi lapangan serta pengelolaan mitra sales dan pelaksana.",
    icon: Users,
    tone: "bg-purple-soft text-purple",
  },
  {
    title: "Data Pelanggan",
    description:
      "Pencatatan identitas, alamat, koordinat, paket internet, dan layanan aktif.",
    icon: UserCheck,
    tone: "bg-brand-soft text-primary",
  },
  {
    title: "Material & Stok",
    description:
      "Pencatatan barang, gudang stock, mutasi, dan pemakaian material tiket.",
    icon: Package,
    tone: "bg-purple-soft text-purple",
  },
  {
    title: "Notifikasi",
    description:
      "Pembaruan real-time untuk tiket baru, progres kerja, dan penyelesaian.",
    icon: Bell,
    tone: "bg-brand-soft text-primary",
  },
  {
    title: "Laporan Operasional",
    description:
      "Rekap bulanan berdasarkan jenis tiket, status, teknisi, dan mitra.",
    icon: FileSpreadsheet,
    tone: "bg-purple-soft text-purple",
  },
];

const WORKFLOW_ROWS = [
  {
    step: "01",
    badge: "BARU",
    badgeClass: "bg-info-soft text-info border-primary/20",
    icon: Inbox,
    label: "Tiket Diterbitkan",
    note: "Helpdesk mencatat pekerjaan sesuai format operasional.",
  },
  {
    step: "02",
    badge: "PROSES",
    badgeClass: "bg-warning-soft text-warning border-amber-500/25",
    icon: Clock,
    label: "Dikerjakan Teknisi",
    note: "Teknisi menerima tugas, perbarui progres, dan catat material.",
  },
  {
    step: "03",
    badge: "DONE",
    badgeClass: "bg-success-soft text-success border-emerald-500/20",
    icon: CheckCircle2,
    label: "Pekerjaan Selesai",
    note: "Status ditutup, stok material berkurang otomatis, siap direkap.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <LandingNavbar />

      <main className="flex-1">
        {/* Hero */}
        <section
          id="beranda"
          className="border-b border-border bg-card py-10 sm:py-16"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-wider text-purple">
                PermataOps · Operational Management System
              </p>
              <h1 className="font-heading mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl lg:text-[2.25rem] lg:leading-[1.2]">
                Kelola tiket, teknisi, dan stok lapangan dalam satu ruang kerja.
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Pantau progres pekerjaan dari tiket dibuat hingga selesai secara
                rapi dan terstruktur.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <Link
                  href="/login"
                  className={cn(
                    buttonVariants({ variant: "default", size: "lg" }),
                    "w-full justify-center px-6 sm:w-auto"
                  )}
                >
                  Masuk ke Sistem
                  <ArrowRight className="size-4" />
                </Link>

                <a
                  href="#fitur"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "lg" }),
                    "w-full justify-center px-5 sm:w-auto"
                  )}
                >
                  Lihat Modul
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="surface-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-border px-4 py-3.5 sm:px-5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-purple">
                      Alur Kerja
                    </p>
                    <h2 className="font-heading text-sm font-semibold text-foreground sm:text-base">
                      Siklus Status Tiket
                    </h2>
                  </div>
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                    3 Tahap
                  </span>
                </div>

                <div className="divide-y divide-border">
                  {WORKFLOW_ROWS.map((row) => {
                    const Icon = row.icon;
                    return (
                      <div
                        key={row.step}
                        className="flex items-start gap-3 px-4 py-3.5 sm:px-5"
                      >
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
                          <Icon className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-foreground">
                              {row.label}
                            </p>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                row.badgeClass
                              )}
                            >
                              {row.badge}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {row.note}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Fitur Utama */}
        <section id="fitur" className="py-10 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-purple">
                Modul Sistem
              </p>
              <h2 className="font-heading mt-1.5 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                Fitur Utama Operasional
              </h2>
            </div>

            <div className="mt-6 surface-card grid divide-y divide-border overflow-hidden sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
              {FEATURES.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className={cn(
                      "flex items-start gap-3.5 p-5",
                      index >= 2 && "sm:border-t sm:border-border",
                      index === 2 && "lg:border-t-0",
                      index % 2 === 1 && "sm:border-l sm:border-border",
                      index % 3 !== 0 && "lg:border-l lg:border-border",
                      index % 2 === 1 && index % 3 === 0 && "lg:border-l-0"
                    )}
                  >
                    <div
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-xl",
                        feature.tone
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-heading text-sm font-semibold text-foreground">
                        {feature.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Tentang */}
        <section
          id="tentang"
          className="border-t border-border bg-card py-10 sm:py-14"
        >
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-5 px-4 sm:flex-row sm:items-center sm:px-6">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Akses Terkendali
              </p>
              <h2 className="font-heading mt-1 text-xl font-semibold tracking-tight text-foreground">
                Siap Digunakan Seluruh Tim
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Hak akses terpisah untuk Helpdesk, Teknisi, Admin, Manajer
                Operasional, dan Super Admin dengan audit log tercatat.
              </p>
            </div>

            <div className="shrink-0">
              <Link
                href="/login"
                className={cn(
                  buttonVariants({ variant: "default", size: "lg" }),
                  "w-full justify-center px-6 sm:w-auto"
                )}
              >
                Masuk Sekarang
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-background py-6">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <BrandWordmark size="sm" showTagline={false} />

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-muted-foreground">
            {LANDING_NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-primary"
              >
                {item.label}
              </a>
            ))}
            <Link
              href="/login"
              className="font-semibold text-primary hover:underline"
            >
              Masuk
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
