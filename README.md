# PermataOps

**Operational Management System**

Sistem manajemen operasional untuk tiket pekerjaan, teknisi, pelanggan, mitra, inventory/material, laporan material, dan pengawasan operasional.

## Stack

- Next.js 16 (App Router, JavaScript)
- React 19
- Tailwind CSS 4 + komponen Shadcn-style
- Prisma ORM 6.19.3 + PostgreSQL
- Auth.js / NextAuth (Credentials)
- Zod + bcryptjs
- ExcelJS untuk export laporan
- web-push (VAPID) untuk Web Push PWA

## Prasyarat

- Node.js 20.9 atau lebih baru
- Yarn 4 (aktifkan dengan `corepack enable`)
- PostgreSQL 14 atau lebih baru
- Database kosong bernama `ticketing_permata` (atau nama lain, sesuaikan `DATABASE_URL`)

## Setup Awal di Local

### 1. Masuk ke folder proyek

```bash
cd permata-ops
```

### 2. Install dependency

```bash
yarn install
```

### 3. Siapkan environment

Windows:

```bash
copy .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

Isi minimal variabel berikut di `.env`:

```env
DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/ticketing_permata?schema=public"
AUTH_SECRET="secret-acak-minimal-32-karakter"
```

Opsional untuk **Web Push** (notifikasi push browser/PWA):

```env
VAPID_PUBLIC_KEY=""
VAPID_PRIVATE_KEY=""
VAPID_SUBJECT="mailto:admin@permataops.local"
```

Generate key VAPID baru dengan `npx web-push generate-vapid-keys`. Jangan commit key asli ke repository; jika key pernah terekspos, rotate/generate ulang.

Generate `AUTH_SECRET`:

```bash
openssl rand -base64 32
```

Atau di PowerShell:

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

### 4. Siapkan database

Buat database PostgreSQL:

```sql
CREATE DATABASE ticketing_permata;
```

Lalu jalankan:

```bash
yarn prisma generate
yarn prisma migrate deploy
```

Untuk development yang akan membuat migration baru:

```bash
yarn prisma migrate dev
```

### 5. Akun pengguna awal

Data akun pengguna awal **tidak disimpan di `.env`**. Daftar akun bawaan berada di `prisma/seed/users.js` dan otomatis dibuat saat seed:

| Role | Nama | Email |
|---|---|---|
| SUPER ADMIN | Super Admin | `superadmin@pdn.id` |
| DIREKTUR KEUANGAN | Shinta Risma I., S.T. | `shinta@pdn.id` |
| DIREKTUR OPERASIONAL | Devit Arifin | `devit@pdn.id` |
| KEPALA TEKNISI | M. Rizki Yudistira | `yudistira@pdn.id` |
| NOC | M. Miftah F.U., S. Kom | `fatkhul@pdn.id` |
| HELPDESK | Rizki Agung Permana | `031@pdn.id` |
| TEKNISI | Andrian | `andrian@pdn.id` |
| TEKNISI | Achmad Fikri Muzaki | `fikri@pdn.id` |
| TEKNISI | Andrian Gilang A. | `gilang@pdn.id` |
| TEKNISI | Achmad Miftakhul M. | `mifta@pdn.id` |
| TEKNISI | Bahrul Halim | `halim@pdn.id` |
| TEKNISI | Achmad Ashabul Kafi | `kafi@pdn.id` |
| TEKNISI | M. Dicky Kurniawan | `dicky@pdn.id` |
| TEKNISI | M. F. Bangun Dewa | `dewa@pdn.id` |
| TEKNISI | Pujianto | `pujianto@pdn.id` |
| TEKNISI | Suhandoko | `suhandoko@pdn.id` |

Password awal semua akun:

```text
PermataOps2026!
```

Ganti password akun awal setelah login pertama. Di production, seed pengguna ditolak kecuali `ALLOW_SEED_USERS=true`.

### 6. Seed data inti

```bash
yarn prisma db seed
```

Perintah ini mengisi:

- 8 role (termasuk role tambahan SERPO sebagai label teknisi dan syarat pembuatan tiket operasional teknisi)
- 52 permission fitur
- 27 permission menu (26 menu sidebar + penanda konfigurasi menu)
- Mapping role-permission dan menu sidebar default per role
- 16 akun pengguna awal (1 Super Admin + 15 akun sesuai role)
- 15 paket internet
- 37 master layanan tiket (termasuk layanan PEMELIHARAAN)
- 6 tipe ODP
- 8 satuan material
- 12 kategori material
- 1 gudang stock awal: `MGR - Made Great (Kantor)`

Tidak di-seed:

- Data material dan saldo stok
- Customer
- Reseller
- Area
- Tiket, peta jaringan, dan data operasional

Customer, Reseller, dan Area diisi melalui UI atau import Excel.

Script bersifat idempotent:

- Role, permission fitur, permission menu, paket, layanan, tipe ODP, satuan, kategori, dan gudang stock di-upsert.
- Akun dengan email yang sudah ada dilewati.
- Status aktif (`isActive`) data bawaan yang sudah ada tidak diubah saat seed ulang, sehingga data yang pernah dinonaktifkan tetap nonaktif.
- Konfigurasi menu sidebar role yang sudah tersimpan tidak dihapus saat seed ulang.

Untuk seed ulang akun pengguna awal saja:

```bash
yarn seed:users
```

Alternatif untuk akun SUPER ADMIN pertama:

```bash
yarn bootstrap:admin
```

### 7. Jalankan aplikasi

```bash
yarn dev
```

Buka:

```text
http://localhost:3000
```

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `yarn dev` | Menjalankan server pengembangan |
| `yarn build` | Build produksi |
| `yarn start` | Menjalankan hasil build |
| `yarn lint` | Menjalankan ESLint |
| `yarn prisma generate` | Generate Prisma Client |
| `yarn prisma migrate deploy` | Menerapkan migration yang sudah ada |
| `yarn prisma migrate dev` | Membuat/menerapkan migration saat development |
| `yarn prisma db seed` | Seed role, permission fitur/menu, akun awal, dan master data inti |
| `yarn seed:users` | Seed akun pengguna awal saja dari daftar di kode |
| `yarn bootstrap:admin` | Membuat akun SUPER ADMIN pertama secara interaktif |

## Deploy dengan PM2 (VPS)

`ecosystem.config.cjs` menjalankan Next.js mode production dalam 1 instance (`fork`) dengan nama `permata-ops`.

```bash
yarn install --immutable
yarn prisma generate
yarn prisma migrate deploy
cp .env.example .env && nano .env
yarn build

pm2 start ecosystem.config.cjs
pm2 save
pm2 startup    # jalankan perintah yang dicetak agar otomatis start saat reboot

pm2 logs permata-ops
pm2 status
```

- Default bind ke `0.0.0.0` port `3000`; ubah lewat environment variable `PORT` atau `BIND_HOST`.
- Jika memakai Nginx/Caddy sebagai reverse proxy, batasi ke loopback:

```bash
BIND_HOST=127.0.0.1 pm2 start ecosystem.config.cjs --update-env
```

- File `.env` dimuat otomatis oleh Next.js dari `cwd` (`__dirname`).
- Update aplikasi:

```bash
git pull && yarn install --immutable && yarn prisma generate && yarn prisma migrate deploy && yarn build && pm2 restart permata-ops --update-env
```

## Role

- **SUPER ADMIN** — akses penuh ke semua fitur dan menu, pengelolaan sistem, pengguna, audit, serta permission role lain; permission role SUPER ADMIN sendiri tidak dapat diubah.
- **DIREKTUR KEUANGAN** — laporan material, laporan persediaan material dengan export Excel, pengelolaan master material (tambah/edit/kategori/satuan/gudang/safety stock/Serial Number), mutasi stok (masuk, keluar, transfer, penyesuaian), riwayat mutasi dengan audit trail, dan tiket read-only.
- **DIREKTUR OPERASIONAL** — monitoring tiket, teknisi, stok, pelanggan, layanan.
- **HELPDESK** — pembuatan tiket dengan satu field **Ditugaskan ke** (Teknisi/NOC/Helpdesk), pelanggan, layanan, performa tiket, performa teknisi, filter **Tiket Saya**, memverifikasi/menolak pengajuan penyelesaian tiket (`tickets.verify`), membatalkan tiket belum `DONE` dengan alasan wajib, koreksi data utama/Catatan Pekerjaan tiket `DONE` dengan alasan wajib melalui izin `tickets.update_done`, serta handover tiket ke Helpdesk lain atau Teknisi. Tiket tidak lagi bebas diambil; pengambilan mandiri dinonaktifkan.
- **NOC** — menerima penugasan tiket dari Helpdesk, mengajukan penyelesaian tiket untuk diverifikasi, handover hanya kepada Teknisi, Aktivitas/laporan harian NOC (dengan validasi konten, pencarian IP/VLAN, foto/galeri + watermark GPS/logo), melihat peta jaringan, dan Performa NOC berbasis Aktivitas.
- **TEKNISI** — menerima tiket yang ditugaskan Helpdesk/handover (tanpa Ambil Tiket mandiri), material (Data Material & Stok, Gudang Stock, dan Mutasi & Riwayat, read-only), performa tiket, handover hanya antar Teknisi. Teknisi berlabel **SERPO** dapat membuat tiket **TERMINASI**, **INSTALASI**, dan **PEMELIHARAAN** secara mandiri; tiket yang dibuat langsung berstatus `PROSES` dan melekat ke teknisi pembuatnya tanpa langkah Ambil Tiket. Semua Teknisi yang sedang bertugas dapat mengisi **Aktivitas Pengerjaan** pada semua jenis tiket (foto opsional, minimal 1 aktivitas wajib sebelum pengajuan verifikasi) dan mengajukan pekerjaan selesai untuk diverifikasi Helpdesk.
- **SERPO (role tambahan, bukan role utama)** — label untuk Teknisi; hanya dapat dipasang pada pengguna dengan role utama TEKNISI. Menjadi syarat agar Teknisi dapat membuat tiket **INSTALASI**, **TERMINASI**, dan **PEMELIHARAAN** secara mandiri. Dapat dilepas/dipasang kembali dan otomatis dilepas bila pengguna dipindah dari role TEKNISI.
- **KEPALA TEKNISI** — pengawasan read-only: dashboard monitoring tiket dan beban teknisi, performa teknisi, peta jaringan.

## Modul yang Sudah Tersedia

- Autentikasi, session, logout.
- RBAC dengan validasi permission di server.
- Dashboard khusus per role:
  - SUPER ADMIN
  - DIREKTUR KEUANGAN
  - DIREKTUR OPERASIONAL
  - HELPDESK
  - NOC
  - TEKNISI
  - KEPALA TEKNISI
- Manajemen pengguna, role, permission, dan pengaturan menu sidebar per role, termasuk hapus pengguna dengan proteksi relasi dan audit.
- Profil, foto profil, perubahan password, dan pengaturan notifikasi push.
- Tema Terang/Gelap/Sistem.
- Notifikasi in-app, Web Push PWA (VAPID + service worker `/sw.js`, retry sementara dan `pushsubscriptionchange`), notifikasi tiket/verifikasi/pembatalan/tiket terlambat, dan presence online multi-perangkat (heartbeat 30 detik, timeout 90 detik).
- Broadcast notifikasi melalui service lokal `ops-notifier` (`OPS_NOTIFIER_URL`, `OPS_NOTIFIER_API_TOKEN`, `OPS_NOTIFIER_SEND_TIMEOUT_MS`; fallback nama lama `WA_NOTIFIER_*`) dengan mode yang dideteksi dari `GET /status` dan routing `channel` eksplisit:
  - **Mode Telegram** (`status: telegram_only`): semua event tiket — tiket baru, tiket diambil, serah terima, pengajuan verifikasi, tiket diverifikasi/ditolak, tiket selesai, tiket dibatalkan, aktivitas pengerjaan, dan tiket dihapus — memakai template Telegram lengkap setara WhatsApp dengan `channel:"telegram"`. Semua event yang tiketnya masih ada menyertakan tombol inline **Lihat Tiket** ke `${APP_BASE_URL}/dashboard/tickets/{id}` (Tiket Dihapus tanpa tombol). Routing topic opsional via `TELEGRAM_TOPIC_TIKET_BARU`, `TELEGRAM_TOPIC_AKTIVITAS_TEKNISI`, `TELEGRAM_TOPIC_AUDIT_HAPUS`; jika kosong dikirim ke chat utama.
  - **Aktivitas Pengerjaan** dikirim sebagai pesan Telegram baru setiap kali aktivitas ditambahkan, berformat `INFO TIKET` (Tiket, Jenis, Pelanggan, Status, Teknisi) + `AKTIVITAS` berisi seluruh timeline `HH:mm - keterangan` (WIB) dengan tombol **Lihat Tiket**.
  - **Mode WhatsApp** (`status: connected`/`connecting`/`needs_qr`/`logged_out`): event **Tiket Baru** mengirim Telegram (+ tombol Lihat Tiket) dan `channel:"whatsapp"` (template WhatsApp per jenis tiket dengan formatting WA `*tebal*`/`_miring_`, informasi pendukung seperti kategori layanan/gangguan, paket/paket tujuan, sales khusus Instalasi, ODP, keterangan/catatan tiket dari pembuat untuk semua jenis tiket, status, serta link tiket di dalam pesan, tanpa `threadId`/`button`). Jika opsi **Gunakan Broadcast** dimatikan, request WhatsApp dilewati tetapi Telegram tetap dikirim. Event lain (termasuk cancel, hapus, verifikasi, dan aktivitas pengerjaan) dikirim **hanya** lewat `channel:"telegram"`. Kegagalan salah satu channel dicatat ke console dan tidak menggagalkan aksi tiket utama.
  - Klien `lib/wa-notifier.js` mendukung kontrak `docs/API.md` v1.4: field opsional `channel` (`whatsapp`/`telegram`/`both`), single-target, multi-target WhatsApp (`results[]`), `207 partial`, error `whatsapp_disconnected`, `telegram_disabled` (HTTP 503 fallback `disabled`), `invalid_request`, serta field `telegram` mirror untuk kompatibilitas mode `both`.
- Master area dan reseller multi-area.
- Master pelanggan dan import pelanggan dari Excel.
- Master paket internet (termasuk **Fee Sales (Rp)** per paket), layanan, tipe ODP, dan **Objek Pemeliharaan** (khusus SUPER ADMIN).
- Manajemen tiket:
  - Laporan Khusus
  - Instalasi
  - Maintenance
  - Pemeliharaan (perawatan/pemeriksaan infrastruktur, terpisah dari Maintenance; prefix `P`)
  - Terminasi / Pembukaan Jalur (Terminasi/Instalasi/Pemeliharaan dapat dibuat mandiri oleh Teknisi berlabel SERPO; tiket langsung melekat ke pembuat)
- Alur penyelesaian dengan verifikasi: petugas mengajukan `MENUNGGU_VERIFIKASI`, Helpdesk/Super Admin memverifikasi (`DONE`) atau menolak (`DITOLAK` dengan alasan wajib); tiket `DITOLAK` dapat diperbaiki dan diajukan ulang.
- Pembatalan tiket belum `DONE` oleh Helpdesk/Super Admin dengan alasan wajib menjadi `DIBATALKAN`, membatalkan assignment aktif, dan retur otomatis stok yang sudah terlanjur dikurangi.
- **Pending Ticket** oleh teknisi/NOC yang ditugaskan, Helpdesk, atau Super Admin pada tiket `PROSES`/`DITOLAK` dengan alasan wajib dan rencana jadwal lanjut opsional. Status menjadi `PENDING`, assignment dijeda, aksi kerja diblokir, dan tiket dapat dilanjutkan kembali ke status semula. Waktu pending tidak dihitung dalam durasi performa, tidak masuk beban aktif/aging, dan assignment yang sedang pending dikeluarkan sementara dari penyebut tingkat penyelesaian. Tercatat sebagai aktivitas tiket, audit log, notifikasi Helpdesk, dan broadcast Telegram.
- Penugasan tiket langsung saat pembuatan oleh Helpdesk (satu field searchable **Ditugaskan ke** untuk Teknisi/NOC/Helpdesk; tiket langsung `PROSES`), progres, penyelesaian, aktivitas tiket, bukti foto, serta handover/serah terima (NOC→Teknisi, Teknisi↔Teknisi, Helpdesk→Helpdesk/Teknisi).
- Foto tiket tidak dibatasi jumlahnya; **semua jenis tiket wajib Foto Rumah Customer dan Foto Pendukung** sebelum diajukan selesai (kategori foto lama lain tetap ditampilkan sebagai riwayat). Foto Rumah Customer ikut tersimpan ke data pelanggan bersama long/lat/maps bila tiket terhubung ke pelanggan dan tampil di detail pelanggan.
- Card **Informasi Pelanggan** di detail tiket menampilkan NAMA, nomor TLP/WhatsApp yang dapat disalin, ALAMAT, MAP, PAKET INTERNET pelanggan, dan FOTO RUMAH CUSTOMER jika sudah ada untuk semua role yang berhak melihat tiket.
- Saat pelanggan baru dibuat dari tiket Instalasi (`DONE`), nama pelanggan di master diberi prefix kode area `{KODE AREA} - {NAMA}` (contoh: Area `STM` + `ANIK` → `STM - ANIK`).
- Opsi **Gunakan Broadcast** pada form pembuatan tiket Maintenance, Instalasi, dan Laporan Khusus (default aktif). Jika dimatikan, notifikasi Telegram event Tiket Baru tetap dikirim, tetapi broadcast WhatsApp tidak dikirim; notifikasi in-app tetap dibuat. Tiket Terminasi tidak memiliki opsi ini dan selalu broadcast.
- Aktivitas Pengerjaan: timeline catatan berkala + foto opsional tanpa batas jumlah (tombol tambah foto menyediakan pilihan ambil foto dari kamera atau pilih dari galeri; terpisah dari Foto Tiket) dengan jam otomatis server (WIB) untuk **semua jenis tiket**. Dapat ditambah/dihapus oleh Teknisi yang sedang bertugas (`DIAMBIL`) atau Super Admin selama tiket `PROSES`/`DITOLAK`, dan minimal 1 aktivitas wajib sebelum tiket dapat diajukan selesai. Setiap penambahan aktivitas mengirim broadcast Telegram baru `INFO TIKET` + `AKTIVITAS` berisi seluruh timeline aktivitas tiket (`HH:mm - keterangan`, WIB) dengan tombol **Lihat Tiket**.
- Material tiket terhubung ke inventory, termasuk pemakaian dan pengembalian material.
- Inventory:
  - Kategori material
  - Satuan material
  - Data material dan stok
  - Gudang stock
  - Safety stock
  - Mutasi dan riwayat stok
  - Download Material (Excel data master material & stok sesuai filter aktif)
- Performa Tiket: per akun untuk TEKNISI dan NOC; ringkasan seluruh tiket untuk SUPER ADMIN, DIREKTUR KEUANGAN, DIREKTUR OPERASIONAL, HELPDESK, dan KEPALA TEKNISI.
- Performa Teknisi untuk SUPER ADMIN, DIREKTUR KEUANGAN, DIREKTUR OPERASIONAL, HELPDESK, dan KEPALA TEKNISI.
- Modul NOC: Aktivitas/laporan harian NOC (validasi konten, pencarian IP/VLAN, foto/galeri dengan kamera live + watermark GPS/logo, konfirmasi hapus) dan Performa NOC berbasis Aktivitas (tanpa metrik tiket).
- Peta Jaringan: upload file, jalur kustom, titik jaringan; dapat diakses NOC untuk melihat peta.
- Laporan Operasional dengan grafik dan export Excel; nilai Fee Sales tiket instalasi dihitung dari snapshot fee tiket yang diatur melalui **Fee Sales (Rp)** pada menu **Paket Internet**; perubahan fee master ikut menyinkronkan snapshot tiket instalasi terkait.
- Laporan Penggunaan Material dengan export Excel (ringkasan **Jenis Material** dihitung unik per sumber Gudang Kantor/Reseller).
- Laporan Persediaan Material (laporan persediaan material + riwayat transaksi stok) untuk SUPER ADMIN dan DIREKTUR KEUANGAN, dengan export Excel.
- Omset per periode dengan import/export Excel, perbandingan periode, dan tagih via WhatsApp.
- Rekap Periode.

## Belum Tersedia / Pending

- Approval/penerimaan laporan.
- Integrasi WhatsApp API otomatis (saat ini tagih via WhatsApp membuka tautan wa.me).

## Struktur Folder

```text
app/                  Halaman dan API route Next.js
components/           Komponen UI per modul
lib/                  Service, validasi, RBAC, dan data dashboard
prisma/               Schema, migration, dan seed
scripts/              Script bootstrap dan seed user
public/               Asset publik dan template import
DESIGN.md             Aturan bisnis dan pedoman pengembangan
STATE_PROJECT_*.txt   Ringkasan status pekerjaan per tanggal
```

## Periode Operasional

Periode operasional menggunakan siklus:

```text
Tanggal 20 bulan ini s.d. tanggal 19 bulan berikutnya
```

Contoh: 20 Desember 2026 – 19 Januari 2027.

- Nomor tiket berlanjut lintas periode tanpa reset.
- Tiket belum `DONE` dari periode sebelumnya otomatis **menggantung** ke periode baru dengan nomor tiket tetap.
- Tiket `DONE` otomatis **ditutup buku** di periode selesainya dan terkunci. Pengecualian: Helpdesk dan Super Admin dapat mengoreksi data utama tiket dan Catatan Pekerjaan dengan alasan koreksi wajib; material, foto, aktivitas, lokasi, penugasan, status, dan hapus paksa tetap terkunci.

## Catatan Development

- Jangan commit file `.env`.
- Gunakan `.env.example` sebagai acuan variabel environment.
- Jalankan `yarn lint` dan `yarn build` sebelum commit.
- Baca `DESIGN.md` sebelum mengubah aturan bisnis atau permission.
- Halaman lama `/dashboard/tickets/new` sudah dihapus dan dialihkan ke `/dashboard/tickets`.

## Dokumentasi

- `DESIGN.md` — aturan bisnis, role, permission, form, dan keputusan sistem.
- `STATE_PROJECT_<tanggal>.txt` — laporan progres pekerjaan.

## Keamanan

- Password disimpan sebagai hash bcrypt.
- Seluruh otorisasi divalidasi di server/API.
- Secret dan kredensial menggunakan environment variable.
- Permission finance dan material report dipisahkan sesuai role.
- Email pengguna tidak dapat diubah dari halaman profil sendiri; perubahan email hanya dapat dilakukan oleh SUPER ADMIN melalui menu Pengguna.
- Token `OPS_NOTIFIER_API_TOKEN` (atau nama lama `WA_NOTIFIER_API_TOKEN`) hanya boleh berada di environment server-side (tanpa prefix `NEXT_PUBLIC_`).
