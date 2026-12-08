
# DESIGN.md — PERMATAOPS

> Dokumen pedoman utama AI Agent dan developer dalam membangun aplikasi PermataOps.
>
> ATURAN UTAMA: Jangan mengarang kebutuhan, mengubah aturan bisnis, mengubah format tiket, atau merombak struktur proyek tanpa persetujuan pemilik proyek.

---

# 1. INFORMASI PROYEK

**Nama:** PermataOps  
**Tagline:** Operational Management System  
**Perusahaan:** PT Permata Data Nusantara / Permata Fiber  
**Jenis:** Aplikasi Web Internal  
**Tujuan:** Mengelola tiket pekerjaan operasional, teknisi, pelanggan, mitra, inventory, laporan operasional, dan arsip keuangan.

Aplikasi digunakan untuk membantu perusahaan mengelola pekerjaan dari tiket dibuat sampai pekerjaan selesai.

## Tujuan utama

- Mengelola tiket operasional.
- Mengelola data pelanggan.
- Mengelola teknisi dan mitra.
- Mengelola pengambilan tiket mandiri oleh teknisi dan pemantauan pekerjaan.
- Memantau status pekerjaan.
- Mengelola material dan stok.
- Mengurangi stok otomatis ketika tiket selesai.
- Membuat laporan operasional bulanan.
- Menyimpan arsip laporan keuangan bulanan.
- Mengirim notifikasi internal.
- Menyimpan riwayat aktivitas sistem.

Aplikasi ini BUKAN:
- Sistem pembayaran pelanggan.
- Sistem akuntansi.
- Sistem perhitungan profit otomatis.
- Sistem transaksi keuangan mitra.

---

# 2. ATURAN WAJIB AI AGENT

AI Agent wajib mengikuti aturan berikut.

1. Baca DESIGN.md sebelum mengerjakan fitur.
2. Periksa struktur folder dan kode yang sudah tersedia.
3. Periksa package.json sebelum memasang dependency.
4. Gunakan JavaScript, bukan TypeScript.
5. Gunakan Next.js App Router.
6. Gunakan Prisma ORM versi 6.19.3.
7. Gunakan PostgreSQL.
8. Gunakan Tailwind CSS 4.
9. Gunakan Shadcn UI yang sudah terpasang.
10. Jangan mengganti teknologi tanpa persetujuan.
11. Jangan mengubah format tiket perusahaan.
12. Jangan mengubah enum atau relasi database sembarangan.
13. Jangan menghapus tabel atau migration.
14. Jangan menjalankan prisma migrate reset.
15. Jangan menjalankan prisma db pull untuk membuat tabel.
16. Jangan menjalankan migration tanpa memahami dampaknya.
17. Jangan membuat fitur yang tidak diminta.
18. Jangan membuat tombol atau menu palsu yang tidak berfungsi.
19. Jangan membuat data perusahaan fiktif.
20. Jangan menyimpan password dalam bentuk plaintext.
21. Jangan menampilkan password, token, atau secret kepada frontend.
22. Semua validasi hak akses harus dilakukan di server.
23. Semua operasi stok harus menggunakan transaksi database.
24. Jangan menduplikasi komponen atau fungsi yang sudah tersedia.
25. Jangan mengubah desain yang telah disepakati tanpa alasan dan persetujuan.
26. Jika ada kebutuhan yang tidak jelas, tanyakan terlebih dahulu.
27. Jangan mengklaim fitur berhasil jika belum diuji.

## Prioritas sumber informasi

Jika terdapat perbedaan informasi, gunakan urutan:

1. Keputusan terbaru yang disetujui pemilik proyek.
2. prisma/schema.prisma dan migration yang sudah diterapkan.
3. DESIGN.md.
4. Implementasi kode yang sudah tersedia.
5. Asumsi AI Agent.

Jangan menyelesaikan konflik dengan mengubah database atau aturan bisnis secara otomatis.

---

# 3. TEKNOLOGI

| Komponen | Teknologi |
|---|---|
| Framework | Next.js 16 |
| Bahasa | JavaScript |
| UI | React |
| Styling | Tailwind CSS 4 |
| UI Components | Shadcn UI |
| ORM | Prisma 6.19.3 |
| Database | PostgreSQL |
| Authentication | Auth.js / NextAuth |
| Password Hash | bcryptjs |
| Validation | Zod |
| Package Manager | npm |

Gunakan versi aktual dari package.json sebagai acuan.

Jangan meng-upgrade versi mayor dependency tanpa persetujuan.

## Status setup proyek

- PostgreSQL sudah terhubung.
- Database ticketing_permata sudah dibuat.
- Schema Prisma sudah divalidasi.
- Prisma Client 6.19.3 sudah berhasil di-generate.
- Migration awal bernama init sudah berhasil diterapkan.
- Tabel database sudah berhasil dibuat.
- API /api/db-check sudah berhasil menguji koneksi database.
- Instalasi Auth.js, bcryptjs, dan Zod harus diperiksa sebelum digunakan.

---

# 4. ROLE PENGGUNA

Aplikasi memiliki lima role utama:

1. SUPER ADMIN
2. ADMIN
3. MANAJER OPERASIONAL
4. HELPDESK
5. TEKNISI

## Gambaran tanggung jawab

### SUPER ADMIN
- Pengelolaan sistem.
- Pengelolaan pengguna.
- Pengaturan role dan permission.
- Pengawasan sistem sesuai hak akses.

### ADMIN
- Pengelolaan data operasional.
- Pengelolaan inventory sesuai permission.
- Pengelolaan laporan.
- Pengelolaan arsip keuangan bulanan.

### MANAJER OPERASIONAL
- Monitoring tiket.
- Monitoring teknisi.
- Monitoring mitra.
- Monitoring stok.
- Melihat laporan operasional.

### HELPDESK
- Membuat dan menerbitkan tiket baru berstatus `BARU` tanpa memilih atau menentukan teknisi pelaksana.
- Memantau tiket baru yang belum diambil maupun seluruh tiket operasional (termasuk tiket `TERMINASI` yang dibuat mandiri oleh teknisi).
- Melihat nama teknisi yang sudah mengambil tiket, progres pekerjaan, dan penyelesaian tiket.
- Mengelola informasi pelanggan dan layanan sesuai hak aksesnya.
- Berkoordinasi dengan teknisi terkait pelaksanaan pekerjaan.

**Larangan penugasan manual oleh Helpdesk:**
- Helpdesk hanya bertugas membuat, menerbitkan, memantau, dan mengelola tiket sesuai hak aksesnya.
- Helpdesk tidak boleh memilih atau menentukan nama teknisi saat membuat maupun menerbitkan tiket.
- Tidak ada kewajiban memilih teknisi ketika Helpdesk menerbitkan tiket.
- Sistem tidak menyediakan fitur penunjukan teknisi oleh Helpdesk.
- Nama teknisi pelaksana ditentukan otomatis berdasarkan akun teknisi yang berhasil mengambil tiket.

### TEKNISI
- Melihat daftar tiket berstatus `BARU` yang tersedia untuk diambil di dashboard.
- Mengambil tiket berstatus `BARU` secara mandiri (self-assignment) tanpa pembatasan shift maupun jam kerja.
- Melihat daftar tiket yang sudah diambil, detail pekerjaan, status tiket, dan riwayat pekerjaan.
- Membuat dan menerbitkan tiket jenis `TERMINASI` secara mandiri tanpa melalui Helpdesk (terbatas hanya pada jenis `TERMINASI`).
- Mengubah progres pekerjaan dan mengisi keterangan pekerjaan pada tiket yang diambilnya.
- Mencatat pemakaian material.
- Menyelesaikan pekerjaan (`PROSES` → `DONE`).

## Aturan permission

- Gunakan tabel `Role`, `Permission`, dan `RolePermission`.
- Setiap fitur memiliki permission yang jelas.
- Validasi permission dan role harus dilakukan di server/API, bukan hanya menyembunyikan menu atau tombol di frontend.
- Terapkan prinsip least privilege:
  - Helpdesk tidak memiliki hak maupun fitur untuk menunjuk teknisi secara manual pada tiket.
  - Semua teknisi aktif yang memiliki izin (`tickets.take`) berhak mengambil tiket berstatus `BARU` tanpa validasi shift atau pembatasan jam kerja.
  - Teknisi hanya memiliki izin yang diperlukan untuk melihat tiket `BARU` yang tersedia, melihat dan mengerjakan tiket yang diambilnya, mencatat pemakaian material, menyelesaikan pekerjaan, serta membuat tiket khusus jenis `TERMINASI`.
  - Hak membuat tiket `TERMINASI` bagi teknisi **tidak boleh** membuka akses untuk membuat tiket `LAPORAN KHUSUS`, `INSTALASI`, atau `MAINTENANCE`, dan **tidak boleh** membuka akses ke fitur Helpdesk lainnya (seperti manajemen data pelanggan, manajemen paket internet, atau kendali penuh tiket operasional).
  - Backend/API wajib memvalidasi jenis tiket saat teknisi membuat tiket sehingga permintaan selain `TERMINASI` ditolak dengan status otorisasi gagal (HTTP 403).
  - Permission `tickets.assign` tetap didefinisikan sebagai fitur mekanisme teknisi tambahan, tetapi **tidak diberikan kepada role mana pun** sampai mekanisme tersebut dibangun.
  - `SUPER ADMIN` diberikan `customers.manage`, `areas.manage`, `resellers.manage`, `partners.manage`, `services.manage`, `inventory.manage`, `inventory.mutate`, `tickets.create`, dan `tickets.update`; tetap tanpa akses arsip keuangan.
  - `AREAS_VIEW`/`AREAS_MANAGE` dan `RESELLERS_VIEW`/`RESELLERS_MANAGE` memisahkan hak lihat dan kelola master Area serta Reseller.
- Arsip keuangan hanya dapat dikelola `ADMIN`.
- `SUPER ADMIN` tidak otomatis mendapatkan akses arsip keuangan.

---

# 5. STATUS TIKET

Status utama tiket hanya memiliki tiga nilai:

| Status | Keterangan |
|---|---|
| BARU | Tiket diterbitkan dan belum diambil teknisi |
| PROSES | Tiket sudah diambil teknisi dan sedang dikerjakan |
| DONE | Pekerjaan telah selesai |

## Alur tiket

BARU → PROSES → DONE

### Ketentuan

1. Tiket baru yang diterbitkan oleh Helpdesk otomatis berstatus `BARU` dan belum memiliki teknisi pelaksana.
2. Semua teknisi aktif yang memiliki izin dapat mengambil tiket berstatus `BARU`; teknisi pertama yang berhasil mengambil tiket menjadi teknisi pelaksana utama dan status tiket berubah menjadi `PROSES`.
3. Tiket `TERMINASI` yang dibuat mandiri oleh teknisi juga mengikuti alur status yang berlaku (`BARU` saat diterbitkan), tidak otomatis mengubah status menjadi `PROSES` atau `DONE`, dan tetap terlihat oleh Helpdesk.
4. Setelah pekerjaan selesai, status berubah menjadi `DONE`.
5. Setiap perubahan status dan aktivitas tiket wajib tercatat di `TicketActivity` dan `AuditLog`.
6. Perubahan status harus divalidasi melalui backend.
7. Jangan mengubah enum `TicketStatus` atau menambahkan status lain tanpa persetujuan.

`AssignmentStatus` berbeda dari `TicketStatus`. Jangan mencampurkan keduanya.

Satu tiket hanya dapat diambil oleh satu teknisi utama melalui pengambilan mandiri (`BARU` → `PROSES`). Apabila diperlukan penambahan teknisi lain pada tiket yang sudah berjalan, gunakan mekanisme terpisah dengan pencatatan aktivitas pada `TicketActivity` dan `AuditLog` (bukan melalui fitur penunjukan teknisi oleh Helpdesk).

---

# 6. FORMAT TIKET PERUSAHAAN

PENTING: FORMAT TIKET DARI AGUNG TIDAK BOLEH DIUBAH.

Nama field, urutan, dan label harus dipertahankan.

## A. LAPORAN KHUSUS

Urutan form:

1. NAMA
2. TLP
3. ALAMAT
4. MAP
5. LAYANAN (dropdown dari master Layanan bertipe `LAPORAN_KHUSUS`)
6. PAKET
7. STATUS
8. TGL
9. TEKNISI
10. NOC
11. CS
12. KETERANGAN

## B. INSTALASI

Urutan form:

1. NAMA
2. ALAMAT
3. MAP
4. NIK
5. TLP
6. PAKET
7. SALES
8. TEKNISI
9. PASANG
10. STATUS
11. TGL
12. KETERANGAN

## C. MAINTENANCE

Urutan form:

1. NAMA
2. TLP
3. ALAMAT (ditampilkan berdampingan dengan TLP)
4. KENDALA (dropdown dari master Layanan bertipe `MAINTENANCE`)
5. STATUS
6. TGL
7. TEKNISI
8. NOC
9. CS
10. KETERANGAN

Field tambahan untuk kebutuhan laporan Excel:

- Jenis gangguan.
- Kategori gangguan.
- SN modem baru.
- SN modem lama.
- MAP.

## D. TERMINASI

Urutan form:

1. NAMA
2. ALAMAT
3. MAP
4. LONG
5. LAT
6. TEKNISI
7. STATUS
8. TGL
9. KETERANGAN
10. MATERIAL

Field tambahan:

- Lokasi ODP.
- Nama ODP.

Catatan kewenangan pembuatan tiket `TERMINASI`:
- Tiket `TERMINASI` dapat dibuat oleh Helpdesk maupun secara mandiri oleh Teknisi tanpa melalui Helpdesk.
- Teknisi hanya boleh membuat tiket jenis `TERMINASI` dan tidak otomatis mendapatkan hak membuat tiket jenis lainnya.
- Pembuatan oleh Teknisi wajib menggunakan form, label, dan urutan field yang sama persis seperti di atas.
- Sistem otomatis mencatat akun teknisi pembuat pada data pembuat/pelapor (`Ticket.createdById`), terpisah dari teknisi pelaksana (`TicketAssignment`).
- Pembuatan tiket tidak otomatis mengubah status menjadi `PROSES` atau `DONE` (tiket diterbitkan berstatus `BARU`) dan tetap terlihat oleh Helpdesk.

## Format Nomor Tiket dan Periode

KEPUTUSAN FINAL: format nomor tiket berikut wajib dipakai dan tidak boleh diubah tanpa persetujuan pemilik proyek.

| Jenis Tiket | Prefix | Contoh |
|---|---|---|
| Maintenance | `M` | `M1`, `M2` |
| Laporan Khusus | `L` | `L1`, `L3` |
| Instalasi | `N` | `N1`, `N7` |
| Terminasi | `T` | `T1` |

Ketentuan:
- Nomor urut dihitung per jenis tiket, bukan gabungan semua jenis.
- Tanpa leading zero: `M2`, `M10` (bukan `M02`).
- Nomor dibuat otomatis saat tiket diterbitkan dan harus unik dalam satu periode.
- Nomor tiket tidak boleh berubah ketika tiket diedit.
- Penomoran aman terhadap pembuatan bersamaan (retry/unique constraint).

Periode operasional:
- Dimulai tanggal 20 pukul 00:00 Asia/Jakarta.
- Berakhir tanggal 19 bulan berikutnya pukul 23:59:59.999 Asia/Jakarta.
- Nama periode memakai bulan akhir. Contoh: 20 Nov 2026–19 Des 2026 = periode Desember 2026.
- Dasar periode adalah tanggal pembuatan tiket (`createdAt`) dalam zona waktu Asia/Jakarta.
- `periodKey` disimpan dengan format `YYYY-MM` (bulan akhir periode).
- Keunikan nomor tiket menggunakan kombinasi `periodKey + ticketNumber`.

Reset dan rollover:
- Nomor urut direset ke 1 pada setiap periode baru untuk setiap jenis tiket.
- Tiket yang belum `DONE` saat periode berakhir di-rollover ke periode berikutnya.
- Tiket rollover menjadi tiket baru pada periode tujuan: mendapat `periodKey` baru dan nomor baru sesuai urutan periode tujuan (contoh mulai dari `M1`, `L1`, `N1`, atau `T1` jika belum ada tiket lain).
- Rollover tidak mengubah status tiket, teknisi pelaksana, material, atau data tiket.
- Setiap rollover wajib tercatat di `TicketActivity` (`ROLLOVER_PERIODE`) dan `AuditLog` (`TICKET_ROLLED_OVER`), termasuk nomor lama dan nomor baru.

Catatan schema:
- `Ticket.periodKey` wajib ada dan tidak boleh diedit manual.
- Constraint lama `ticketNumber @unique` global diganti menjadi unique gabungan `[periodKey, ticketNumber]`.

## Aturan form

- Form harus berubah sesuai jenis tiket.
- Jangan mencampurkan seluruh field dari empat jenis tiket.
- Pertahankan label asli.
- Pertahankan urutan asli.
- Status dan tanggal harus muncul di posisi yang sesuai.
- Field tambahan untuk laporan tidak boleh merusak format utama.
- Jangan menukar LONG dan LAT.
- Jangan menghapus data historis ketika data master berubah.
- Saat membuat atau menerbitkan tiket, Helpdesk maupun pembuat tiket tidak memilih atau mengisi teknisi pelaksana secara manual; nama teknisi pelaksana pada tampilan tiket terisi otomatis berdasarkan akun teknisi yang berhasil mengambil tiket.

## Pelanggan dan Paket pada Tiket

- `INSTALASI`:
  - NAMA, TLP, ALAMAT, NIK, dan MAP diisi manual karena pelanggan baru.
  - Sistem otomatis membuat `Customer` baru dari data tersebut.
  - Deduplikasi berdasarkan nomor telepon: jika nomor sudah ada, tiket hanya di-link ke customer existing; data master tidak diubah.
  - PAKET wajib dipilih dari master `ServicePackage`.
- `LAPORAN_KHUSUS`, `MAINTENANCE`, `TERMINASI`:
  - Pelanggan wajib dipilih dari master `Customer`.
  - NAMA, TLP, dan ALAMAT mengikuti data master pelanggan.
  - PAKET otomatis mengikuti paket pelanggan.
  - Jika pelanggan belum memiliki paket, form menyediakan pilihan paket fallback dari master.
- Layanan pelanggan (`CustomerService`) **tidak digunakan** pada UI/API; tabel tetap ada (dormant) untuk kompatibilitas.
- Nomor tiket, periode, status, dan aturan tiket lainnya tetap mengikuti ketentuan pada bagian ini.

---

# 7. DATA PELANGGAN DAN MITRA

## Customer

Digunakan untuk menyimpan:
- Nama pelanggan.
- Nomor telepon.
- NIK.
- Alamat.
- MAP.
- Longitude.
- Latitude.
- Paket internet (`packageId`, `packageName`).
- Area pelanggan (`areaId`, opsional).
- Reseller penanggung jawab (`resellerId`, opsional).

Area dan Reseller dipilih melalui dropdown pada form pelanggan. Satu reseller dapat melayani beberapa area. Jika reseller hanya memiliki satu area, area pelanggan otomatis mengikuti area tersebut; jika reseller memiliki beberapa area, pelanggan wajib memilih salah satu area yang dilayani reseller. Jika area diubah dan reseller yang dipilih tidak melayani area tersebut, pilihan reseller dikosongkan.

## Area

Digunakan untuk menyimpan kode wilayah:
- `code` — kode area unik, disimpan dalam huruf kapital.
- `name` — nama area.

Halaman manajemen area berada di `/dashboard/areas` (menu **Area**). Area yang masih digunakan oleh reseller atau pelanggan tidak dapat dihapus.

## Reseller

Digunakan untuk menyimpan reseller ISP:
- `name` — nama reseller, unik.
- Relasi ke satu atau beberapa area melalui tabel `ResellerArea`.

Satu reseller dapat melayani beberapa area. Halaman manajemen reseller berada di `/dashboard/resellers` (menu **Reseller**). Reseller yang masih memiliki pelanggan tidak dapat dihapus. Area yang masih dilayani reseller atau digunakan pelanggan juga tidak dapat dihapus.

## CustomerService

Digunakan untuk menyimpan:
- Kode layanan.
- Pelanggan.
- Paket internet.
- Status layanan.
- Tanggal mulai.
- Tanggal berakhir.
- Catatan.

Catatan: `CustomerService` **tidak digunakan** pada UI/API saat ini; tabel tetap ada (dormant) untuk kompatibilitas.

## ServicePackage

Digunakan untuk menyimpan paket internet dan kecepatan layanan.

Paket master yang wajib tersedia:
- `FREE` — 8 Mbps, khusus pegawai kantor.
- `FREELITE` — 20 Mbps, khusus pegawai kantor.
- `FREEMIUM` — 50 Mbps, khusus pegawai kantor.
- `10 MBPS`.
- `15 MBPS`.
- `25 MBPS`.
- `40 MBPS`.
- `50 MBPS`.
- `60 MBPS`.
- `100 MBPS`.
- `150 MBPS`.
- `200 MBPS`.

Halaman manajemen paket berada di `/dashboard/packages` (menu **Paket Internet**).

## ServiceItem / Layanan

Digunakan untuk menyimpan daftar layanan atau kendala pelanggan per jenis tiket:
- `type` — `MAINTENANCE`, `LAPORAN_KHUSUS`, `INSTALASI`, atau `TERMINASI`.
- `name` — nama layanan/kendala.
- `isActive` — hanya layanan aktif yang muncul pada dropdown formulir tiket.

Contoh layanan Maintenance: `LOS`, `No Internet`, `Lemot`, `Ganti Adaptor`.
Contoh layanan Laporan Khusus: `Upgrade`, `Downgrade`, `Berlangganan Kembali`, `Berhenti`, `Update Data`.
Contoh layanan Instalasi: `Instalasi Baru`, `Migrasi`, `Free`.

Halaman manajemen berada di `/dashboard/services` (menu **Layanan**). Pada formulir Maintenance, field `KENDALA` memakai dropdown dari layanan bertipe `MAINTENANCE`. Pada formulir Laporan Khusus, field `LAYANAN` memakai dropdown dari layanan bertipe `LAPORAN_KHUSUS`.

## Partner

Mitra dapat memiliki dua peran:

1. SALES.
2. PELAKSANA / EKSEKUTOR.

Satu mitra bisa menjalankan kedua peran sekaligus.

Gunakan:
- salesPartnerId
- executorPartnerId

Jangan membuat dua data mitra untuk orang yang sama hanya karena memiliki dua peran.

---

# 8. SISTEM SELF-ASSIGNMENT TEKNISI DAN ATURAN TIKET

## A. Sistem pengambilan tiket mandiri (self-assignment)

Seluruh mekanisme pelaksanaan tiket menggunakan konsep **pengambilan tiket secara mandiri (self-assignment)** oleh teknisi:

1. Helpdesk membuat dan menerbitkan tiket tanpa memilih atau menentukan nama teknisi.
2. Tiket yang diterbitkan otomatis memiliki status `BARU` dan belum memiliki teknisi pelaksana (`TicketAssignment` kosong).
3. Sistem mengirim notifikasi tiket baru kepada seluruh akun teknisi aktif (`User` dengan role `TEKNISI` dan `isActive = true`).
4. Teknisi melihat daftar tiket berstatus `BARU` yang tersedia di dashboard.
5. Teknisi bebas memilih dan mengambil tiket yang ingin dikerjakan.
6. Teknisi pertama yang berhasil mengambil tiket menjadi **teknisi pelaksana utama**.
7. Setelah berhasil diambil, status tiket berubah dari `BARU` menjadi `PROSES`.
8. Sistem mencatat nama teknisi (`TicketAssignment.technicianId`), waktu pengambilan (`TicketAssignment.acceptedAt`), status penugasan `DIAMBIL` (dengan `assignedById` bernilai `null` karena self-assignment), serta riwayat aktivitas pada `TicketActivity` dan `AuditLog`.
9. Tiket yang sudah diambil tidak tersedia lagi di daftar tiket `BARU` untuk teknisi lain.
10. Helpdesk dan manajemen (`MANAJER OPERASIONAL`, `ADMIN`, `SUPER ADMIN`) dapat melihat nama teknisi yang sudah mengambil tiket serta memantau progres dan penyelesaian pekerjaan.

## B. Larangan penugasan manual oleh Helpdesk

- Helpdesk hanya bertugas membuat, menerbitkan, memantau, dan mengelola tiket sesuai hak aksesnya.
- Helpdesk tidak memilih atau menentukan nama teknisi saat membuat tiket.
- Kewajiban memilih teknisi ketika Helpdesk menerbitkan tiket ditiadakan.
- Sistem **tidak boleh** menyediakan fitur penunjukan teknisi oleh Helpdesk.
- Nama teknisi pelaksana ditentukan otomatis berdasarkan akun teknisi yang berhasil mengambil tiket.

## C. Aturan pengambilan tiket

- Tidak ada data shift.
- Tidak ada jadwal shift.
- Tidak ada validasi shift.
- Tidak ada pembatasan pengambilan tiket berdasarkan jam kerja.
- Semua teknisi aktif yang memiliki izin (`tickets.take`) dapat mengambil tiket berstatus `BARU`.
- Satu tiket hanya dapat diambil oleh satu teknisi utama.
- **Pencegahan double claim:** Cegah dua teknisi mengambil tiket yang sama secara bersamaan dengan menggunakan transaksi database dan mekanisme atomic (misalnya pembaruan kondisional pada tiket berstatus `BARU` atau row-level locking). Jika dua permintaan datang bersamaan, hanya satu transaksi pertama yang berhasil dan permintaan lainnya wajib ditolak dengan pesan yang jelas.
- Tiket yang sudah diambil tidak tersedia lagi untuk teknisi lain.
- **Penambahan teknisi lain:** Jika perlu menambahkan teknisi lain pada tiket yang sudah berjalan, gunakan mekanisme terpisah (bukan melalui klaim tiket `BARU` dan bukan fitur penunjukan teknisi saat penerbitan oleh Helpdesk) dengan pencatatan aktivitas pada `TicketActivity` dan `AuditLog`.
- **Pemisahan pembuat dan pelaksana:** Data pembuat/pelapor tiket (`Ticket.createdById`) dan teknisi pelaksana (`TicketAssignment.technicianId`) dicatat secara terpisah.

## D. Pembuatan tiket TERMINASI oleh teknisi

Teknisi diperbolehkan membuat dan menerbitkan tiket `TERMINASI` secara mandiri:

1. Teknisi hanya boleh membuat tiket jenis `TERMINASI`.
2. Teknisi **tidak** otomatis mendapatkan hak membuat tiket jenis lainnya (`LAPORAN KHUSUS`, `INSTALASI`, atau `MAINTENANCE`).
3. Format formulir `TERMINASI` tetap mengikuti urutan field yang sudah ditetapkan pada Bagian 6.D: `NAMA`, `ALAMAT`, `MAP`, `LONG`, `LAT`, `TEKNISI`, `STATUS`, `TGL`, `KETERANGAN`, `MATERIAL` (beserta field tambahan `Lokasi ODP` dan `Nama ODP`).
4. Akun teknisi pembuat dicatat sebagai pembuat/pelapor (`Ticket.createdById`).
5. Pembuatan tiket tidak otomatis mengubah status menjadi `PROSES` atau `DONE` (tiket diterbitkan berstatus `BARU` dan belum memiliki teknisi pelaksana).
6. Tiket `TERMINASI` yang dibuat teknisi tetap terlihat oleh Helpdesk dan manajemen untuk pemantauan.
7. Semua aktivitas pembuatan dan pengelolaan tiket tercatat di `TicketActivity` dan `AuditLog`.
8. Backend/API wajib memvalidasi hak akses dan jenis tiket; permintaan pembuatan tiket selain `TERMINASI` oleh teknisi wajib ditolak dengan status HTTP 403.

## E. Struktur pelaksanaan teknisi (TicketAssignment)

Gunakan `TicketAssignment` sesuai schema database tanpa mengubah struktur tabel atau enum tanpa persetujuan.

Satu tiket memiliki satu teknisi pelaksana utama dari pengambilan mandiri (`BARU` → `PROSES`), dan dapat menampung teknisi lain apabila menggunakan mekanisme penambahan teknisi terpisah dengan pencatatan aktivitas.

Informasi pada `TicketAssignment`:
- Tiket (`ticketId`).
- Teknisi (`technicianId`).
- Pemberi/pengatur tambahan (`assignedById`, bernilai `null` untuk self-assignment).
- Status (`status` dari enum `AssignmentStatus`).
- Waktu tercatat (`assignedAt`).
- Waktu diambil (`acceptedAt`).
- Waktu selesai (`completedAt`).
- Catatan (`notes`).

Status pada enum `AssignmentStatus` di database:
- `DIAMBIL`: status yang digunakan saat teknisi mengambil tiket secara mandiri (self-assignment).
- `SELESAI`: status ketika pelaksanaan teknisi pada tiket selesai (`DONE`).
- `DIBATALKAN`: status bila keikutsertaan teknisi pada tiket dibatalkan.
- `DITUGASKAN`: nilai enum yang sudah ada di schema database untuk mekanisme penambahan teknisi terpisah apabila dibutuhkan (tidak digunakan untuk fitur penunjukan teknisi oleh Helpdesk).

`AssignmentStatus` tidak menggantikan status utama tiket (`TicketStatus`).

## F. Edit tiket dan ikon pensil

- Setiap baris tabel dan kartu tiket pada daftar tiket wajib memiliki ikon pensil (Edit).
- Ikon membuka halaman edit yang menampilkan data aktual dari database.
- Hak edit mengikuti permission `tickets.update` dan divalidasi di backend.
- Teknisi hanya boleh mengedit tiket yang menjadi tanggung jawabnya dan belum `DONE`.
- Helpdesk dan Admin dapat mengedit tiket sesuai kewenangannya; perubahan pada tiket `DONE` wajib tercatat di audit.
- Nomor tiket, jenis tiket, status, `periodKey`, dan pembuat tiket tidak boleh diedit.
- Setiap perubahan wajib tercatat di `TicketActivity` (`TIKET_DIPERBARUI`) dan `AuditLog` (`TICKET_UPDATED`), termasuk data lama dan data baru.

---

# 9. INVENTORY DAN MATERIAL

Inventory terdiri dari:

- InventoryCategory
- InventoryItem
- StockLocation
- InventoryBalance
- InventoryTransaction
- TicketMaterialUsage

## Aturan inventory

- Stok dicatat berdasarkan barang dan lokasi.
- Satu barang dapat memiliki stok di beberapa lokasi.
- Setiap perubahan stok harus tercatat.
- Jangan mengubah stok secara langsung tanpa membuat riwayat transaksi.
- Stok tidak boleh menjadi negatif.
- Gunakan Decimal sesuai schema untuk kuantitas.

Contoh lokasi:
- Kantor.
- MGR.
- Server.
- Gudang Mitra.
- Teknisi.

Jangan mengasumsikan arti MGR tanpa konfirmasi.

## Pengurangan stok otomatis

KEPUTUSAN FINAL:

Stok otomatis berkurang ketika tiket berubah menjadi DONE.

Bukan ketika material baru dicatat.

### Alur pemakaian material

1. Teknisi membuka tiket.
2. Teknisi memilih material.
3. Teknisi memilih lokasi sumber stok.
4. Teknisi mengisi kuantitas.
5. Sistem menyimpan pemakaian pada TicketMaterialUsage.
6. Tiket belum mengurangi stok selama masih BARU atau PROSES.
7. Ketika tiket diselesaikan, backend memeriksa stok.
8. Jika stok mencukupi, saldo stok dikurangi.
9. InventoryTransaction dibuat dengan jenis PEMAKAIAN_TIKET.
10. Status tiket berubah menjadi DONE.

### Kewajiban material sebelum DONE

- Teknisi tidak boleh mengubah status tiket menjadi `DONE` sebelum:
  - mengisi minimal satu pemakaian material pada `TicketMaterialUsage`, atau
  - memberikan konfirmasi eksplisit bahwa pekerjaan tidak menggunakan material.
- Jika menggunakan material, teknisi wajib memilih material, lokasi sumber stok, dan jumlah pemakaian.
- Jika tidak menggunakan material, konfirmasi tanpa material wajib dicatat di `TicketActivity` (`KONFIRMASI_TANPA_MATERIAL`) dan `AuditLog` (`TICKET_NO_MATERIAL_CONFIRMED`).
- Backend wajib menolak penyelesaian tiket jika belum ada material maupun konfirmasi tanpa material.
- Pemeriksaan ketersediaan stok dan pengurangan stok tetap dilakukan dalam transaksi yang sama saat tiket diselesaikan.

### Aturan keamanan transaksi

Semua langkah penyelesaian harus menggunakan transaksi database.

Jika salah satu proses gagal, seluruh proses harus dibatalkan.

Wajib memastikan:
- Tidak ada pengurangan stok ganda.
- Tidak ada stok negatif.
- Tidak ada tiket DONE tanpa proses pengurangan stok yang semestinya.
- Tidak ada pengurangan stok tanpa riwayat transaksi.
- Request penyelesaian bersamaan tidak menyebabkan stok salah.

Jika ada koreksi setelah tiket DONE, gunakan transaksi pembalik atau penyesuaian. Jangan menghapus riwayat transaksi lama.

---

# 10. NOTIFIKASI

Gunakan tabel Notification.

## Notifikasi tiket baru

Ketika tiket baru diterbitkan (status `BARU`):
- Semua teknisi aktif (`role = TEKNISI`, `isActive = true`) mendapatkan notifikasi in-app.
- Notifikasi memuat informasi tiket.
- Teknisi dapat membuka detail tiket dari notifikasi untuk meninjau atau mengambil tiket.
- Khusus ketika tiket `TERMINASI` dibuat secara mandiri oleh teknisi, Helpdesk juga mendapatkan notifikasi in-app agar dapat memantau tiket tersebut.

## Notifikasi pengambilan tiket dan progres

Ketika tiket berhasil diambil oleh seorang teknisi (`BARU` → `PROSES`):
- Helpdesk mendapatkan notifikasi in-app yang memuat informasi siapa teknisi yang mengambil tiket.
- Informasi status dan daftar tiket tersedia diperbarui agar teknisi lain mengetahui tiket sudah diambil dan tidak lagi tersedia untuk diklaim.

Ketika tiket mengalami penambahan teknisi tambahan atau perubahan progres:
- Helpdesk mendapatkan notifikasi sesuai kebutuhan.
- Teknisi terkait mendapatkan notifikasi sesuai kebutuhan.

## Notifikasi selesai

Ketika tiket DONE:
- Helpdesk mendapatkan notifikasi.
- Pihak terkait mendapatkan notifikasi.

## Ketentuan

- Notifikasi disimpan per pengguna.
- Tersedia status dibaca dan belum dibaca.
- Hindari notifikasi ganda.
- User hanya dapat mengelola notifikasi miliknya kecuali memiliki permission khusus.

Notifikasi WhatsApp grup hanya merupakan rencana integrasi dan membutuhkan WhatsApp Business API atau provider eksternal yang saat ini belum tersedia. Jangan mengklaim fitur notifikasi WhatsApp sudah berjalan atau tersedia hanya karena notifikasi in-app dibuat.

---

# 11. LAPORAN OPERASIONAL

Laporan operasional berasal dari data tiket dan detail tiket.

Fitur yang direncanakan:

- Rekap tiket per bulan.
- Rekap berdasarkan jenis pekerjaan.
- Rekap berdasarkan teknisi.
- Rekap berdasarkan mitra.
- Filter tanggal.
- Filter status.
- Export Excel.

Data yang sudah ada di database harus digunakan sebagai sumber laporan.

Jangan membuat tabel laporan duplikat tanpa alasan.

Format export harus dicocokkan dengan file laporan teknisi perusahaan. Jangan menebak atau menghilangkan kolom laporan.

Data tiket DONE dapat dimasukkan ke rekap operasional bulanan.

---

# 12. ARSIP KEUANGAN

Modul keuangan hanya berfungsi sebagai tempat penyimpanan file laporan keuangan bulanan.

Hanya ADMIN yang boleh:

- Upload laporan.
- Melihat laporan.
- Mengunduh laporan.
- Mengganti laporan.
- Mengelola arsip.

Tidak ada:
- Pembayaran pelanggan.
- Transaksi pembayaran.
- Kalkulasi profit otomatis.
- Laporan keuangan mitra.

File harus:
- Divalidasi jenisnya.
- Divalidasi ukurannya.
- Disimpan secara aman.
- Tidak bisa diakses publik tanpa otorisasi.

Schema saat ini menggunakan unique month dan year. Artinya satu arsip untuk satu bulan. Jangan mengubah aturan ini tanpa persetujuan.

---

# 13. AUDIT LOG DAN RIWAYAT

Gunakan:

- TicketActivity untuk riwayat tiket.
- AuditLog untuk aktivitas penting sistem.

Audit log dan riwayat tiket wajib mencatat:
- Pembuatan tiket (termasuk tiket `TERMINASI` yang dibuat mandiri oleh teknisi beserta pembuatnya).
- Pengambilan tiket mandiri (self-assignment) oleh teknisi beserta waktu pengambilan.
- Penambahan teknisi tambahan pada tiket.
- Perubahan status tiket (`BARU` → `PROSES` → `DONE`).
- Perubahan data.
- Perubahan pengguna.
- Perubahan role.
- Aktivitas inventory.
- Pengelolaan arsip.
- Aktivitas administratif.

Jangan pernah mencatat password, token, atau secret di audit log.

Riwayat aktivitas tidak boleh diubah atau dihapus secara diam-diam.

---

# 14. AUTENTIKASI DAN KEAMANAN

Rencana autentikasi:

- Auth.js / NextAuth.
- Credentials Provider.
- bcryptjs.
- Zod.

Ketentuan:

1. Login menggunakan email dan password.
2. User berasal dari tabel User.
3. Role berasal dari relasi Role.
4. Password wajib berupa hash bcrypt.
5. Password dan hash tidak boleh dikirim ke browser.
6. Akun nonaktif tidak boleh login.
7. Session harus divalidasi di server.
8. Logout harus mengakhiri session.
9. Route sensitif harus dilindungi.
10. API harus memeriksa autentikasi dan permission.
11. Validasi input wajib dilakukan di backend.
12. Jangan membuat registrasi publik tanpa persetujuan.
13. Jangan membuat akun default dengan password hardcoded.
14. Gunakan environment variables untuk secret.

Auth.js tidak otomatis menerapkan semua permission bisnis. Sistem otorisasi tetap harus dibuat.

---

# 15. DESAIN UI/UX

## Konsep desain

Modern, profesional, minimalis, bersih, dan mudah digunakan.

Karakter:
- Dashboard perusahaan.
- Sidebar di sebelah kiri.
- Topbar di bagian atas.
- Konten utama di sebelah kanan.
- Warna dominan biru.
- Tampilan konsisten.
- Responsive.

## Warna

Gunakan warna utama:
- Biru tua.
- Biru muda.
- Aksen biru atau ungu seperlunya.
- Background netral.
- Teks dengan kontras tinggi.

Hindari:
- Terlalu banyak warna.
- Gradient berlebihan.
- Animasi tidak perlu.
- Shadow berlebihan.
- Tampilan terlalu ramai.

## Layout

### Sidebar

Menu direncanakan:

DASHBOARD
- Dashboard.

OPERASIONAL
- Manajemen Tiket.
- Data Pelanggan.
- Reseller.
- Area.
- Paket Internet.
- Layanan.
- Data Mitra.
- Data Teknisi.

INVENTORY
- Data Material.
- Kategori Material.
- Lokasi Stok.
- Mutasi Stok.
- Riwayat Pemakaian.

LAPORAN
- Laporan Operasional.
- Arsip Keuangan.

SISTEM
- Notifikasi.
- Manajemen Pengguna.
- Role & Permission.
- Audit Log.

Menu harus menyesuaikan role dan permission.

### Topbar

Berisi:
- Judul halaman.
- Breadcrumb jika diperlukan.
- Notifikasi.
- Profil pengguna.
- Logout.

### Dashboard

Menampilkan statistik, ringkasan, dan aksi sesuai hak akses:

- Total tiket.
- Tiket `BARU`.
- Tiket `PROSES` (menampilkan nama teknisi pelaksana yang mengambil tiket).
- Tiket `DONE`.
- Aktivitas terbaru.
- Ringkasan teknisi.
- Ringkasan stok jika diizinkan.

**Kebutuhan khusus Dashboard Teknisi:**
- Daftar tiket baru (`BARU`) yang tersedia untuk diambil.
- Tombol **Ambil Tiket** pada tiket berstatus `BARU`.
- Daftar tiket yang sudah diambil oleh teknisi tersebut.
- Detail pekerjaan dan status tiket.
- Riwayat pekerjaan.
- Akses pembuatan tiket `TERMINASI` secara mandiri.

**Kebutuhan khusus Dashboard Helpdesk:**
- Membuat dan menerbitkan tiket baru tanpa memilih teknisi.
- Melihat daftar tiket baru (`BARU`) yang belum diambil teknisi.
- Melihat nama teknisi yang sudah mengambil tiket.
- Memantau progres dan penyelesaian tiket (`PROSES` dan `DONE`).
- Melihat daftar dan detail tiket `TERMINASI` yang dibuat oleh teknisi.

Semua statistik wajib berasal dari database, bukan angka contoh hardcoded.

### Tabel

Tabel harus memiliki:
- Search.
- Filter.
- Pagination.
- Loading state.
- Empty state.
- Error state.
- Action yang berfungsi.

### Form

Form harus memiliki:
- Label jelas.
- Validasi.
- Pesan error.
- Loading saat menyimpan.
- Konfirmasi untuk aksi penting.

Jangan membuat tombol yang tidak berfungsi.

### Responsive

Aplikasi harus nyaman digunakan di:
- Desktop.
- Laptop.
- Tablet.
- Smartphone.

Pada layar kecil, sidebar dapat berubah menjadi drawer.

## Acuan Paten Identitas Visual

Bagian ini adalah acuan tetap yang sudah disetujui pemilik proyek. Jangan mengubah logo, wordmark, tagline, tipografi, warna, ukuran, jarak, tata letak, atau perilaku komponen di bawah ini tanpa persetujuan pemilik proyek.

### A. Navbar Home (Landing)

- Sticky di atas, background Surface `#FFFFFF`, border-bottom `#E2E8F0`, tanpa shadow atau gradient.
- Tinggi 56px di mobile dan 64px di desktop.
- Konten maksimal 1152px (`max-w-6xl`), padding horizontal 16px mobile dan 24px desktop.
- Identitas di kiri: logo resmi 32px (mobile) / 36px (desktop) + wordmark `PermataOps` (Poppins, semibold, Text Primary `#1E293B`) + tagline `Operational Management System` (10px, uppercase, tracking-wide, Text Secondary `#64748B`) di bawah wordmark.
- Jarak logo ke wordmark 10px. Tagline disembunyikan pada layar sangat kecil agar tidak memicu horizontal overflow.
- Navigasi kanan: Beranda, Fitur, Tentang; Open Sans 14px medium, Text Secondary; hover Primary Blue `#2563EB`.
- Tombol Masuk: Primary Blue, teks putih, radius 12px, padding horizontal 20px.
- Mobile: menu hamburger/drawer; target sentuh minimal 44px; link full-width; CTA full-width.
- Jangan menambah logo kedua, badge, atau dekorasi lain di navbar.

### B. Halaman Login

- Background `#F7F8FC`; kartu terpusat maksimal 448px (`max-w-md`), Surface `#FFFFFF`, border `#E2E8F0`, radius 14px, padding 20px mobile / 28px desktop, tanpa shadow berlebihan.
- Di atas: logo resmi 44px mobile / 48px desktop, terpusat.
- Halaman login tidak menampilkan tulisan `PermataOps`.
- Di bawah logo: tagline `Operational Management System` (11px, uppercase, tracking-wider, Primary Purple `#6D28D9`, semibold).
- Judul `Masuk ke Akun` Poppins 18px mobile / 20px desktop, semibold.
- Deskripsi singkat Open Sans 12px Text Secondary.
- Input tinggi 44px mobile / 40px desktop, radius 12px, border `#E2E8F0`, focus ring Primary Blue; label 12px semibold.
- Tombol utama full-width, Primary Blue, radius 12px, tinggi 44px.
- Tautan kembali ke beranda 12px Text Secondary.
- Pesan error memakai danger-soft, border merah, teks 12px.
- Jangan menambah elemen dekoratif, gradient, atau logo tambahan.

### C. Navbar Dashboard (Sidebar)

- Identitas dashboard berada di header sidebar, bukan di topbar.
- Sidebar Surface `#FFFFFF`, border kanan `#E2E8F0`.
- Header identitas tinggi 56px mobile / 64px desktop, padding horizontal 16px.
- Logo resmi 28px saat collapsed / 36px saat expanded + wordmark `PermataOps` (Poppins, semibold, 16px).
- Navbar dashboard tidak menampilkan tagline.
- Saat sidebar collapsed: logo + teks `PO` (teks, bukan logo/placeholder baru), terpusat, jarak 6px.
- Tombol collapse/close 32–36px, ikon muted, hover background muted.
- Grup menu: label 11px uppercase tracking-wider Text Secondary; item minimal 40px, radius 12px, Open Sans 14px; aktif Primary Blue + teks putih; hover brand-soft.
- Footer: blok pengguna + tombol Keluar.
- Mobile: sidebar menjadi drawer lebar 288px (maks 85vw) dengan backdrop gelap transparan + blur; tombol close.
- Topbar tetap berisi judul halaman, breadcrumb, pencarian, notifikasi, dan profil; topbar tidak menampilkan logo/wordmark.
- Jangan mengubah urutan identitas: logo selalu di kiri wordmark.

### D. Aturan Umum Acuan Paten

- Logo resmi: `/permatadata.png`. Jangan mengganti, membuat ulang, atau memakai placeholder.
- Font: Poppins untuk heading/wordmark/angka statistik; Open Sans untuk isi, navigasi, formulir, dan tombol.
- Warna mengikuti tabel warna resmi pada bagian ini.
- Radius 12–14px; shadow minimal; hindari gradient dan animasi berlebihan.
- Mobile-first; tidak boleh ada horizontal overflow pada HP.
- Perubahan apa pun pada tiga area di atas wajib mendapat persetujuan pemilik proyek.

---

# 16. STRUKTUR KODE

Periksa struktur aktual sebelum menambah folder atau file.

Struktur acuan:

app/
- layout.js
- page.js
- globals.css
- api/

components/
- ui/
- layout/
- dashboard/
- tickets/
- inventory/

lib/
- prisma.js
- utils.js
- auth.js
- permissions.js

prisma/
- schema.prisma
- migrations/

public/
- assets/

Gunakan JavaScript.

Gunakan Server Components secara default.

Client Components hanya jika membutuhkan interaksi browser.

Prisma Client hanya boleh digunakan di server.

Pisahkan:
- UI.
- Business logic.
- Validasi.
- Akses database.
- Autentikasi.
- Otorisasi.

Jangan membuat satu file terlalu besar yang mencampur seluruh modul.

Jangan membuat file duplikat jika fungsinya sudah tersedia.

---

# 17. ATURAN PERUBAHAN DATABASE

Schema database saat ini sudah berhasil dimigrasikan.

Sebelum mengubah schema:

1. Periksa schema.prisma.
2. Periksa migration yang sudah ada.
3. Jelaskan alasan perubahan.
4. Jelaskan dampaknya terhadap data.
5. Hindari menghapus field atau tabel.
6. Jangan menghapus migration lama.
7. Jalankan prisma validate.
8. Minta persetujuan sebelum migration yang berdampak pada database.
9. Gunakan nama migration yang menjelaskan perubahan.
10. Periksa hasil migration setelah dijalankan.

Dilarang menjalankan:

- prisma migrate reset tanpa persetujuan.
- Penghapusan database.
- Penghapusan migration.
- Operasi destruktif pada data produksi.

Jangan menjalankan prisma db pull untuk membuat tabel.

---

# 18. URUTAN PENGEMBANGAN

Pengembangan dilakukan bertahap:

1. Audit struktur proyek.
2. Setup Prisma Client.
3. Sistem login.
4. Session dan logout.
5. Role & Permission.
6. Proteksi route dan API.
7. Layout dashboard.
8. Sidebar dan topbar.
9. Dashboard berdasarkan role.
10. Data pengguna.
11. Data teknisi.
12. Data mitra.
13. Data pelanggan.
14. Data paket dan layanan.
15. Manajemen tiket.
16. Empat form tiket.
17. Pengambilan tiket mandiri (self-assignment), pembuatan tiket TERMINASI oleh teknisi, dan mekanisme penambahan teknisi lain.
18. Status dan timeline tiket.
19. Notifikasi in-app.
20. Inventory.
21. Lokasi stok.
22. Mutasi stok.
23. Pemakaian material.
24. Pengurangan stok otomatis ketika DONE.
25. Laporan operasional.
26. Export Excel.
27. Arsip keuangan.
28. Audit log.
29. Pengujian keseluruhan.
30. Persiapan deployment.

Jangan membangun seluruh modul sekaligus.

Selesaikan dan uji satu tahap sebelum melanjutkan tahap berikutnya.

---

# 19. STANDAR TESTING

Setiap fitur wajib diuji pada:

- Kondisi berhasil.
- Input tidak valid.
- Data kosong.
- Data tidak ditemukan.
- Database error.
- Akses tanpa login.
- Akses tanpa permission.
- Request berulang.
- Kondisi duplikasi.

## Kriteria login

- Email benar dan password benar berhasil.
- Password salah ditolak.
- Akun nonaktif ditolak.
- Session bekerja.
- Logout bekerja.
- Halaman terlindungi.

## Kriteria tiket

- Empat jenis form sesuai format perusahaan tanpa mengubah nama maupun urutan field.
- Helpdesk dapat membuat dan menerbitkan tiket baru berstatus `BARU` tanpa memilih teknisi, dan tidak ada fitur penunjukan teknisi manual oleh Helpdesk.
- Seluruh akun teknisi aktif menerima notifikasi tiket baru.
- Semua teknisi aktif yang memiliki izin dapat mengambil tiket `BARU` secara mandiri tanpa validasi shift maupun pembatasan jam kerja.
- Setelah tiket diambil, status berubah menjadi `PROSES` dan nama teknisi serta waktu pengambilan tercatat.
- Permintaan ambil tiket bersamaan (double claim) dicegah oleh transaksi database atomic sehingga hanya satu teknisi yang berhasil menjadi pelaksana utama.
- Tiket yang sudah diambil tidak lagi tersedia untuk diambil teknisi lain.
- Penambahan teknisi lain berjalan melalui mekanisme terpisah dengan pencatatan di `TicketActivity` dan `AuditLog`.
- Teknisi hanya dapat membuat tiket jenis `TERMINASI` (ditolak backend/API dengan HTTP 403 untuk jenis `LAPORAN KHUSUS`, `INSTALASI`, dan `MAINTENANCE`), status awal tetap `BARU` (tidak otomatis menjadi `PROSES` atau `DONE`), pembuat tercatat di `createdById`, dan tiket muncul di dashboard serta notifikasi Helpdesk.
- Tiket selesai menjadi `DONE`.
- Seluruh riwayat pembuatan, pengambilan, penambahan teknisi lain, dan perubahan status tercatat di `TicketActivity` dan `AuditLog`.
- Notifikasi in-app terkirim ke penerima yang benar.

## Kriteria inventory

- Stok berdasarkan lokasi benar.
- Barang masuk tercatat.
- Barang keluar tercatat.
- Transfer tercatat.
- Pemakaian material tercatat.
- Stok berkurang tepat satu kali saat DONE.
- Stok tidak negatif.
- Transaksi gagal harus rollback.

## Kriteria laporan

- Data sesuai database.
- Filter berfungsi.
- Periode benar.
- Export sesuai format perusahaan.

## Kriteria arsip keuangan

- Hanya ADMIN dapat mengelola.
- File tervalidasi.
- File terlindungi dari akses publik.

---

# 20. FORMAT LAPORAN AI AGENT

Setelah menyelesaikan pekerjaan, AI Agent wajib memberikan laporan:

### 1. Tujuan
Apa yang dikerjakan.

### 2. File dibuat
Daftar file baru.

### 3. File diubah
Daftar file yang dimodifikasi.

### 4. Perubahan
Ringkasan fungsi atau tampilan yang dibuat.

### 5. Database
Apakah ada perubahan schema atau migration.

### 6. Testing
Perintah yang dijalankan dan hasil sebenarnya.

### 7. Kendala
Error atau pekerjaan yang belum selesai.

### 8. Langkah berikutnya
Tahap selanjutnya yang disarankan.

Jangan menyatakan fitur selesai jika belum diuji.

---

# 21. PRINSIP AKHIR

Prioritas utama PermataOps:

1. Akurasi data.
2. Keamanan sistem.
3. Ketepatan hak akses.
4. Konsistensi status tiket.
5. Akurasi stok material.
6. Kesesuaian format operasional perusahaan.
7. Kemudahan penggunaan.
8. Desain profesional.
9. Riwayat aktivitas yang dapat ditelusuri.
10. Stabilitas aplikasi.
Perbarui file `DESIGN.md` berdasarkan keputusan desain terbaru.

**PENTING:** Jangan menulis ulang atau menghapus aturan bisnis yang sudah ada. Pertahankan seluruh bagian selain bagian desain yang perlu diperbarui.

### Ganti dan perbarui bagian 15. DESAIN UI/UX dengan ketentuan berikut:

**1. Konsep**
- Modern, minimalis, bersih, dan profesional.
- Terinspirasi dari pengalaman visual tiket.com tanpa meniru desain atau identitas mereknya.
- Utamakan kemudahan penggunaan.

**2. Font**
Gunakan hanya dua font:
- Poppins untuk judul, heading, dan angka statistik.
- Open Sans untuk isi, tabel, formulir, tombol, dan navigasi.

Ukuran font harus proporsional, ringkas, dan nyaman dibaca.

**3. Warna**

| Elemen | Warna |
|---|---|
| Primary Blue | #2563EB |
| Deep Blue | #1D4ED8 |
| Primary Purple | #6D28D9 |
| Secondary Purple | #8B5CF6 |
| Background | #F7F8FC |
| Surface | #FFFFFF |
| Text Primary | #1E293B |
| Text Secondary | #64748B |
| Border | #E2E8F0 |

Biru sebagai warna utama dan ungu sebagai aksen. Hindari gradient berlebihan.

**4. Gaya komponen**
- Rounded 12–14px.
- Spacing konsisten.
- Border tipis.
- Shadow seminimal mungkin.
- Hindari kartu yang terlalu banyak.
- Ikon seragam.
- Hindari dekorasi dan animasi berlebihan.
- Tampilan ringan dan tidak ramai.

**5. Teks**
- Gunakan label singkat dan jelas.
- Kurangi deskripsi panjang.
- Hindari informasi berulang.
- Jangan menggunakan heading terlalu besar.
- Utamakan informasi penting.

**6. Logo dan identitas**
- Gunakan logo resmi `/permatadata.png` pada navbar home, halaman login, dan navbar dashboard sesuai Acuan Paten pada bagian 15.
- Logo wajib berada di sebelah kiri wordmark `PermataOps` pada navbar home dan navbar dashboard.
- Halaman login hanya menampilkan logo, tanpa tulisan `PermataOps`.
- Jangan mengganti logo dengan logo lain, membuat logo baru, atau menggunakan placeholder.
- Jangan tampilkan tulisan Permata Fiber pada UI.
- Struktur komponen logo dipertahankan agar logo dapat diganti jika pemilik proyek memberikan file resmi baru.
- Ukuran, posisi, dan jarak logo mengikuti Acuan Paten; jangan diubah tanpa persetujuan.

Ketentuan ini berlaku untuk tampilan UI, bukan menghapus informasi perusahaan dari dokumentasi atau data bisnis.

**7. Mobile-first (prioritas utama)**

Urutan prioritas: Mobile → Tablet → Desktop.

- Optimalkan seluruh halaman untuk smartphone.
- Navigasi mudah dijangkau jempol.
- Sidebar desktop berubah menjadi drawer atau bottom navigation jika sesuai.
- Tabel memiliki tampilan khusus mobile.
- Formulir nyaman diisi melalui HP.
- Tombol memiliki area sentuh yang memadai.
- Ukuran teks dan padding proporsional.
- Hindari horizontal scrolling.
- Dashboard, tiket, detail tiket, dan notifikasi harus nyaman digunakan di HP.

**8. Penerapan**

Berlaku untuk seluruh halaman:
- Landing page.
- Login.
- Dashboard.
- Manajemen tiket.
- Pengguna dan role.
- Master data.
- Inventaris.
- Laporan.
- Notifikasi.
- Profil.

### Aturan pengerjaan
1. Periksa isi DESIGN.md terlebih dahulu.
2. Perbarui bagian desain tanpa mengubah aturan bisnis lainnya.
3. Pastikan tidak ada aturan desain lama yang bertentangan.
4. Jangan mengubah database, API, autentikasi, RBAC, permission, atau business logic.
5. Jangan mengubah struktur proyek.
6. Jangan mengerjakan redesign tambahan sebelum pembaruan dokumentasi selesai.

Setelah selesai, laporkan bagian yang diperbarui dan pastikan seluruh bagian bisnis tetap utuh.
AI Agent harus bekerja secara bertahap, memahami kode yang sudah ada, dan menjaga data yang telah tersimpan.

**JANGAN MENGARANG KEBUTUHAN.**

**JANGAN MENGUBAH FORMAT TIKET.**

**JANGAN MENGUBAH DATABASE TANPA PERSETUJUAN.**

**JANGAN MEMBUAT FITUR PALSU.**

**JANGAN MENGUBAH BUSINESS RULE TANPA PERSETUJUAN.**

Bangun PermataOps sesuai kebutuhan perusahaan, bukan berdasarkan asumsi AI Agent.

