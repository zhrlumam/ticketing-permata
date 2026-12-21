import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  ClipboardList,
  Gauge,
  Inbox,
  LayoutDashboard,
  Network,
  Package,
  Ticket,
  UserCheck,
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
      "Tiket Laporan Khusus, Instalasi, Maintenance, dan Terminasi dengan alur BARU, PROSES, DONE. Tiket diambil secara mandiri oleh Helpdesk, NOC, atau Teknisi.",
    icon: Ticket,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/tickets",
  },
  {
    title: "Dashboard Operasional",
    description:
      "Antrian tiket baru dan aktivitas terbaru yang tampil berbeda untuk Helpdesk, Teknisi, NOC, serta Direktur Operasional dan Direktur Keuangan.",
    icon: LayoutDashboard,
    tone: "bg-purple-soft text-purple",
    href: "/dashboard",
  },
  {
    title: "Pelanggan, Reseller & Area",
    description:
      "Data pelanggan — NIK, alamat, MAP, paket, dan import dari Excel — beserta master Reseller dan kode Area.",
    icon: UserCheck,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/customers",
  },
  {
    title: "Paket, Layanan & Tipe ODP",
    description:
      "Master Paket Internet, daftar layanan/kendala untuk tiap jenis tiket, dan Tipe ODP yang digunakan pada tiket Terminasi.",
    icon: Network,
    tone: "bg-purple-soft text-purple",
    href: "/dashboard/packages",
  },
  {
    title: "Material & Stok",
    description:
      "Data material, kategori, satuan, dan Gudang Stock, mutasi stok, serta pemakaian dan pengembalian material pada tiket. Stok berkurang otomatis saat tiket DONE.",
    icon: Package,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/inventory",
  },
  {
    title: "Laporan Material",
    description:
      "Laporan pemakaian material per periode operasional dengan export Excel.",
    icon: BarChart3,
    tone: "bg-purple-soft text-purple",
    href: "/dashboard/reports/material-usage",
  },
  {
    title: "Aktivitas",
    description:
      "Kegiatan harian dan daftar pekerjaan (Pekerjaan) dengan IP Address dan Perangkat, termasuk catatan opsional.",
    icon: ClipboardList,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/noc-form",
  },
  {
    title: "Performa Teknisi",
    description:
      "Ringkasan beban kerja, waktu pengerjaan, dan hasil kerja teknisi per periode.",
    icon: Gauge,
    tone: "bg-purple-soft text-purple",
    href: "/dashboard/technician-performance",
  },
  {
    title: "Performa NOC",
    description:
      "Monitoring kegiatan, pekerjaan, dan catatan tim NOC dari modul Aktivitas.",
    icon: Activity,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/noc-performance",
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
    badgeClass: "bg-warning-soft text-warning border-warning/25",
    icon: Clock,
    label: "Dikerjakan Teknisi",
    note: "Teknisi menerima tugas, perbarui progres, dan catat material.",
  },
  {
    step: "03",
    badge: "DONE",
    badgeClass: "bg-success-soft text-success border-success/25",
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
          className="scroll-mt-14 border-b border-border bg-card py-10 sm:scroll-mt-16 sm:py-16"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-wider text-purple">
                PermataOps · Operational Management System
              </p>
              <h1 className="font-heading mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl lg:text-[2.25rem] lg:leading-[1.2]">
                Kelola tiket, teknisi, dan stok lapangan dalam satu ruang kerja.
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Pantau progres pekerjaan dari tiket dibuat hingga selesai secara
                rapi dan terstruktur.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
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

                <ol className="divide-y divide-border">
                  {WORKFLOW_ROWS.map((row) => {
                    const Icon = row.icon;
                    return (
                      <li
                        key={row.step}
                        className="flex items-start gap-3 px-4 py-3.5 sm:px-5"
                      >
                        <span
                          aria-hidden="true"
                          className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary"
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {row.label}
                            </span>
                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                row.badgeClass
                              )}
                            >
                              {row.badge}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                            {row.note}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* Fitur Utama */}
        <section
          id="fitur"
          className="scroll-mt-14 py-10 sm:scroll-mt-16 sm:py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-purple">
                Modul Sistem
              </p>
              <h2 className="font-heading mt-2 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                Modul Utama PermataOps
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Sembilan modul berikut tersedia di dalam sistem. Pilih kartu
                untuk masuk ke modul tersebut.
              </p>
            </div>

            <ul className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <li key={feature.title}>
                    <Link
                      href={feature.href}
                      aria-label={`${feature.title} — masuk untuk membuka modul ini`}
                      className="surface-interactive group flex h-full items-start gap-3.5 p-5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl",
                          feature.tone
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-heading text-sm font-semibold text-foreground group-hover:text-primary">
                            {feature.title}
                          </span>
                          <ArrowUpRight
                            aria-hidden="true"
                            className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                          />
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                          {feature.description}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Tentang */}
        <section
          id="tentang"
          className="scroll-mt-14 border-t border-border bg-card py-10 sm:scroll-mt-16 sm:py-14"
        >
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-5 px-4 sm:flex-row sm:items-center sm:px-6">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Akses Terkendali
              </p>
              <h2 className="font-heading mt-2 text-xl font-semibold tracking-tight text-foreground">
                Siap Digunakan Seluruh Tim
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Hak akses terpisah untuk Helpdesk, Teknisi, NOC, Direktur
                Operasional, Direktur Keuangan, dan Super Admin dengan audit
                log tercatat.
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
      <footer className="border-t border-border bg-background py-4 sm:py-5">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-2 px-4 sm:flex-row sm:items-center sm:px-6">
          <Link
            href="#beranda"
            aria-label="PermataOps — kembali ke beranda"
            className="inline-flex min-h-11 items-center self-start rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring sm:self-auto"
          >
            <BrandWordmark size="sm" showTagline={false} />
          </Link>

          <nav
            aria-label="Navigasi footer"
            className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs font-medium text-muted-foreground sm:gap-x-2"
          >
            {LANDING_NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 items-center rounded-lg px-2.5 outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
              >
                {item.label}
              </a>
            ))}
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-lg px-2.5 font-semibold text-primary outline-none transition-colors hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring"
            >
              Masuk
            </Link>
          </nav>
        </div>
        <p className="mx-auto max-w-6xl px-4 pb-2 text-[11px] text-muted-foreground sm:px-6">
          <a
            href="https://zuhrulumamdev.vercel.app/"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            Moch Zuhrul Umam
          </a>{" "}
          &amp;{" "}
          <a
            href="https://id.linkedin.com/in/rizkiiaprm"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            Rizki Agung Permana
          </a>
        </p>
      </footer>
    </div>
  );
}
