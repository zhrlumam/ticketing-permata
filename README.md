# PermataOps

**Operational Management System**

Sistem manajemen operasional terintegrasi untuk mengelola tiket pekerjaan, teknisi, pelanggan, mitra, inventaris, material, dan laporan operasional.

## Stack

- Next.js 16 (App Router, JavaScript)
- React 19
- Tailwind CSS 4 + Shadcn UI
- Prisma ORM 6.19.3 + PostgreSQL
- Auth.js / NextAuth (Credentials)
- Zod + bcryptjs

## Menjalankan Proyek

```bash
cp .env.example .env
# isi DATABASE_URL, AUTH_SECRET, dan variabel SEED_* sesuai kebutuhan

npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000).

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build |
| `npm run lint` | Menjalankan ESLint |
| `npm run bootstrap:admin` | Membuat akun SUPER ADMIN pertama |
| `npm run seed:users` | Membuat akun seed dari environment variable |

## Seed Data Pengguna (Development)

Seed pengguna membaca kredensial dari environment variable, bukan dari source code. Contoh lengkap tersedia di `.env.example`. Isi variabel berikut di `.env`:

```env
SEED_SUPERADMIN_NAME=Super Admin
SEED_SUPERADMIN_EMAIL=superadmin@permataops.local
SEED_SUPERADMIN_PASSWORD=GantiDenganPasswordKuat123
```

Opsional, satu akun per role untuk pengujian RBAC:

```env
SEED_ADMIN_NAME=Admin Operasional
SEED_ADMIN_EMAIL=admin@permataops.local
SEED_ADMIN_PASSWORD=...

SEED_MANAGER_NAME=Manajer Operasional
SEED_MANAGER_EMAIL=manager@permataops.local
SEED_MANAGER_PASSWORD=...

SEED_HELPDESK_NAME=Helpdesk
SEED_HELPDESK_EMAIL=helpdesk@permataops.local
SEED_HELPDESK_PASSWORD=...

SEED_TEKNISI_NAME=Teknisi Lapangan
SEED_TEKNISI_EMAIL=teknisi@permataops.local
SEED_TEKNISI_PASSWORD=...
```

Jalankan:

```bash
npx prisma db seed
npm run seed:users
```

Catatan:

- Script bersifat idempotent: email yang sudah ada akan dilewati.
- Password di-hash dengan bcrypt dan tidak pernah ditampilkan oleh script.
- Script menolak berjalan di `NODE_ENV=production` kecuali `ALLOW_SEED_USERS=true`.
- Jangan commit file `.env`.

## Modul

Modul yang sudah tersedia:

- Autentikasi, session, dan logout.
- Role & permission (RBAC) dengan validasi di server.
- Dashboard ringkasan berbasis role.
- Manajemen pengguna.
- Profil dan pengaturan keamanan akun.
- Notifikasi in-app.

Modul operasional lanjutan (tiket, inventaris, laporan) sedang dikembangkan bertahap sesuai `DESIGN.md`.

## Dokumentasi

Pedoman pengembangan dan aturan bisnis ada di `DESIGN.md`. Baca dokumen tersebut sebelum menambah atau mengubah fitur.

## Keamanan

- Password disimpan sebagai hash bcrypt.
- Seluruh otorisasi divalidasi di server.
- Secret dan kredensial menggunakan environment variables (`.env`).
