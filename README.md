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

## Prasyarat

- Node.js 20.9 atau lebih baru
- npm
- PostgreSQL 14 atau lebih baru
- Database kosong bernama `ticketing_permata` (atau nama lain, sesuaikan `DATABASE_URL`)

## Setup Awal di Local

### 1. Masuk ke folder proyek

```bash
cd ticketing-permata
```

### 2. Install dependency

```bash
npm install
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
npx prisma generate
npx prisma migrate deploy
```

Untuk development yang akan membuat migration baru:

```bash
npx prisma migrate dev
```

### 5. Konfigurasi akun pengguna seed

Isi variabel `SEED_*` di `.env`. Minimal `SEED_SUPERADMIN_*` wajib diisi.

Contoh:

```env
SEED_SUPERADMIN_NAME="Super Admin"
SEED_SUPERADMIN_EMAIL="superadmin@permataops.local"
SEED_SUPERADMIN_PASSWORD="PasswordKuat123"

SEED_DIREKTUR_KEUANGAN_NAME="Direktur Keuangan"
SEED_DIREKTUR_KEUANGAN_EMAIL="admin@permataops.local"
SEED_DIREKTUR_KEUANGAN_PASSWORD="..."

SEED_DIREKTUR_OPERASIONAL_NAME="Direktur Operasional"
SEED_DIREKTUR_OPERASIONAL_EMAIL="manager@permataops.local"
SEED_DIREKTUR_OPERASIONAL_PASSWORD="..."

SEED_HELPDESK_NAME="Helpdesk"
SEED_HELPDESK_EMAIL="helpdesk@permataops.local"
SEED_HELPDESK_PASSWORD="..."

SEED_NOC_NAME="NOC"
SEED_NOC_EMAIL="noc@permataops.local"
SEED_NOC_PASSWORD="..."

SEED_TEKNISI_NAME="Teknisi Lapangan"
SEED_TEKNISI_EMAIL="teknisi@permataops.local"
SEED_TEKNISI_PASSWORD="..."
```

### 6. Seed data inti

```bash
npx prisma db seed
```

Perintah ini mengisi:

- 6 role
- 47 permission
- Role permission mapping
- Akun pengguna dari `SEED_*`
- 15 paket internet
- Master layanan tiket
- Tipe ODP
- Satuan material

Tidak di-seed:

- Gudang stock
- Kategori material
- Customer
- Reseller
- Area

Customer, Reseller, dan Area diisi melalui UI atau import Excel.

Script bersifat idempotent:

- Role dan permission di-upsert.
- Paket, layanan, tipe ODP, dan satuan di-upsert.
- User dengan email yang sudah ada dilewati.

Untuk seed ulang akun pengguna saja:

```bash
npm run seed:users
```

Alternatif untuk akun SUPER ADMIN pertama:

```bash
npm run bootstrap:admin
```

### 7. Jalankan aplikasi

```bash
npm run dev
```

Buka:

```text
http://localhost:3000
```

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build |
| `npm run lint` | Menjalankan ESLint |
| `npx prisma generate` | Generate Prisma Client |
| `npx prisma migrate deploy` | Menerapkan migration yang sudah ada |
| `npx prisma migrate dev` | Membuat/menerapkan migration saat development |
| `npx prisma db seed` | Seed role, permission, user, dan master data inti |
| `npm run seed:users` | Seed akun pengguna saja dari `.env` |
| `npm run bootstrap:admin` | Membuat akun SUPER ADMIN pertama secara interaktif |

## Role

- **SUPER ADMIN** — sistem, pengguna, role/permission, audit.
- **DIREKTUR KEUANGAN** — laporan material, laporan persediaan material dengan export Excel, pengelolaan master material (tambah/edit/kategori/satuan/gudang/safety stock/Serial Number), mutasi stok (masuk, keluar, transfer, penyesuaian), riwayat mutasi dengan audit trail, dan tiket read-only.
- **DIREKTUR OPERASIONAL** — monitoring tiket, teknisi, stok, pelanggan, layanan.
- **HELPDESK** — pembuatan tiket, pelanggan, layanan, performa tiket.
- **NOC** — antrian tiket, mengambil dan menyelesaikan tiket.
- **TEKNISI** — tiket tersedia, tiket sendiri, material (Data Material & Stok, Gudang Stock, dan Mutasi & Riwayat, read-only), performa tiket.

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
- Manajemen pengguna, role, dan permission.
- Profil dan perubahan password.
- Notifikasi in-app.
- Master area dan reseller multi-area.
- Master pelanggan dan import pelanggan dari Excel.
- Master paket internet, layanan, dan tipe ODP.
- Manajemen tiket:
  - Laporan Khusus
  - Instalasi
  - Maintenance
  - Terminasi / Pembukaan Jalur
- Ambil tiket, progres, penyelesaian, dan aktivitas tiket.
- Material tiket terhubung ke inventory.
- Inventory:
  - Kategori material
  - Satuan material
  - Data material dan stok
  - Gudang stock
  - Safety stock
  - Mutasi dan riwayat stok
- Performa Tiket untuk TEKNISI dan HELPDESK.
- Performa Teknisi untuk SUPER ADMIN, DIREKTUR KEUANGAN, DIREKTUR OPERASIONAL, dan HELPDESK.
- Laporan Penggunaan Material untuk DIREKTUR KEUANGAN.
- Laporan Persediaan Material (laporan persediaan material + riwayat transaksi stok) untuk SUPER ADMIN dan DIREKTUR KEUANGAN, dengan export Excel.
- Export laporan material ke Excel.

## Belum Tersedia / Pending

- Laporan Operasional.
- Arsip Keuangan.
- Approval/penerimaan laporan.
- Monitoring mitra dan teknisi khusus di dashboard.
- Integrasi WhatsApp.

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

## Catatan Development

- Jangan commit file `.env`.
- Gunakan `.env.example` sebagai acuan variabel environment.
- Jalankan `npm run lint` dan `npm run build` sebelum commit.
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
