import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Inbox,
  LayoutDashboard,
  Map,
  Network,
  Package,
  Shield,
  Ticket,
  UserCheck,
} from "lucide-react";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { TypingHeadline } from "@/components/landing/typing-headline";
import { InstallButton } from "@/components/pwa/install-button";
import { BrandIdentity } from "@/components/shared/brand-identity";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    title: "Dashboard Operasional",
    description:
      "Ringkasan tiket BARU, PROSES, DONE, antrian pekerjaan, dan aktivitas terbaru sesuai role pengguna.",
    icon: LayoutDashboard,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard",
  },
  {
    title: "Manajemen Tiket",
    description:
      "Tiket Laporan Khusus, Instalasi, Maintenance, dan Terminasi dengan alur BARU, PROSES, DONE, termasuk Performa Tiket dan Performa Teknisi.",
    icon: Ticket,
    tone: "bg-purple-soft text-purple",
    href: "/dashboard/tickets",
  },
  {
    title: "NOC",
    description:
      "Aktivitas harian NOC, daftar pekerjaan dengan IP Address dan Perangkat, serta monitoring Performa NOC.",
    icon: Activity,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/noc-form",
  },
  {
    title: "Pelanggan & Wilayah",
    description:
      "Data Pelanggan — NIK, alamat, MAP, paket, dan import Excel — beserta master Reseller dan kode Area.",
    icon: UserCheck,
    tone: "bg-purple-soft text-purple",
    href: "/dashboard/customers",
  },
  {
    title: "Layanan & Jaringan",
    description:
      "Paket Internet, master Layanan/kendala untuk tiap jenis tiket, dan Tipe ODP yang digunakan pada tiket Terminasi.",
    icon: Network,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/packages",
  },
  {
    title: "Peta Jaringan",
    description:
      "Peta jaringan Permata berisi jalur, titik jaringan, dan file peta yang dapat dikelola.",
    icon: Map,
    tone: "bg-purple-soft text-purple",
    href: "/dashboard/network-map",
  },
  {
    title: "Material & Stok",
    description:
      "Data material, kategori, satuan, Gudang Stock, mutasi stok, serta pemakaian dan pengembalian material pada tiket. Stok berkurang otomatis saat tiket DONE.",
    icon: Package,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/inventory",
  },
  {
    title: "Laporan & Omset",
    description:
      "Laporan Operasional, Laporan Material, Laporan Persediaan Material, Rekap Periode, dan Omset pelanggan per reseller dengan export Excel.",
    icon: BarChart3,
    tone: "bg-purple-soft text-purple",
    href: "/dashboard/reports/operational",
  },
  {
    title: "Akses & Sistem",
    description:
      "Manajemen Pengguna, pengaturan Role & Permission berbasis menu, dan Audit Log aktivitas sistem.",
    icon: Shield,
    tone: "bg-brand-soft text-primary",
    href: "/dashboard/users",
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
              <TypingHeadline
                text="Kelola tiket, teknisi, dan stok lapangan dalam satu ruang kerja."
                className="font-heading mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl lg:text-[2.25rem] lg:leading-[1.2]"
              />

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Pantau progres pekerjaan dari tiket dibuat hingga selesai secara
                rapi dan terstruktur.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                <Link
                  href="/login"
                  className={cn(
                    buttonVariants({ variant: "default", size: "lg" }),
                    "w-full justify-center px-6 sm:w-auto",
                  )}
                >
                  Masuk ke Sistem
                  <ArrowRight className="size-4" />
                </Link>

                <a
                  href="#fitur"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "lg" }),
                    "w-full justify-center px-5 sm:w-auto",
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
                                row.badgeClass,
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
                          feature.tone,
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
                Operasional, Direktur Keuangan, dan Super Admin dengan audit log
                tercatat.
              </p>
            </div>

            <div className="w-full shrink-0 sm:w-auto">
              <InstallButton />
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="flex flex-col items-start gap-5 text-left sm:gap-6 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
            <div className="flex flex-col items-start space-y-2 text-left sm:space-y-2.5">
              <Link
                href="#beranda"
                aria-label="PermataOps — kembali ke beranda"
                className="inline-flex items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <BrandIdentity size="md" showTagline={false} />
              </Link>
              <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                Sistem operasional terpadu untuk manajemen tiket, teknisi, dan
                stok lapangan.
              </p>
            </div>

            <div className="flex w-full flex-col items-start gap-4 text-left lg:w-auto lg:shrink-0">
              <div className="flex w-full flex-col items-start lg:w-auto">
                <ul className="flex w-full flex-wrap items-center justify-start gap-2 text-xs font-medium sm:w-auto">
                  <li className="min-w-0 flex-1 sm:flex-none">
                    <a
                      href="https://permata.net.id"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-foreground outline-none transition-colors hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:justify-start sm:gap-2 sm:px-3"
                    >
                      <Globe
                        className="size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span className="truncate">permata.net.id</span>
                      <ExternalLink
                        className="size-3 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                  <li className="min-w-0 flex-1 sm:flex-none">
                    <a
                      href="https://permatafiber.id"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-foreground outline-none transition-colors hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring sm:justify-start sm:gap-2 sm:px-3"
                    >
                      <Globe
                        className="size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span className="truncate">permatafiber.id</span>
                      <ExternalLink
                        className="size-3 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col items-start gap-1.5 border-t border-border pt-4 text-left text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:gap-2">
            <p className="flex flex-wrap items-center justify-start gap-x-1.5 gap-y-0.5 opacity-40 sm:opacity-100">
              <a
                href="https://zuhrulumamdev.vercel.app/"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                Moch Zuhrul Umam
              </a>
              <span>&amp;</span>
              <a
                href="https://id.linkedin.com/in/rizkiiaprmn"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                Rizki Agung Permana
              </a>
            </p>
            <p className="text-left sm:text-right">
              PermataOps · Operational Management System
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
