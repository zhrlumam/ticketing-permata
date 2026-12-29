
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
**Tujuan:** Mengelola tiket pekerjaan operasional, teknisi, pelanggan, mitra, inventory, laporan operasional.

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
| Package Manager | Yarn 4 (Berry) |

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

Aplikasi memiliki tujuh role utama:

1. SUPER ADMIN
2. DIREKTUR KEUANGAN
3. DIREKTUR OPERASIONAL
4. HELPDESK
5. NOC
6. TEKNISI
7. KEPALA TEKNISI

## Gambaran tanggung jawab

### SUPER ADMIN
- Pengelolaan sistem.
- Pengelolaan pengguna.
- Pengaturan role dan permission role lain.
- Selalu memiliki akses penuh ke semua fitur, menu, dan permission aplikasi tanpa bergantung isi `RolePermission`.
- Permission dan pengaturan menu role SUPER ADMIN tidak dapat diubah atau dibatasi oleh siapa pun, termasuk oleh akun SUPER ADMIN sendiri.
- Pengawasan sistem sesuai hak akses.

### DIREKTUR KEUANGAN
- Pengawasan laporan operasional.
- Pengawasan flow penggunaan material pada tiket.
- Manajemen master material: melihat data material, menambah dan mengedit material (termasuk penggunaan Serial Number), mengelola kategori material, satuan material, gudang stock, dan menetapkan minimum (safety) stok.
- Mencatat mutasi stok manual: stok masuk, stok keluar, transfer antar gudang, dan penyesuaian/pembalikan; melihat riwayat mutasi stok serta asal dan tujuan perpindahan barang dan pengguna yang melakukan transaksi.
- Melihat laporan persediaan material dan riwayat transaksi stok melalui **Laporan Persediaan Material** (`/dashboard/reports/inventory-stock`), termasuk export ke Excel.
- Setiap mutasi stok wajib memiliki audit trail: tanggal, pengguna, jenis transaksi, jumlah, gudang (asal/tujuan), dan keterangan.
- Monitoring tiket secara read-only.
- Tidak menghapus material, kategori material, satuan material, maupun gudang stock (`inventory.delete` tidak diberikan).
- Tidak mengelola data pelanggan, pengguna, atau master operasional.

### DIREKTUR OPERASIONAL
- Monitoring tiket.
- Monitoring teknisi.
- Monitoring mitra.
- Monitoring stok.
- Melihat laporan operasional.

### HELPDESK
- Membuat tiket baru dan dapat langsung menugaskannya kepada **satu petugas** (Teknisi, NOC, atau Helpdesk) melalui satu field searchable **Ditugaskan ke**. Tiket yang sudah ditugaskan langsung berstatus `PROSES` dengan `TicketAssignment` `DIAMBIL` atas nama petugas tersebut.
- Tiket tidak lagi bebas diambil oleh Helpdesk, NOC, maupun Teknisi; Helpdesk tidak memiliki aksi Ambil Tiket.
- Memantau seluruh tiket operasional, termasuk tiket `TERMINASI` yang dibuat mandiri oleh teknisi.
- Melihat dan memfilter tiket yang sedang atau pernah ditangani melalui filter **Tiket Saya** di halaman Manajemen Tiket (selain filter **Semua Tiket**).
- Melakukan handover/serah terima tiket yang sedang ditanganinya kepada Helpdesk lain atau Teknisi.
- Melihat nama petugas yang ditugaskan, progres pekerjaan, dan penyelesaian tiket.
- Memverifikasi atau menolak pengajuan penyelesaian tiket dari petugas (`tickets.verify`), serta membatalkan tiket yang belum `DONE` dengan alasan wajib.
- Mengelola informasi pelanggan dan layanan sesuai hak aksesnya.
- Berkoordinasi dengan Teknisi terkait pelaksanaan pekerjaan.

**Catatan penting:**
- Penugasan awal dilakukan Helpdesk saat membuat tiket atau melalui mekanisme Tambah Teknisi pada tiket yang belum selesai.
- Field `HELPDESK`, `NOC`, dan `TEKNISI` pada detail tiket mengikuti petugas yang ditugaskan/ditangani, bukan lagi hasil pengambilan mandiri.

### NOC
- Memantau seluruh tiket operasional dan menerima tiket yang ditugaskan Helpdesk.
- Tidak dapat mengambil tiket `BARU` secara mandiri.
- Mengubah progres pekerjaan dan mengisi keterangan pekerjaan pada tiket yang ditugaskan kepadanya.
- Mengajukan pekerjaan selesai untuk diverifikasi (`PROSES`/`DITOLAK` → `MENUNGGU_VERIFIKASI`); status menjadi `DONE` setelah diverifikasi Helpdesk.
- Dapat melakukan handover tiket `PROSES` yang sedang ditanganinya **hanya kepada Teknisi** aktif yang berwenang.
- Field `NOC` pada detail Maintenance terisi otomatis dari petugas NOC yang ditugaskan.
- Mengelola Aktivitas/laporan harian NOC (validasi konten, pencarian IP/VLAN, foto/galeri dengan kamera live + watermark GPS/logo) dan melihat peta jaringan.

### TEKNISI
- Tidak dapat mengambil tiket `BARU` secara mandiri; tiket diterima melalui penugasan Helpdesk atau handover dari Teknisi/NOC lain.
- Melihat daftar tiket yang ditugaskan, detail pekerjaan, status tiket, dan riwayat pekerjaan melalui **Tiket Saya**.
- Teknisi dengan label/role tambahan `SERPO` dapat membuat dan menerbitkan tiket jenis `TERMINASI`, `INSTALASI`, dan `PEMELIHARAAN` secara mandiri. Teknisi tanpa label SERPO tetap dapat mengerjakan tiket yang ditugaskan dan mengisi Aktivitas Pengerjaan, tetapi tidak dapat membuat tiga jenis tiket tersebut.
- Tiket `TERMINASI`/`INSTALASI`/`PEMELIHARAAN` yang dibuatnya langsung berstatus `PROSES` dan terpasang pada dirinya (`TicketAssignment` status `DIAMBIL`) tanpa langkah Ambil Tiket, lalu tetap dapat diedit, ditambah material, di-handover, dan diselesaikan seperti tiket `PROSES` lain.
- Semua jenis tiket memiliki card **Aktivitas Pengerjaan** yang dapat dikelola oleh semua Teknisi yang sedang bertugas (`TicketAssignment.status = DIAMBIL`) dan SUPER ADMIN selama tiket `PROSES`/`DITOLAK`; minimal 1 aktivitas wajib ada sebelum tiket diajukan selesai.
- Mengubah progres pekerjaan dan mengisi keterangan pekerjaan pada tiket yang ditugaskan kepadanya.
- Mencatat pemakaian material melalui tiket sesuai mekanisme yang berlaku.
- Mengajukan pekerjaan selesai untuk diverifikasi (`PROSES`/`DITOLAK` → `MENUNGGU_VERIFIKASI`); status menjadi `DONE` setelah diverifikasi Helpdesk.
- Melihat menu **Material** pada sidebar dengan akses hanya ke **Data Material & Stok**, **Gudang Stock**, dan **Mutasi & Riwayat** (read-only).
- Bersifat read-only pada modul material: tidak dapat menambah, mengubah, atau menghapus material/kategori/satuan/gudang, serta tidak dapat melakukan mutasi stok manual. Pembatasan ini divalidasi di halaman dan API, bukan hanya disembunyikan di UI.
- Penggunaan material melalui tiket tetap berjalan sesuai mekanisme tiket yang ada.
- Dapat melakukan handover/serah terima tiket `PROSES` yang sedang ditanganinya **hanya kepada Teknisi aktif lain** yang berwenang.

### SERPO (role tambahan / label teknisi)
- Role `SERPO` adalah role tambahan yang hanya dapat dipasang pada pengguna dengan role utama `TEKNISI`; tidak dapat menjadi role utama.
- Berfungsi sebagai label teknisi SERPO dan menjadi syarat pembuatan tiket `INSTALASI`, `TERMINASI`, dan `PEMELIHARAAN` secara mandiri oleh Teknisi.
- Dapat dilepas/dipasang kembali dari form Tambah/Edit Pengguna; berpindah role utama dari `TEKNISI` otomatis melepas `SERPO`.
- Aktivitas Pengerjaan tetap dapat dikelola oleh semua Teknisi yang sedang bertugas; label SERPO tidak lagi membatasi card Aktivitas Pengerjaan.
- Tidak membuka hak membuat tiket jenis `LAPORAN KHUSUS` atau `MAINTENANCE`.

### KEPALA TEKNISI
- Role pengawasan read-only untuk operasional teknisi.
- Melihat dashboard monitoring tiket dan beban kerja teknisi, termasuk ringkasan tiket, tiket terlambat/belum ditangani, dan riwayat handover.
- Melihat daftar dan performa seluruh teknisi.
- Melihat peta jaringan tanpa hak mengelola.
- Tidak dapat membuat, mengubah, mengambil, menyelesaikan, atau menghandover tiket; tidak dapat mengelola master data, pengguna, maupun peta jaringan.

## Aturan permission

- Gunakan tabel `Role`, `Permission`, `RolePermission`, dan `UserAdditionalRole` untuk role tambahan (`SERPO`) yang tidak menggantikan role utama pengguna.
- Setiap fitur memiliki permission yang jelas.
- Validasi permission dan role harus dilakukan di server/API, bukan hanya menyembunyikan menu atau tombol di frontend.
- Visibilitas menu sidebar diatur dalam dua lapis: permission fitur (`PERMISSIONS.*`) dan permission menu (`menu.<key>`) yang dapat diatur per role melalui halaman **Role & Permission** pada bagian **Pengaturan Menu Sidebar**. Menu yang diaktifkan otomatis memberikan permission fitur yang dibutuhkan. SUPER ADMIN selalu memiliki akses penuh ke semua fitur dan menu; permission/menu role SUPER ADMIN tidak dapat diubah, tetapi SUPER ADMIN tetap dapat mengelola permission dan menu role lain.
- Terapkan prinsip least privilege:
  - Helpdesk **dapat** menugaskan satu Teknisi, NOC, atau Helpdesk secara langsung saat membuat tiket melalui field searchable `Ditugaskan ke`; backend memvalidasi bahwa penerima aktif dan berrole TEKNISI, NOC, atau HELPDESK.
  - Tiket tidak lagi bebas diambil mandiri oleh Teknisi, NOC, maupun Helpdesk. `takeTicket`/endpoint `/take` ditolak HTTP 403; tiket diterima melalui penugasan Helpdesk atau handover yang sah.
  - Helpdesk, NOC, dan Teknisi memiliki izin `tickets.complete` untuk mengajukan tiket yang ditugaskan kepada mereka sebagai selesai (masuk `MENUNGGU_VERIFIKASI`).
  - Helpdesk dan SUPER ADMIN memiliki izin `tickets.verify` untuk memverifikasi (`DONE`) atau menolak (`DITOLAK`) pengajuan verifikasi tiket.
  - Hanya pengguna ber-role `TEKNISI` dengan role tambahan/label `SERPO` yang dapat membuat tiket jenis `TERMINASI`, `INSTALASI`, dan `PEMELIHARAAN` secara mandiri; Teknisi tanpa SERPO, serta permintaan membuat tiket `LAPORAN KHUSUS` atau `MAINTENANCE` oleh Teknisi, ditolak HTTP 403.
  - Semua Teknisi yang sedang bertugas dapat mengelola **Aktivitas Pengerjaan** pada semua jenis tiket selama tiket `PROSES` atau `DITOLAK`; Helpdesk/NOC dan Teknisi yang tidak ditugaskan hanya dapat melihat.
  - Role tambahan `SERPO` tetap tersedia sebagai label teknisi dan syarat pembuatan tiket operasional teknisi.
  - Pembatalan tiket (menjadi `DIBATALKAN`) hanya untuk Helpdesk berizin dan SUPER ADMIN, dengan alasan wajib; tiket `DONE` tidak dapat dibatalkan.
  - Permission `tickets.assign` tetap didefinisikan sebagai fitur mekanisme teknisi tambahan, tetapi **tidak diberikan kepada role mana pun** sampai mekanisme tersebut dibangun.
- Menu **Omset** (`reports.revenue.*`): DIREKTUR KEUANGAN dan SUPER ADMIN dapat upload dan export; DIREKTUR OPERASIONAL hanya melihat (`reports.revenue.view`).
  - SUPER ADMIN selalu memiliki akses penuh ke semua permission fitur dan menu, termasuk manajemen pengguna, role, laporan, dan seluruh modul operasional.
- DIREKTUR KEUANGAN diberikan `inventory.manage` dan `inventory.mutate` (manajemen master material, kategori, satuan, gudang, safety stock, Serial Number, dan pencatatan mutasi stok). `inventory.delete` tetap tidak diberikan ke mana pun.
- **Laporan Persediaan Material** (`/dashboard/reports/inventory-stock`) memakai permission laporan material (`reports.material.view` untuk melihat, `reports.material.export` untuk export Excel), sehingga hanya role yang sudah memiliki akses laporan material (SUPER ADMIN, DIREKTUR KEUANGAN) dapat melihat dan mengekspor. Laporan ini berisi tabel persediaan material (total stok per material beserta rincian per gudang) dan riwayat transaksi stok (tanggal, jenis, jumlah, asal, tujuan, pengguna, catatan).
  - `AREAS_VIEW`/`AREAS_MANAGE` dan `RESELLERS_VIEW`/`RESELLERS_MANAGE` memisahkan hak lihat dan kelola master Area serta Reseller.
- `SUPER ADMIN` tidak dapat kehilangan akses fitur/menu apa pun karena selalu memiliki akses penuh.

---

# 5. STATUS TIKET

Status utama tiket memiliki enam nilai:

| Status | Keterangan |
|---|---|
| BARU | Tiket diterbitkan dan belum ditugaskan ke petugas (kondisi lama/API tanpa assignee; tidak dapat diambil mandiri) |
| PROSES | Tiket sudah ditugaskan kepada Teknisi/NOC/Helpdesk atau sedang dikerjakan |
| MENUNGGU_VERIFIKASI | Pekerjaan telah diajukan selesai oleh petugas dan menunggu verifikasi Helpdesk/Super Admin |
| DITOLAK | Pengajuan verifikasi ditolak Helpdesk dengan alasan; tiket dapat diperbaiki dan diajukan ulang |
| DONE | Pekerjaan telah diverifikasi dan ditutup buku |
| DIBATALKAN | Tiket dibatalkan Helpdesk/Super Admin dengan alasan; tidak dapat diproses kembali |

## Alur tiket

- Normal: `BARU` → `PROSES` → `MENUNGGU_VERIFIKASI` → `DONE`
- Ditolak: `MENUNGGU_VERIFIKASI` → `DITOLAK` → `PROSES`/`MENUNGGU_VERIFIKASI`
- Pending: `PROSES`/`DITOLAK` → `PENDING` → kembali ke `PROSES`/`DITOLAK` (teknisi/NOC yang ditugaskan, Helpdesk, atau Super Admin). Alasan wajib; jadwal lanjut opsional. Selama `PENDING`, assignment aktif berstatus `PENDING`, aksi kerja diblokir, aging/warning tidak berjalan, dan durasi pending diakumulasikan pada `TicketAssignment.pendingTotalSeconds` untuk dikurangkan dari durasi efektif performa. Pending dicatat sebagai aktivitas tiket (`TIKET_DIPENDING`/`TIKET_DILANJUTKAN`), audit log, notifikasi Helpdesk, dan broadcast Telegram (`Tiket Dipending`/`Tiket Dilanjutkan`).
- Pembatalan: status apa pun selain `DONE`/`DIBATALKAN` → `DIBATALKAN`

### Ketentuan

1. Tiket baru yang diterbitkan oleh Helpdesk dengan petugas yang dipilih pada field **Ditugaskan ke** langsung berstatus `PROSES` dan memiliki `TicketAssignment` `DIAMBIL` untuk petugas tersebut. Bila dibuat tanpa petugas (mis. kompatibilitas API lama), tiket tetap `BARU` tanpa assignment, tetapi tidak dapat diambil mandiri.
2. Tiket tidak lagi bebas diambil oleh Teknisi, NOC, maupun Helpdesk. Penugasan hanya berasal dari Helpdesk saat membuat tiket, fitur Tambah Teknisi pada tiket yang belum selesai, atau handover yang sah.
3. Tiket `TERMINASI`/`INSTALASI`/`PEMELIHARAAN` yang dibuat mandiri oleh Teknisi langsung tercatat dengan status `PROSES`, memiliki assignment `DIAMBIL` atas nama pembuatnya (tanpa langkah Ambil Tiket), dan tetap terlihat oleh Helpdesk. Tiket `TERMINASI` yang dibuat Helpdesk tanpa assignee tetap berstatus `BARU` tanpa teknisi; bila Helpdesk memilih assignee maka langsung `PROSES` dan ditugaskan.
4. Petugas mengajukan pekerjaan selesai (`completeTicket`): status berubah dari `PROSES`/`DITOLAK` menjadi `MENUNGGU_VERIFIKASI`. Helpdesk/Super Admin dengan izin `tickets.verify` dapat memverifikasi menjadi `DONE` atau menolak menjadi `DITOLAK` dengan alasan wajib. Tiket `DITOLAK` dapat diedit/dikerjakan ulang lalu diajukan verifikasi kembali.
5. Pembatalan tiket oleh Helpdesk/Super Admin mengubah status menjadi `DIBATALKAN`, menyimpan arsip `cancelledAt`/`cancelledById`/`cancelledByName`/`cancelledReason`/`cancelledFromStatus`, membatalkan assignment aktif, dan melakukan retur otomatis stok yang sudah terlanjur dikurangi. Tiket `DONE` tidak dapat dibatalkan.
6. Setiap perubahan status dan aktivitas tiket wajib tercatat di `TicketActivity` dan `AuditLog`.
7. Perubahan status harus divalidasi melalui backend.
8. Jangan mengubah enum `TicketStatus` atau menambahkan status lain tanpa persetujuan.

`AssignmentStatus` berbeda dari `TicketStatus`. Jangan mencampurkan keduanya.

Satu tiket memiliki satu petugas utama melalui penugasan Helpdesk saat tiket dibuat (`PROSES` + `DIAMBIL`) atau melalui handover yang sah. Apabila diperlukan penambahan teknisi lain pada tiket yang sudah berjalan, gunakan mekanisme terpisah dengan pencatatan aktivitas pada `TicketActivity` dan `AuditLog`.

---

# 6. FORMAT TIKET PERUSAHAAN

PENTING: FORMAT TIKET DARI AGUNG TIDAK BOLEH DIUBAH.

Nama field, urutan, dan label harus dipertahankan.

## A. LAPORAN KHUSUS

Urutan form:

1. LAYANAN (dropdown dari master Layanan bertipe `LAPORAN_KHUSUS`, dipilih sebelum pelanggan)
2. NAMA (pemilih pelanggan existing)
3. TLP
4. ALAMAT
5. MAP
6. PAKET
7. STATUS
8. DITUGASKAN KE (satu input searchable Teknisi/NOC/Helpdesk untuk Helpdesk/Super Admin; otomatis pembuat untuk Teknisi)
9. TGL
10. KETERANGAN

Setelah layanan dan pelanggan dipilih, field TLP, ALAMAT, MAP, PAKET, dan STATUS disembunyikan. Yang tersisa hanya satu field **Ditugaskan Ke**, TGL, dan KETERANGAN. Pada detail tiket, field TEKNISI/NOC/HELPDESK tetap tampil read-only dan terisi otomatis berdasarkan petugas yang ditugaskan.

Khusus layanan `Upgrade` dan `Downgrade`, form menampilkan input tambahan **PAKET TUJUAN** (wajib dipilih dari master Paket Internet; paket-paket tersebut merepresentasikan target kecepatan dalam Mbps). Paket pelanggan saat tiket dibuat disimpan sebagai snapshot paket awal (`fromPackageId`/`fromPackageName`), paket tujuan disimpan pada `toPackageId`/`toPackageName`, dan detail tiket menampilkan Paket Awal, Paket Tujuan, serta status perubahannya. Saat tiket **DONE**, paket pada data pelanggan otomatis berubah mengikuti paket tujuan (`packageId`/`packageName` pelanggan diperbarui, `packageChangedAt`/`packageChangedById` tercatat, aktivitas `PAKET_PELANGGAN_DIUBAH` dan audit `CUSTOMER_PACKAGE_CHANGED` dibuat). Perubahan paket yang sudah diterapkan tidak dapat diubah lagi melalui edit tiket.

Teknisi, NOC, dan Helpdesk pada detail tiket bersifat read-only dan terisi otomatis berdasarkan petugas yang ditugaskan/menangani tiket: petugas yang ditugaskan berperan Teknisi mengisi field Teknisi, petugas yang ditugaskan berperan NOC mengisi field NOC, dan Helpdesk pembuat/ditangani mengisi field Helpdesk. Card **Informasi Pelanggan** tampil di detail tiket untuk semua role yang berhak melihat tiket dan memuat NAMA (dapat disalin), TLP/WHATSAPP (nomor tampil dan dapat disalin + tombol konfirmasi WA), ALAMAT, MAP (memakai map pelanggan/tiket/koordinat bila tersedia), PAKET INTERNET pelanggan (nama paket + kecepatan), serta **FOTO RUMAH CUSTOMER** (foto pelanggan atau bukti Foto Rumah Customer tiket jika sudah ada; endpoint foto rumah berbasis tiket agar dapat diakses semua role yang berhak melihat tiket).

## B. INSTALASI

Urutan form:

1. LAYANAN (dropdown dari master Layanan bertipe `INSTALASI`: Instalasi Baru, Migrasi, Free)
2. NAMA — jika layanan `Migrasi`, diganti pemilih **Pelanggan Existing**
3. PAKET
4. TLP (input teks; otomatis dinormalisasi ke format `628...`)
5. NIK
6. ALAMAT
7. SALES (input teks bebas)
8. RESELLER (dropdown dari master Reseller)
9. AREA (dropdown dari master Area)
10. DITUGASKAN KE (satu input searchable Teknisi/NOC/Helpdesk untuk Helpdesk/Super Admin)
11. TGL
12. PASANG (read-only; otomatis terisi saat tiket DONE oleh teknisi)
13. KETERANGAN

Catatan:
- Khusus layanan `Instalasi Baru`, field SALES wajib diisi (form dan validasi server). Data SALES wajib tampil pada detail tiket instalasi baru, bukan kosong/`-`.
- SN MODEM pada detail tiket instalasi terisi otomatis dari SN yang dicatat pada pemakaian material modem tiket tersebut (per tiket berbeda). SN tersimpan pada catatan pemakaian material modem dan disinkronkan ke `TicketInstallation.snModem` saat material modem ditambah/diubah/dihapus; tiket lama yang material modemnya sudah memiliki SN juga langsung tampil benar pada detail.
- Khusus layanan `Migrasi`, Helpdesk dapat memilih pelanggan existing. Tiket langsung di-link ke pelanggan tersebut dan data master pelanggan tidak diubah.
- Jika pelanggan existing dipilih pada Migrasi, field data pelanggan baru (Paket, TLP, NIK, Alamat, Sales, Reseller, Area) disembunyikan karena mengikuti data pelanggan existing. Yang tersisa hanya pemilih pelanggan existing, TGL, PASANG, dan KETERANGAN.
- Jika pelanggan existing tidak dipilih, data pelanggan baru tetap dapat diisi manual.
- Saat tiket `INSTALASI` dibuat untuk pelanggan baru dan area sudah dipilih, nama pelanggan langsung diberi prefix kode area `{KODE AREA} - {NAMA}`. Saat tiket `INSTALASI` `DONE` dan pelanggan baru dibuat dari data tiket, nama pelanggan pada data pelanggan (`Customer.name`) tetap memakai prefix yang sama (`{KODE AREA} - {NAMA PELANGGAN}`). Contoh Area `STM` dan nama tiket `ANIK` → tersimpan sebagai `STM - ANIK`. Bila area tidak tersedia, nama disimpan apa adanya; bila nama sudah berawalan kode area yang sama, prefix tidak digandakan.
- Field MAP, STATUS, TEKNISI, MITRA PELAKSANA, dan SN MODEM tidak ditampilkan pada form pembuatan tiket Instalasi; penugasan memakai satu field **Ditugaskan Ke**. SN modem ditangani pada form penyelesaian teknisi. Card **Detail Instalasi** menampilkan LAYANAN, data dasar pelanggan (NAMA PELANGGAN, TLP/WHATSAPP, NIK, ALAMAT — masing-masing dengan tombol salin bila terisi), PAKET, PASANG, SN MODEM, SALES, RESELLER, AREA, TEKNISI, NOC, HELPDESK, KETERANGAN, dan MAP; card pelanggan menampilkan penanda untuk pelanggan baru yang datanya belum tersimpan sebagai master.

## C. MAINTENANCE

Urutan form:

1. KENDALA (dropdown dari master Layanan bertipe `MAINTENANCE`, dipilih sebelum pelanggan)
2. NAMA (pemilih pelanggan existing)
3. TLP (disembunyikan setelah pelanggan dipilih)
4. ALAMAT (disembunyikan setelah pelanggan dipilih)
5. DITUGASKAN KE (satu input searchable Teknisi/NOC/Helpdesk untuk Helpdesk/Super Admin)
6. TGL
7. KETERANGAN

Field TEKNISI, NOC, dan HELPDESK pada detail tiket bersifat read-only dan terisi otomatis berdasarkan petugas yang ditugaskan/menangani tiket. Card **Detail Maintenance** menampilkan KENDALA, JENIS/KATEGORI GANGGUAN, RESELLER, PAKET, TEKNISI, NOC, HELPDESK, SN MODEM LAMA/BARU, KETERANGAN, dan MAP.

Reseller pelanggan ditampilkan otomatis pada ringkasan pelanggan setelah pelanggan dipilih, dan juga ditampilkan pada detail tiket Maintenance.

Data tambahan laporan (jenis gangguan, kategori gangguan, SN modem baru/lama, MAP) **tidak ditampilkan pada form pembuatan tiket**. Data tersebut akan diisi oleh petugas pelaksana (Teknisi, Helpdesk, atau NOC) dan detail tambahannya mengikuti layanan/kendala yang dipilih.

## D. TERMINASI / PEMBUKAAN JALUR

Tiket `TERMINASI` tidak terhubung ke pelanggan individu. Tiket ini digunakan sebagai pencatatan **pembukaan jalur**.

Urutan form:

1. AKTIVITAS (input teks)
2. TIPE ODP (dropdown dari master Tipe ODP)
3. LOKASI ODP (input teks)
4. AMBIL LOKASI REALTIME (opsional; mengambil koordinat perangkat)
5. DITUGASKAN KE (satu input searchable Teknisi/NOC/Helpdesk untuk Helpdesk/Super Admin; untuk Teknisi otomatis diri sendiri)
6. TGL
7. KETERANGAN
8. TRANSAKSI PENGGUNAAN MATERIAL (bukan input teks; pilih material, gudang stock, jumlah, dan catatan)

Field TEKNISI, NOC, dan HELPDESK pada detail tiket bersifat read-only dan terisi otomatis berdasarkan petugas yang ditugaskan/menangani tiket.

Catatan:
- Tidak ada field pelanggan, NAMA ODP, atau STATUS pada form pembuatan tiket Terminasi.
- Urutan form: AKTIVITAS, TIPE ODP, LOKASI ODP, DITUGASKAN KE (Helpdesk/Super Admin), TGL, KETERANGAN.
- Field wajib ditandai `*` dan divalidasi server: **AKTIVITAS** (wajib) dan **DITUGASKAN KE** (wajib untuk Helpdesk/Super Admin). **TIPE ODP** dan **LOKASI ODP** bersifat **opsional** (tidak ditandai wajib). TGL terisi otomatis tanggal hari ini dan ditandai wajib di form; KETERANGAN opsional.
- Aktivitas disimpan pada `TicketTermination.aktivitas` dan dipakai sebagai nama tiket jika tidak ada nama pelanggan.
- Lokasi GPS tidak diminta pada form pembuatan tiket Terminasi; lokasi dapat diambil/diperbarui setelah tiket dibuat melalui Edit Tiket atau tombol GPS di detail tiket selama status belum `DONE`. GPS yang diambil saat menyelesaikan tiket juga disimpan ke `TicketTermination` (longitude/latitude/mapUrl). Setelah `DONE`, lokasi bersifat read-only.
- Penggunaan material tidak diminta pada form pembuatan tiket Terminasi; material ditambahkan setelah tiket dibuat melalui bagian **Transaksi Penggunaan Material** di halaman detail tiket. Pembuatan tiket Terminasi dengan `materialUsages` ditolak server (HTTP 400).
- Material dicatat sebagai `TicketMaterialUsage` yang terhubung ke master `InventoryItem` dan `StockLocation`. Stok belum dikurangi saat tiket dibuat; stok baru dikurangi ketika tiket berubah menjadi `DONE`.
- Pengguna yang mencatat material wajib memiliki permission `inventory.use_ticket`.

Catatan kewenangan pembuatan tiket `TERMINASI`:
- Tiket `TERMINASI` dapat dibuat oleh Helpdesk maupun secara mandiri oleh Teknisi dengan role tambahan/label `SERPO` tanpa melalui Helpdesk.
- Teknisi hanya boleh membuat tiket jenis `TERMINASI`, `INSTALASI`, dan `PEMELIHARAAN`; membuat `MAINTENANCE`/`LAPORAN KHUSUS` tetap ditolak HTTP 403.
- Pembuatan oleh Teknisi wajib menggunakan form, label, dan urutan field yang sama persis seperti di atas.
- Sistem otomatis mencatat akun teknisi pembuat pada data pembuat/pelapor (`Ticket.createdById`).
- Pembuatan mandiri oleh Teknisi langsung membuat `TicketAssignment` untuk pembuat dengan status `DIAMBIL` dan `acceptedAt` terisi, serta mengubah status tiket menjadi `PROSES` (bukan `BARU`), sehingga tiket langsung melekat ke teknisi pembuat tanpa langkah Ambil Tiket. Helpdesk tetap mendapat notifikasi in-app untuk pemantauan.
- Halaman detail Tiket `TERMINASI` tidak menampilkan card **Informasi Pelanggan** (tidak ada relasi pelanggan). Header hanya menampilkan jenis tiket dan aktivitas/jalur, card utama berjudul **Informasi Terminasi** (aktivitas/jalur, tipe ODP, lokasi ODP, teknisi, tanggal, keterangan, GPS), card **Aktivitas Pengerjaan**, dan card foto berjudul **Foto Rumah Customer**.
- Pembuatan `TERMINASI` oleh Helpdesk yang memilih petugas pada field **Ditugaskan Ke** langsung berstatus `PROSES` dengan assignment `DIAMBIL` ke petugas tersebut. Bila Helpdesk tidak memilih petugas (API lama), tiket berstatus `BARU` tanpa assignment dan tidak dapat diambil mandiri.

### Aktivitas Pengerjaan (semua jenis tiket)
- Semua jenis tiket (`LAPORAN_KHUSUS`, `INSTALASI`, `MAINTENANCE`, `TERMINASI`, `PEMELIHARAAN`) memiliki card **Aktivitas Pengerjaan** berupa timeline catatan berkala pekerjaan.
- Data disimpan pada tabel generik `TicketWorkActivity`; riwayat `TicketInstallationActivity`/`TicketTerminationActivity` lama telah dimigrasikan ke tabel ini.
- Setiap aktivitas menyimpan: keterangan (wajib, maks. 2.000 karakter), foto opsional dalam jumlah **tidak dibatasi** (setiap foto JPG/PNG/WebP maks. 10 MB; tombol tambah foto membuka dialog pilihan **Ambil Foto** dari kamera atau **Pilih dari Galeri**, galeri dapat memilih banyak foto sekaligus), pembuat, dan waktu aktivitas yang **direkam otomatis oleh server** (`createdAt`, ditampilkan dalam WIB).
- Foto aktivitas disimpan terpisah (`storage/ticket-activity/...`) dan **tidak mengurangi kuota Foto Tiket** (`TicketEvidence`).
- Aktivitas dapat ditambah dan dihapus oleh **Teknisi yang sedang bertugas** pada tiket (`TicketAssignment.status = DIAMBIL`) atau SUPER ADMIN selama tiket berstatus `PROSES` atau `DITOLAK`. Teknisi lain dan role non-Teknisi ditolak server (HTTP 403). Setelah `MENUNGGU_VERIFIKASI`/`DONE`, timeline bersifat read-only.
- **Minimal 1 Aktivitas Pengerjaan wajib ada sebelum semua jenis tiket dapat diajukan selesai**; backend menolak pengajuan (`PROSES`/`DITOLAK` → `MENUNGGU_VERIFIKASI`) dengan HTTP 409 bila belum ada aktivitas.
- Penambahan/penghapusan aktivitas tercatat di `TicketActivity` dan `AuditLog` (`TICKET_WORK_ACTIVITY_ADDED` / `TICKET_WORK_ACTIVITY_DELETED`).
- Endpoint: `POST /api/tickets/{id}/activities` (menerima field `files` untuk banyak foto), `DELETE /api/tickets/{id}/activities/{activityId}`, `GET /api/tickets/{id}/activities/{activityId}/file`, dan `GET /api/tickets/{id}/activities/{activityId}/photos/{photoId}/file`; endpoint lama `installation-activities`/`termination-activities` dipertahankan sebagai wrapper kompatibilitas.
- Setiap penambahan aktivitas juga mengirim broadcast Telegram `Aktivitas Pengerjaan` (`INFO TIKET` + timeline `AKTIVITAS` kumulatif) ke topic `TELEGRAM_TOPIC_AKTIVITAS_TEKNISI`.

## E. PEMELIHARAAN

Tiket `PEMELIHARAAN` digunakan untuk perawatan/pemeriksaan infrastruktur jaringan dan terpisah dari `MAINTENANCE` (gangguan pelanggan).

- Prefix nomor tiket: `P` (contoh `P1`).
- Field wajib divalidasi server: `lokasi`, `alamatLengkap`, `objek`, `namaObjek`, `jenisPemeliharaan`, dan `uraianPekerjaan`.
- Field opsional: `keteranganObjek`, `kondisiAwal`, `prioritas` (default `NORMAL`; pilihan `NORMAL`, `TINGGI`, `MENDESAK`), `keteranganTambahan`, koordinat GPS/`mapUrl`, material, dan `broadcastEnabled`.
- Pilihan `objek`: `ODP`, `ODC`, `POP`, `JALUR_FIBER_OPTIC`, `TIANG_DAN_AKSESORIS_JARINGAN`, `PERANGKAT_JARINGAN`, `INFRASTRUKTUR_LAINNYA`.
- Jenis pemeliharaan mengikuti master Layanan bertipe `PEMELIHARAAN` (seed: Preventive Maintenance, Corrective Maintenance, Inspeksi Infrastruktur, Perapian Jaringan, Pengecekan Perangkat).
- Master **Objek Pemeliharaan** (`MaintenanceObject`: `code`, `name`, `isActive`) dikelola melalui menu `/dashboard/maintenance-objects` dan API `/api/maintenance-objects`; hanya SUPER ADMIN yang dapat mengelola. `code` yang sudah dipakai tiket tidak dapat diubah/dihapus (nonaktifkan objek) agar riwayat tetap konsisten.
- `keteranganObjek`, `catatanHasil` (hasil pekerjaan), dan `mapUrl` tersimpan serta tampil di detail tiket; label objek custom diambil dari master `MaintenanceObject` pada detail, rekap periode, dan laporan operasional.
- Dokumentasi foto wajib **Foto Rumah Customer** (`RUMAH_CUSTOMER`) dan **Foto Pendukung** (`PENDUKUNG`) sebelum tiket dapat diajukan selesai; jumlah foto tidak dibatasi. Kategori lama lain (`BUKTI`, `SEBELUM`, `SESUDAH`) hanya dipertahankan sebagai riwayat.
- Teknisi berlabel `SERPO` dapat membuat tiket `PEMELIHARAAN`; tiket langsung `PROSES` dengan assignment `DIAMBIL` ke pembuat. Helpdesk juga dapat membuat dan menugaskan tiket ini.
- Data `PEMELIHARAAN` tampil pada dashboard, filter/daftar tiket, rekap periode, laporan operasional, export, serta notifikasi Telegram/WhatsApp.

## Format Nomor Tiket dan Periode

KEPUTUSAN FINAL: format nomor tiket berikut wajib dipakai dan tidak boleh diubah tanpa persetujuan pemilik proyek.

| Jenis Tiket | Prefix | Contoh |
|---|---|---|
| Maintenance | `M` | `M1`, `M2` |
| Laporan Khusus | `L` | `L1`, `L3` |
| Instalasi | `N` | `N1`, `N7` |
| Terminasi | `T` | `T1` |
| Pemeliharaan | `P` | `P1`, `P2` |

Ketentuan:
- Nomor urut dihitung per jenis tiket, bukan gabungan semua jenis.
- Tanpa leading zero: `M2`, `M10` (bukan `M02`).
- Nomor dibuat otomatis saat tiket diterbitkan dan berlanjut lintas periode (tidak direset per periode).
- Nomor tiket tidak boleh berubah ketika tiket diedit.
- Penomoran aman terhadap pembuatan bersamaan (retry/unique constraint).

Periode operasional:
- Dimulai tanggal 20 pukul 00:00 Asia/Jakarta.
- Berakhir tanggal 19 bulan berikutnya pukul 23:59:59.999 Asia/Jakarta.
- Nama periode memakai bulan akhir. Contoh: 20 Nov 2026–19 Des 2026 = periode Desember 2026.
- Dasar periode adalah tanggal pembuatan tiket (`createdAt`) dalam zona waktu Asia/Jakarta.
- `periodKey` disimpan dengan format `YYYY-MM` (bulan akhir periode).
- Keunikan nomor tiket menggunakan kombinasi `periodKey + ticketNumber`.

Penomoran berlanjut dan tiket menggantung:
- Nomor urut berlanjut tanpa reset pada setiap periode baru untuk setiap jenis tiket (contoh: periode sebelumnya berakhir di `M50`, tiket baru periode berikutnya dimulai dari `M51`).
- Tiket yang belum `DONE` saat periode berakhir otomatis **menggantung** di periode berikutnya: `periodKey` berpindah ke periode berjalan, sedangkan **nomor tiket tetap** (tidak dibuat nomor baru), dan status, teknisi pelaksana, material, serta data tiket tidak berubah.
- Tiket yang sudah `DONE` otomatis **ditutup buku** di periode selesainya: tidak ikut menggantung, tetap pada periode tersebut, dan terkunci atau hanya-baca. Pengecualian: role dengan permission `tickets.update_done` (default HELPDESK; SUPER ADMIN selalu berizin) dapat mengoreksi **data utama tiket** melalui Edit Tiket dan **Catatan Pekerjaan** dengan **alasan koreksi wajib**, tanpa membuka perubahan material, foto bukti, aktivitas, lokasi, assignment, handover, status, paket yang sudah diterapkan, atau hapus paksa.
- Tiket menggantung yang selesai (`DONE`) di periode baru dihitung dan ditutup buku pada periode baru tersebut.
- Setiap perpindahan tiket menggantung dicatat di `TicketActivity` (`TIKET_MENGGANTUNG`) dan `AuditLog` (`TICKET_HANGING_PERIOD`), memuat periode asal, periode tujuan, dan nomor tiket yang tetap.
- Pemeriksaan tiket menggantung berjalan otomatis tanpa cron: dipicu saat akses pertama pada periode baru melalui dashboard semua role, daftar/detail/buat/selesai tiket, perhitungan pilihan periode, laporan operasional, rekap periode, laporan penggunaan material, dan export laporan terkait.
- Proses tiket menggantung aman terhadap akses bersamaan (transaksi dengan update bersyarat dan retry `P2002`); tiket yang sudah `DONE` tidak diubah.

Catatan schema:
- `Ticket.periodKey` wajib ada dan tidak boleh diedit manual.
- Constraint lama `ticketNumber @unique` global diganti menjadi unique gabungan `[periodKey, ticketNumber]`.

## Aturan form

- Form harus berubah sesuai jenis tiket.
- Jangan mencampurkan seluruh field dari lima jenis tiket (`LAPORAN_KHUSUS`, `INSTALASI`, `MAINTENANCE`, `TERMINASI`, `PEMELIHARAAN`).
- Pertahankan label asli.
- Pertahankan urutan asli.
- Status dan tanggal harus muncul di posisi yang sesuai.
- Field tambahan untuk laporan tidak boleh merusak format utama.
- Jangan menukar LONG dan LAT.
- Jangan menghapus data historis ketika data master berubah.
- Saat membuat atau menerbitkan tiket, Helpdesk memilih satu petugas (Teknisi, NOC, atau Helpdesk) melalui field searchable **Ditugaskan Ke**; nama petugas pada tampilan tiket mengikuti penugasan/handover tersebut.

## Pelanggan dan Paket pada Tiket

- `INSTALASI`:
  - Field yang diisi: NAMA, PAKET, TLP, NIK, ALAMAT, SALES (teks), RESELLER, AREA, TGL, dan KETERANGAN.
  - `Customer` baru **tidak dibuat saat tiket diterbitkan**. Data calon pelanggan disimpan pada tiket dan `TicketInstallation` (termasuk `areaId` dan `resellerId`).
  - Saat tiket dibuat, deduplikasi berdasarkan nomor telepon yang dinormalisasi ke format `62...`: `08...`, `628...`, `+62...`, spasi, dan tanda hubung dibandingkan sebagai nomor yang sama. Jika nomor sudah ada, tiket langsung di-link ke customer existing; data master tidak diubah.
  - Saat tiket **DONE** oleh teknisi:
    - `Customer` baru dibuat dari data tiket jika belum ter-link ke customer existing.
    - Jika nomor telepon ternyata sudah terdaftar, tiket di-link ke customer existing tanpa mengubah data master.
    - Field `PASANG` otomatis diisi tanggal/jam penyelesaian.
  - PAKET wajib dipilih dari master `ServicePackage`.
  - Area/Reseller yang masih dipakai tiket Instalasi yang belum selesai tidak dapat dihapus.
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
- Kode pelanggan (`customerCode`, unik, uppercase).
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

### Import Pelanggan dari Excel

Halaman `/dashboard/customers` menyediakan import file `.xlsx` dengan kolom:
`No`, `Kode`, `Name`, `Profile`, `Reseller`, `Whatsapp`, `NIK`, `Area`, `Address`.

Aturan:
- `Kode` dibersihkan dari backtick/apostrof di depan, di-trim, dan disimpan uppercase (maksimal 60 karakter).
- Jika `Kode` kosong, sistem membuat kode unik otomatis dengan format `YYMMDDHHmmss` (tahun, bulan, tanggal, jam, menit, detik) timezone Asia/Jakarta. Contoh: `261216050412`.
- Kode otomatis dicek terhadap kode di database dan kode lain dalam file; jika bentrok, detik ditambah sampai unik.
- Kode preview dipakai ulang saat commit agar kode yang disimpan sama dengan yang ditampilkan.
- `Name` disimpan apa adanya, termasuk format `KODE AREA - NAMA`, dan tidak lagi menjadi kunci duplikat.
- `Profile` dinormalisasi lalu dicocokkan ke `ServicePackage.name`; contoh `PAKET 100 MBPS` → `100 MBPS`.
- `Reseller` wajib diisi, dicari case-insensitive; jika belum ada, dibuat otomatis dan dihubungkan ke area pada baris tersebut.
- `Whatsapp` disimpan sebagai digit `628...` setelah karakter backtick/apostrof dihapus.
- `NIK` disimpan sebagai digit.
- `Area` dicari berdasarkan `Area.code`; jika belum ada, dibuat otomatis dengan `name = code`.
- Duplikat dideteksi dari `customerCode`:
  - kode yang sudah ada di database → `SKIP`;
  - kode duplikat dengan baris lain di file → `SKIP`.
- Baris dengan nama sama tetapi kode berbeda tetap `VALID` dan menjadi pelanggan terpisah.
- Baris tanpa nama/profile/reseller/whatsapp/NIK/area/address diabaikan (termasuk sel Reseller yatim di baris footer).
- Import bersifat partial success: baris valid diimport, baris error/skip dilaporkan tanpa membatalkan baris lain.
- Batas file: `.xlsx`, maksimal 5 MB dan 2.000 baris.
- Import membutuhkan permission `customers.manage`, `areas.manage`, dan `resellers.manage`.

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

### Fee Sales paket

- Setiap `ServicePackage` memiliki `salesFee` (Rupiah per tiket instalasi `DONE`, default `0`).
- Form tambah/edit paket memiliki input **Fee Sales (Rp)**; tabel dan card mobile menampilkan nilai fee per paket.
- Migration awal mengisi `salesFee` paket lama mengikuti jadwal lama berdasarkan kecepatan: 15 Mbps = Rp35.000, 25 Mbps = Rp50.000, 40 Mbps = Rp70.000, 50 Mbps = Rp75.000, 60 Mbps = Rp80.000, 100 Mbps = Rp120.000, 200 Mbps = Rp150.000; kecepatan lain = Rp0.
- Tiket `INSTALASI` menyimpan snapshot fee pada `Ticket.salesFeeSnapshot`: diisi dari `ServicePackage.salesFee` saat tiket dibuat, diperbarui saat pengajuan/verifikasi selesai, dan **disinkronkan ulang ke seluruh tiket `INSTALASI` terkait** (berdasarkan `packageId` atau `packageName` legacy, termasuk yang sudah `DONE`) ketika `ServicePackage.salesFee` diubah. Migration sync/resync mengisi snapshot tiket lama. Karena itu perubahan fee master memengaruhi nilai laporan tiket terkait.
- Laporan operasional menghitung fee sales per tiket dari snapshot tiket (`getSalesFeeForTicket`), lalu fallback ke `servicePackage.salesFee`, lalu jadwal lama hanya untuk tiket lama tanpa snapshot. Card **Nilai Fee Sales** di laporan tetap tampilan read-only.
- Rekap per paket di laporan menampilkan **Beragam** pada kolom Fee per Tiket bila tiket dalam paket yang sama memiliki snapshot fee berbeda.

## ServiceItem / Layanan

Digunakan untuk menyimpan daftar layanan atau kendala pelanggan per jenis tiket:
- `type` — `MAINTENANCE`, `LAPORAN_KHUSUS`, `INSTALASI`, atau `TERMINASI`.
- `name` — nama layanan/kendala.
- `category` — kategori gangguan khusus layanan `MAINTENANCE`: `RENDAH`, `SEDANG`, atau `TINGGI`.
- `isActive` — hanya layanan aktif yang muncul pada dropdown formulir tiket.

Kategori gangguan ditampilkan sebagai badge berwarna pada halaman Layanan: hijau untuk Rendah, kuning untuk Sedang, dan merah untuk Tinggi. Untuk jenis layanan selain Maintenance, kategori tidak digunakan dan ditampilkan sebagai `-`.

Contoh layanan Maintenance: `LOS`, `No Internet`, `Lemot`, `Ganti Adaptor`.
Contoh layanan Laporan Khusus: `Upgrade`, `Downgrade`, `Berlangganan Kembali`, `Berhenti`, `Update Data`.
Contoh layanan Instalasi: `Instalasi Baru`, `Migrasi`, `Free`.

Halaman manajemen berada di `/dashboard/services` (menu **Layanan**). Pada formulir Maintenance, field `KENDALA` memakai dropdown dari layanan bertipe `MAINTENANCE`. Pada formulir Laporan Khusus, field `LAYANAN` memakai dropdown dari layanan bertipe `LAPORAN_KHUSUS`.

## OdpType / Tipe ODP

Digunakan khusus untuk keterangan ODP pada tiket Terminasi:
- `name` — nama tipe ODP, unik.
- `isActive` — hanya tipe ODP aktif yang muncul pada dropdown Terminasi.

Tipe ODP dipisahkan dari master Layanan karena merupakan atribut perangkat/infrastruktur, bukan jenis layanan/kendala. Halaman manajemen berada di `/dashboard/odp-types` (menu **Tipe ODP**). Pada formulir Terminasi, field `TIPE ODP` memakai dropdown dari master ini.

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

# 8. SISTEM PENUGASAN TIKET DAN ATURAN TIKET

## A. Sistem penugasan tiket oleh Helpdesk

Seluruh mekanisme pelaksanaan tiket menggunakan konsep **penugasan tiket oleh Helpdesk**:

1. Saat membuat tiket, Helpdesk memilih **satu petugas** (Teknisi, NOC, atau Helpdesk) melalui satu field searchable **Ditugaskan ke** (bukan input terpisah Teknisi/NOC).
2. Backend memvalidasi bahwa petugas yang dipilih aktif dan berrole `TEKNISI`, `NOC`, atau `HELPDESK`. Pilihan role lain ditolak `400`.
3. Tiket yang dibuat dengan petugas terpilih langsung berstatus `PROSES` dan memiliki `TicketAssignment` status `DIAMBIL`, `assignedById` Helpdesk pembuat, serta `acceptedAt` terisi.
4. Bila API/service membuat tiket tanpa `assigneeId` (kompatibilitas lama), tiket berstatus `BARU` tanpa assignment, tetapi **tidak dapat diambil mandiri**.
5. Tiket tidak lagi bebas diambil oleh Teknisi, NOC, maupun Helpdesk. Endpoint `/take` dan `takeTicket` selalu ditolak HTTP 403.
6. Petugas penerima melihat tiket di **Tiket Saya** dan langsung dapat mengerjakannya tanpa langkah Ambil Tiket.
7. Jika NOC yang ditugaskan, field `NOC` pada detail Maintenance/Laporan Khusus ikut terisi nama NOC tersebut.
8. Sistem mencatat nama petugas (`TicketAssignment.technicianId`), pemberi tugas (`assignedById`), waktu penugasan (`acceptedAt`), serta riwayat pada `TicketActivity` dan `AuditLog`, dan mengirim notifikasi in-app kepada petugas penerima.
9. Penambahan teknisi lain saat tiket `PROSES` tetap melalui fitur Tambah Teknisi; bila dipakai pada tiket `BARU`, tiket langsung menjadi `PROSES` dengan assignment `DIAMBIL`.
10. Helpdesk dan manajemen (`DIREKTUR OPERASIONAL`, `DIREKTUR KEUANGAN`, `SUPER ADMIN`) dapat melihat nama petugas yang ditugaskan serta memantau progres dan penyelesaian pekerjaan.

## B. Penugasan manual oleh Helpdesk

- Helpdesk dapat dan diwajibkan memilih petugas pada form pembuatan tiket melalui satu input searchable **Ditugaskan ke**.
- Pilihan petugas hanya Teknisi, NOC, atau Helpdesk aktif; Helpdesk dapat memilih dirinya sendiri maupun Helpdesk lain sebagai assignee awal.
- Penugasan awal hanya satu petugas (satu input), bukan input terpisah untuk Teknisi dan NOC.
- Perubahan/pemindahan penugasan setelah tiket berjalan dilakukan melalui handover atau penambahan teknisi sesuai aturan role.

## C. Aturan penugasan dan pengambilan tiket

- Tidak ada data shift, jadwal shift, validasi shift, maupun pembatasan jam kerja.
- Tiket tidak lagi dapat diambil mandiri oleh Teknisi, NOC, ataupun Helpdesk.
- Penugasan berasal dari Helpdesk saat membuat tiket, fitur Tambah Teknisi pada tiket yang belum selesai, atau handover yang sah.
- Setiap tiket aktif memiliki satu petugas utama (`TicketAssignment.status = DIAMBIL`); penambahan teknisi lain tetap dimungkinkan melalui mekanisme terpisah dengan pencatatan `TicketActivity` dan `AuditLog`.
- **Pencegahan konflik penugasan:** perubahan status/penugasan menggunakan transaksi database dan row lock agar tidak terjadi penugasan ganda yang tidak konsisten.
- **Pemisahan pembuat dan pelaksana:** Data pembuat/pelapor tiket (`Ticket.createdById`) dan petugas pelaksana (`TicketAssignment.technicianId`) dicatat secara terpisah.

## D. Pembuatan tiket TERMINASI, INSTALASI, dan PEMELIHARAAN oleh teknisi

Teknisi berlabel `SERPO` (role tambahan pada role utama `TEKNISI`) diperbolehkan membuat dan menerbitkan tiket `TERMINASI`, `INSTALASI`, dan `PEMELIHARAAN` secara mandiri:

1. Role `TEKNISI` dengan role tambahan `SERPO` dapat membuat tiket jenis `TERMINASI`, `INSTALASI`, dan `PEMELIHARAAN`; seluruh Teknisi yang sedang bertugas memiliki card/kewajiban **Aktivitas Pengerjaan** pada semua jenis tiket yang ditanganinya.
2. Teknisi **tidak** otomatis mendapatkan hak membuat tiket jenis lain (`LAPORAN KHUSUS` atau `MAINTENANCE`); permintaan tersebut ditolak HTTP 403.
3. Format formulir `TERMINASI` tetap mengikuti urutan field yang sudah ditetapkan pada Bagian 6.D: `AKTIVITAS`, `TIPE ODP`, `LOKASI ODP`, `AMBIL LOKASI REALTIME`, `TEKNISI`, `TGL`, `KETERANGAN`, dan transaksi penggunaan material dari inventaris.
4. Akun teknisi pembuat dicatat sebagai pembuat/pelapor (`Ticket.createdById`).
5. Tiket yang dibuat Teknisi langsung berstatus `PROSES` dan memiliki `TicketAssignment` atas nama pembuat dengan status `DIAMBIL` (tanpa langkah Ambil Tiket), sehingga langsung melekat ke teknisi pembuat dan tampil di **Tiket Saya**.
6. Tiket yang dibuat teknisi tetap terlihat oleh Helpdesk dan manajemen untuk pemantauan, dan Helpdesk menerima notifikasi in-app.
7. Semua aktivitas pembuatan dan pengelolaan tiket tercatat di `TicketActivity` dan `AuditLog` (`TIKET_DIBUAT` dengan status tujuan `PROSES`; tidak ada aktivitas `TIKET_DIAMBIL`).
8. Backend/API wajib memvalidasi role dan jenis tiket; permintaan pembuatan tiket selain `TERMINASI`/`INSTALASI`/`PEMELIHARAAN` oleh Teknisi wajib ditolak dengan HTTP 403.

## E. Struktur pelaksanaan teknisi (TicketAssignment)

Gunakan `TicketAssignment` sesuai schema database tanpa mengubah struktur tabel atau enum tanpa persetujuan.

Satu tiket memiliki satu petugas pelaksana utama dari penugasan Helpdesk saat pembuatan tiket (`PROSES` + `DIAMBIL`) atau dari handover, dan dapat menampung teknisi lain apabila menggunakan mekanisme penambahan teknisi terpisah.

Informasi pada `TicketAssignment`:
- Tiket (`ticketId`).
- Teknisi (`technicianId`).
- Pemberi tugas awal (`assignedById`, berisi Helpdesk pembuat, atau `null` untuk penugasan otomatis pembuat tiket oleh Teknisi).
- Status (`status` dari enum `AssignmentStatus`).
- Waktu tercatat (`assignedAt`).
- Waktu diambil (`acceptedAt`).
- Waktu selesai (`completedAt`).
- Catatan (`notes`).

Status pada enum `AssignmentStatus` di database:
- `DIAMBIL`: status penugasan aktif petugas (dibuat saat Helpdesk menugaskan petugas pada create, saat Tambah Teknisi/BARU diaktifkan, atau saat handover). `assignedById` berisi Helpdesk pemberi tugas atau `null` untuk penugasan otomatis pembuat tiket oleh Teknisi.
- `SELESAI`: status ketika pelaksanaan teknisi pada tiket selesai (`DONE`).
- `DIBATALKAN`: status bila keikutsertaan teknisi pada tiket dibatalkan (termasuk petugas asal saat handover).
- `DITUGASKAN`: nilai enum warisan untuk penugasan tertunda; alur baru langsung memakai `DIAMBIL`.

`AssignmentStatus` tidak menggantikan status utama tiket (`TicketStatus`).

## E1. Handover Ticket (Serah Terima Tiket)

- Fitur serah terima tiket antarpetugas tersedia saat tiket berstatus `PROSES` atau `DITOLAK`, termasuk untuk pergantian shift.
- Hanya petugas dengan role `TEKNISI`, `NOC`, atau `HELPDESK` yang sedang aktif menangani tiket (`TicketAssignment.status = DIAMBIL`) yang dapat melakukan handover.
- Petugas tujuan wajib aktif dan memiliki izin `tickets.take`:
  - Dari **Teknisi**: tujuan hanya petugas berrole `TEKNISI` (handover antar teknisi).
  - Dari **NOC**: tujuan hanya petugas berrole `TEKNISI`.
  - Dari **Helpdesk**: tujuan boleh petugas berrole `HELPDESK` (Helpdesk lain) atau `TEKNISI`.
  - Petugas di luar ketentuan tersebut tidak ditampilkan pada pilihan tujuan dan ditolak backend (`400`).
- Saat handover: penugasan aktif petugas asal dibatalkan (`DIBATALKAN`), petugas tujuan mendapat/mengaktifkan penugasan `DIAMBIL`, status tiket tetap `PROSES`. Teknisi pelaksana lain yang sudah ditambahkan tetap aktif menangani tiket.
- Satu tiket dapat dieksekusi lebih dari satu teknisi melalui fitur Tambah Teknisi (penugasan `DIAMBIL` saat tiket `PROSES`), namun satu petugas tidak dapat memiliki penugasan aktif ganda dan handover memindahkan penugasan petugas asal ke petugas tujuan.
- Riwayat seluruh teknisi yang pernah menangani tiket tetap tersimpan pada `TicketAssignment` dan `TicketActivity`; riwayat handover sebelumnya tidak dihapus.
- Catatan serah terima bersifat opsional (maksimal 500 karakter) dan ditampilkan pada kartu **Status & Pelaksana**, tanpa menampilkan tanggal atau waktu serah terima pada riwayat penugasan.
- Tiket yang pernah mengalami handover berhasil menampilkan badge `HANDOVER` pada daftar tiket dan Detail Tiket.
- Setiap handover wajib tercatat di `TicketActivity` (`SERAH_TERIMA_TIKET`) dan `AuditLog` (`TICKET_HANDED_OVER`) serta mengirim notifikasi kepada petugas tujuan dan Helpdesk. Supervisor (`KEPALA TEKNISI`) dan Helpdesk dapat memantau riwayat handover melalui Detail Tiket dan Aktivitas Tiket.
- Setelah handover, Teknisi asal tetap dapat melihat tiket tersebut di daftar **Tiket Saya** dan membuka detailnya (read-only), namun hak kerjanya (edit, material, selesaikan, tambah teknisi, handover, hapus bukti) berpindah sepenuhnya kepada petugas tujuan dan ditolak di API/service. Helpdesk yang melakukan handover tidak lagi menjadi pelaksana aktif tiket tersebut dan tetap dapat memantau/mengelola tiket sesuai permission role Helpdesk.

## F. Edit tiket dan koreksi tiket DONE

- Setiap baris tabel dan kartu tiket pada daftar tiket wajib memiliki ikon pensil (Koreksi/Edit) bagi pengguna yang berhak.
- Ikon membuka halaman edit yang menampilkan data aktual dari database.
- Hak edit mengikuti permission `tickets.update` dan divalidasi di backend.
- Teknisi hanya boleh mengedit tiket yang menjadi tanggung jawabnya dan belum `DONE`.
- Tiket `DONE` (tutup buku) hanya dapat dikoreksi oleh role dengan permission `tickets.update_done` (default: `HELPDESK`; `SUPER ADMIN` selalu berizin). Teknisi, NOC, dan role tanpa permission tersebut tetap ditolak HTTP 409.
- Koreksi tiket `DONE` wajib menyertakan **Alasan Koreksi**; tanpa alasan ditolak HTTP 400.
- Yang dapat dikoreksi pada tiket `DONE`: field data utama pada form Edit Tiket dan **Catatan Pekerjaan** (`generalNotes`). Material/stok, foto bukti, aktivitas, penugasan, handover, status, lokasi, paket yang sudah diterapkan, dan hapus paksa tetap terkunci.
- Koreksi nama/identitas pelanggan pada tiket Instalasi `DONE` **tidak** mengubah data master `Customer` secara otomatis.
- Nomor tiket, jenis tiket, status, `periodKey`, dan pembuat tiket tidak boleh diedit.
- Setiap perubahan tiket belum `DONE` tercatat di `TicketActivity` (`TIKET_DIPERBARUI`) dan `AuditLog` (`TICKET_UPDATED`), termasuk data lama dan data baru.
- Setiap koreksi tiket `DONE` tercatat di `TicketActivity` (`TIKET_DIKOREKSI_SETELAH_DONE`) dan `AuditLog` (`TICKET_CORRECTED_AFTER_DONE` / `TICKET_NOTES_CORRECTED_AFTER_DONE`) berisi alasan koreksi, daftar field berubah, dan snapshot lama/baru.

---

# 9. INVENTORY DAN MATERIAL

Inventory terdiri dari:

- InventoryCategory
- MaterialUnit
- InventoryItem
- StockLocation
- InventoryBalance
- InventoryTransaction
- TicketMaterialUsage

## Aturan inventory

- Stok dicatat berdasarkan barang dan gudang.
- Satu barang dapat memiliki stok di beberapa gudang.
- Setiap perubahan stok harus tercatat.
- Jangan mengubah stok secara langsung tanpa membuat riwayat transaksi.
- Stok tidak boleh menjadi negatif.
- Gunakan Decimal sesuai schema untuk kuantitas.
- Satuan material dikelola di master `MaterialUnit` (contoh: PCS, METER, ROLL, UNIT).
- Form material wajib memilih satuan dari master `MaterialUnit` yang aktif.
- Kategori material memiliki `code` unik yang menjadi awalan kode material otomatis (`InventoryCategory.code`).
- Kategori material bawaan: FO (Kabel Fiber Optic), FOC (Konektor & Patchcord), SPL (Splitter & Distribusi), BOX (Box & Terminasi), JNT (Joint Closure), ONU (Modem / ONU), AP (Access Point), SFP (Transceiver Optik), LAN (Material LAN), PWR (Power Supply), INS (Aksesoris Instalasi), SUP (Material Pendukung).
- Master material (`InventoryItem`) menyimpan kode material otomatis berdasarkan kode kategori (format `KODE-0001`), nama material, merek/tipe, satuan, minimum (safety) stok, serial number opsional, dan deskripsi.
- Perubahan kategori atau kode kategori memperbarui prefix kode material terkait; riwayat penugasan/transaksi tetap mengacu pada ID material.
- Minimum (safety) stok pada master material menjadi nilai safety stock default saldo gudang saat stok awal dibuat dan disinkronkan saat minimum stok material diubah.
- Header halaman **Data Material & Stok** (`/dashboard/inventory`) memiliki tombol **Download Material** (menggantikan tombol Mutasi Stok di header) yang mengunduh file Excel `.xlsx` berisi daftar material dan stok sesuai filter aktif (pencarian, kategori, gudang, status). Mutasi stok tetap tersedia melalui submenu **Mutasi & Riwayat** dan aksi baris material. Download dicatat di `AuditLog` (`INVENTORY_MATERIAL_EXPORTED`).

## Istilah UI

- `StockLocation` ditampilkan sebagai **Gudang Stock**.
- `MaterialUnit` ditampilkan sebagai **Satuan Material**.

Contoh gudang:
- Kantor.
- MGR — Made Great (Kantor), gudang stock awal yang disiapkan seed.
- Server.
- Gudang Mitra.
- Teknisi.

Gudang stock awal seed: `MGR` — `Made Great`, jenis `KANTOR`.

## Pengurangan stok otomatis

KEPUTUSAN FINAL:

Stok otomatis berkurang ketika tiket berubah menjadi DONE.

Bukan ketika material baru dicatat.

### Alur pemakaian material

1. Pengguna membuka tiket.
2. Pengguna memilih material.
3. Pengguna memilih gudang sumber stok.
4. Pengguna mengisi kuantitas.
5. Sistem menyimpan pemakaian pada TicketMaterialUsage.
   - Untuk material berkategori/nama **Modem**, SN wajib diisi sejumlah unit. Setiap kolom SN Modem menerima input manual maupun pemindaian barcode lewat kamera (tombol ikon barcode); hasil scan otomatis mengisi kolom SN yang dipilih.
6. Khusus pembuatan tiket TERMINASI, form hanya memuat data utama tiket. Lokasi GPS dan penggunaan material **tidak diminta saat membuat tiket**; keduanya dilengkapi setelah tiket dibuat melalui halaman detail tiket (GPS juga dapat diubah melalui Edit Tiket) selama tiket belum diselesaikan (`DONE`). Setelah `DONE`, lokasi dan material read-only.
7. Tiket belum mengurangi stok selama masih BARU atau PROSES.
8. Ketika tiket diselesaikan, backend memeriksa stok.
9. Jika stok mencukupi, saldo stok dikurangi.
10. InventoryTransaction dibuat dengan jenis PEMAKAIAN_TIKET.
11. Status tiket berubah menjadi DONE.

### Alur pengembalian material

Material yang dibawa kembali ke gudang kantor dari sebuah tiket — misalnya modem lama hasil pergantian — dicatat melalui tombol **Kembalikan Material** pada bagian material di detail tiket (semua jenis tiket, dengan izin pencatatan material yang sama seperti pemakaian material):

1. Pengguna memilih material yang dikembalikan, gudang kantor tujuan, dan jumlahnya. Bila material terkait pemakaian tertentu pada tiket, pemakaian tersebut dapat dipilih sebagai kaitan (`sourceUsageId`).
2. Untuk modem, SN wajib diisi sejumlah unit dan disimpan sebagai daftar SN pada `TicketMaterialReturn.serialNumbers`; keterangan kondisi barang disimpan pada `conditionNotes`.
3. Sistem menyimpan catatan pada `TicketMaterialReturn`, menaikkan saldo stok gudang tujuan, dan membuat `InventoryTransaction` bertipe `STOK_MASUK` yang terhubung ke tiket dan catatan pengembalian. Pengembalian langsung tercatat masuk gudang (`processedAt`/`processedById` terisi) dan tampil pada daftar **Pengembalian Material** di detail tiket.
4. Pengembalian dapat dibatalkan oleh pengguna yang berhak mencatat material: saldo gudang tujuan dikurangi kembali melalui transaksi `PENYESUAIAN_KELUAR`, catatan pengembalian dihapus, dan pembatalan tercatat pada aktivitas serta audit log. Riwayat transaksi stok lama tidak dihapus.

### Kewajiban material sebelum DONE

- Teknisi tidak boleh mengubah status tiket menjadi `DONE` sebelum:
  - mengisi minimal satu pemakaian material pada `TicketMaterialUsage`, atau
  - memberikan konfirmasi eksplisit bahwa pekerjaan tidak menggunakan material.
- Jika menggunakan material, teknisi wajib memilih material, gudang sumber stok, dan jumlah pemakaian.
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

# 9A. FOTO TIKET / FOTO BUKTI

- Setiap tiket dapat memiliki **jumlah foto tidak dibatasi** (total seluruh kategori); backend tidak menerapkan batas jumlah foto.
- Foto diambil dari halaman detail tiket melalui kamera langsung (berframe, jam, koordinat, dan nomor tiket), galeri, atau file. Unggahan galeri/file tidak diberi frame/watermark oleh server.
- Kategori foto:
  - **Semua jenis tiket wajib memiliki Foto Rumah Customer** (`RUMAH_CUSTOMER`) **dan Foto Pendukung** (`PENDUKUNG`) sebelum tiket dapat diajukan selesai (`PROSES`/`DITOLAK` → `MENUNGGU_VERIFIKASI`); backend menolak pengajuan dengan HTTP 409 bila salah satunya belum ada.
  - Upload foto baru diizinkan untuk kategori `RUMAH_CUSTOMER` (wajib) dan `PENDUKUNG` (wajib); keduanya harus ada sebelum pengajuan selesai. Kategori lama lain (`BUKTI`, `SEBELUM`, `SESUDAH`) hanya dipertahankan untuk menampilkan riwayat foto lama dan tidak dapat dipilih untuk upload baru.
- Upload foto tiket mendukung kamera langsung, pilih file, dan galeri; foto NOC juga mendukung kamera langsung dengan watermark logo Permata, waktu WIB, dan koordinat GPS.
- **Foto Rumah Customer** disimpan ke data pelanggan (`Customer.housePhotoPath`, `housePhotoMimeType`, `housePhotoUpdatedAt`) bersamaan dengan `longitude`, `latitude`, dan `mapUrl` dari koordinat foto bila tiket terhubung ke `Customer`. Untuk tiket tanpa relasi pelanggan (mis. `PEMELIHARAAN`/`TERMINASI` tanpa `customerId`), foto tetap tersimpan sebagai `TicketEvidence` tiket. Untuk `INSTALASI` Baru (pelanggan baru dibuat saat tiket `DONE`), data foto dan koordinat tersebut disalin ke pelanggan yang baru dibuat.
- Foto Rumah Customer dapat dilihat pada **Detail Pelanggan** melalui endpoint file terautentikasi. Jika foto tersebut dihapus dari tiket, data pelanggan memakai foto rumah terbaru lain pada tiket yang sama atau dikosongkan agar tidak menunjuk file yang sudah terhapus.
- Foto Rumah Customer tetap tercatat pada `TicketEvidence` dengan `category`, `latitude`, `longitude`, `mapUrl`, dan terhubung ke `TicketActivity` serta `AuditLog`.

---

# 10. NOTIFIKASI

Gunakan tabel Notification.

## Notifikasi tiket baru

Ketika tiket baru diterbitkan (status `BARU`):
- Semua teknisi aktif (`role = TEKNISI`, `isActive = true`) mendapatkan notifikasi in-app.
- Notifikasi memuat informasi tiket.
- Teknisi dapat membuka detail tiket dari notifikasi untuk meninjau tiket yang ditugaskan.
- Petugas (Teknisi/NOC/Helpdesk) yang ditugaskan oleh Helpdesk saat tiket dibuat menerima notifikasi in-app `Ditugaskan ke Tiket`.
- Semua tiket yang dibuat mandiri oleh Teknisi (`TERMINASI`/`INSTALASI`/`PEMELIHARAAN`) mengirim notifikasi in-app ke Helpdesk (`Tiket Terminasi Dibuat` / `Tiket Instalasi Dibuat` / `Tiket Pemeliharaan Dibuat`) agar dapat memantau tiket tersebut.

## Notifikasi verifikasi, pembatalan, dan tiket terlambat

- Pengajuan selesai (`MENUNGGU_VERIFIKASI`) memberi notifikasi ke Helpdesk/Super Admin; verifikasi (`DONE`) memberi notifikasi ke petugas terkait; penolakan verifikasi (`DITOLAK`) mengirim alasan penolakan ke Teknisi yang ditugaskan.
- Pembatalan tiket (`DIBATALKAN`) memberi notifikasi ke petugas yang ditugaskan.
- Pemeriksaan tiket terlambat mengirim notifikasi in-app + Web Push ke HELPDESK dan SUPER ADMIN untuk tiket `BARU`/`PROSES`/`DITOLAK` yang melewati ambang perhatian. Pemeriksaan dipicu otomatis saat dashboard dibuka, dibatasi maksimal sekali per 5 menit, dan deduplikasi per tiket + jenis keterlambatan.
- Notifikasi penting juga dikirim sebagai Web Push melalui `PushSubscription` (VAPID key server-side, service worker `/sw.js`), dengan pengaturan aktif/nonaktif di halaman Profil. Kegagalan Web Push tidak menggagalkan aksi utama.
- Event Web Push dari aksi transaksional diantrikan selama transaksi database dan baru dikirim setelah transaksi commit agar tidak ada push hantu saat rollback.
- Pengiriman push melakukan retry terbatas untuk kegagalan sementara (5xx/429/jaringan), menghapus subscription kedaluwarsa (404/410), dan service worker menangani `pushsubscriptionchange` untuk mendaftarkan ulang subscription. Kartu Profil hanya menampilkan status aktif bila server benar-benar menyimpan endpoint perangkat dan kunci VAPID masih cocok; perubahan kunci VAPID membuat subscription lama dibuat ulang.
- Deduplikasi notifikasi tiket tidak hanya memakai `title`; pengajuan verifikasi ulang setelah `DITOLAK` dan handover berulang tetap mengirim notifikasi baru.
- Push NOC mengarah ke detail kegiatan `/dashboard/noc-form/{activityId}`.
- Saat logout, subscription push perangkat tersebut dilepas dari server dan browser agar notifikasi akun lama tidak tetap masuk di perangkat bersama.
- Presence online: login mengisi `lastLoginAt`, heartbeat setiap 30 detik memperbarui sesi `UserPresenceSession` per perangkat/browser (`clientId`) beserta `lastSeenAt`/`activePath`/`isOnline`, dan logout hanya melepas sesi perangkat tersebut; pengguna tetap ONLINE selama masih ada perangkat lain yang aktif dan dianggap offline bila heartbeat terakhir semua sesi > 90 detik. Status online ditampilkan pada widget pengguna online tanpa membocorkan email/password/session.

## Notifikasi penugasan tiket dan progres

Ketika tiket ditugaskan kepada petugas saat dibuat (`Langsung PROSES`):
- Petugas penerima mendapatkan notifikasi in-app `Ditugaskan ke Tiket`.
- Tiket langsung tampil di **Tiket Saya** petugas penerima.

Ketika tiket mengalami penambahan teknisi tambahan, handover, atau perubahan progres:
- Helpdesk mendapatkan notifikasi sesuai kebutuhan.
- Petugas terkait mendapatkan notifikasi sesuai kebutuhan.

## Notifikasi selesai

Ketika tiket DONE:
- Helpdesk mendapatkan notifikasi.
- Pihak terkait mendapatkan notifikasi.

## Ketentuan

- Notifikasi disimpan per pengguna.
- Tersedia status dibaca dan belum dibaca.
- Hindari notifikasi ganda.
- User hanya dapat mengelola notifikasi miliknya kecuali memiliki permission khusus.

- **Opsi Gunakan Broadcast**: Form pembuatan tiket `MAINTENANCE`, `INSTALASI`, dan `LAPORAN_KHUSUS` memiliki checkbox **Gunakan Broadcast** (default tercentang; tidak tampil pada form edit maupun tiket `TERMINASI`). Nilai disimpan pada `Ticket.broadcastEnabled` (default `true`; tiket lama bernilai `true`). Jika `false`, notifikasi Telegram event **Tiket Baru** tetap dikirim, tetapi broadcast WhatsApp untuk event tersebut tidak dikirim; notifikasi in-app seperti penugasan/Helpdesk tetap dibuat. Keputusan dicatat di `AuditLog` (`TICKET_CREATED` memuat `broadcastEnabled`) dan ditampilkan di detail tiket.

Broadcast keluar berjalan melalui service lokal `ops-notifier` (`POST /send`; klien mendeteksi mode dari `GET /status`) dengan template pesan terpisah per channel dan routing `channel` eksplisit (`"telegram"` / `"whatsapp"` / `"both"`):
- **Mode Telegram** (`status: telegram_only`): semua event tiket dikirim dengan `channel:"telegram"` memakai template `buildTicketTelegramMessage` yang kelengkapannya setara template WhatsApp (field khusus per jenis tiket, keterangan pembuat, teknisi, pembuat, waktu aksi WIB, status, detail aksi). Event yang dikirim: **Tiket Baru, Tiket Diambil, Serah Terima Tiket, Pengajuan Verifikasi Tiket, Tiket Diverifikasi, Verifikasi Tiket Ditolak, Tiket Selesai, Tiket Dipending, Tiket Dilanjutkan, Tiket Dibatalkan, Aktivitas Pengerjaan, dan Tiket Dihapus**. Semua event yang tiketnya masih ada menyertakan tombol inline **Lihat Tiket** ke `${APP_BASE_URL}/dashboard/tickets/{ticketId}`; event **Tiket Dihapus** tidak memiliki tombol. Routing topic opsional: `TELEGRAM_TOPIC_TIKET_BARU` (Tiket Baru), `TELEGRAM_TOPIC_AKTIVITAS_TEKNISI` (aksi teknisi, verifikasi, dan Aktivitas Pengerjaan), `TELEGRAM_TOPIC_AUDIT_HAPUS` (Tiket Dibatalkan dan Tiket Dihapus); jika kosong dikirim ke chat utama.
  - **Aktivitas Pengerjaan**: setiap penambahan aktivitas mengirim pesan Telegram baru berformat `INFO TIKET` (Tiket, Jenis, Pelanggan, Status, Teknisi) + `AKTIVITAS` berisi seluruh timeline aktivitas tiket sampai saat itu dalam format `HH:mm - keterangan aktivitas` (WIB), dengan tombol **Lihat Tiket**. Penghapusan aktivitas tidak di-broadcast.
  - **Tiket Dibatalkan** dan **Tiket Dihapus** memuat data lengkap tiket (detail jenis tiket, keterangan pembuat, teknisi terakhir, status, aksi, alasan pembatalan, material dikembalikan, waktu WIB).
- **Mode WhatsApp** (`status: connected`/`connecting`/`needs_qr`/`logged_out`):
  - **Tiket Baru** dikirim sebagai **dua request terpisah**: (1) `channel:"telegram"` dengan template `buildTicketTelegramMessage` + `threadId` + tombol Lihat Tiket; (2) `channel:"whatsapp"` dengan template `buildTicketWhatsAppMessage` **per jenis tiket** (Maintenance, Instalasi, Laporan Khusus, Terminasi, Pemeliharaan), memakai formatting WhatsApp (`*tebal*`, `_miring_`), memuat informasi tiket yang relevan (pelanggan, kategori tiket, kategori layanan/kendala, kategori gangguan khusus Maintenance, paket/paket tujuan, sales khusus Instalasi, aktivitas/jalur & ODP khusus Terminasi, detail khusus Pemeliharaan, **keterangan/catatan tiket dari pembuat** untuk semua jenis tiket, teknisi, pembuat, waktu pembuatan WIB, status) serta **Link Tiket** ke detail tiket, tanpa `threadId`/`button`. Bila `broadcastEnabled` tiket `false`, hanya request Telegram yang dikirim (WhatsApp dilewati). Perubahan tiket lain (termasuk event verifikasi, cancel, hapus, dan Aktivitas Pengerjaan) tetap hanya dikirim ke Telegram.
  - Kegagalan salah satu channel dicatat ke console dan tidak menggagalkan channel lain maupun aksi tiket utama. Tidak ada lagi asumsi mode WhatsApp hanya mengirim satu request/mirror Tiket Baru.

Aksi lain (edit tiket, catatan, material, foto bukti, koreksi catatan) tetap tercatat di riwayat aktivitas tiket dan audit log tanpa broadcast agar chat tidak menumpuk. Konfigurasi server-side: `OPS_NOTIFIER_URL`, `OPS_NOTIFIER_API_TOKEN`, `OPS_NOTIFIER_SEND_TIMEOUT_MS` (nama lama `WA_NOTIFIER_*` tetap didukung sebagai fallback); token tidak boleh memakai prefix `NEXT_PUBLIC_`, dan kegagalan pengiriman tidak boleh menggagalkan aksi tiket utama. Klien menangani kontrak `docs/API.md` v1.4 termasuk routing `channel` eksplisit, error `telegram_disabled` (HTTP 503 fallback `disabled`), multi-target WhatsApp `results[]`, HTTP `207 partial`, `whatsapp_disconnected`, `invalid_request`, dan field `telegram` mirror untuk channel `both`.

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

## Fee Sales pada Laporan Operasional

- Fee sales tiket instalasi diambil dari snapshot `Ticket.salesFeeSnapshot` yang disimpan saat tiket dibuat dan diperbarui saat tiket diajukan/diverifikasi selesai.
- Perubahan `ServicePackage.salesFee` juga menyinkronkan `salesFeeSnapshot` semua tiket `INSTALASI` terkait, termasuk tiket `DONE`, sehingga nilai laporan historis mengikuti fee master terbaru.
- Total Fee Sales, Rekap per Sales, Rekap per Paket, dan Total Fee pada laporan memakai nilai snapshot tersebut.
- Card **Nilai Fee Sales** tetap read-only seperti sebelumnya.
- Sumber pengaturan nilai fee berada di menu **Layanan & Jaringan → Paket Internet** (`/dashboard/packages`).

## Laporan Penggunaan Material

Laporan penggunaan material dibuat otomatis dari database, bukan upload file.

Sumber data:
- `TicketMaterialUsage`
- `Ticket`
- `TicketAssignment`
- `InventoryItem`
- `InventoryCategory`
- `StockLocation`

Aturan:
- Periode mengikuti periode operasional (tanggal 20 s.d. 19 bulan berikutnya).
- Filter periode memakai `Ticket.periodKey`.
- Menampilkan material yang dipakai pada tiket, termasuk status sudah/belum dikurangi stok.
- Ringkasan laporan: **Pemakaian Material** (jumlah baris pemakaian), **Tiket dengan Material** (tiket unik terkait), **Jenis Material** (material unik per sumber Gudang Kantor/Reseller; material sama dari dua sumber dihitung terpisah), dan **Gudang Terlibat** (gudang asal unik).
- Bisa difilter berdasarkan periode operasional, jenis tiket, dan pencarian.
- Export Excel menggunakan `ExcelJS`.
- Permission:
  - `reports.material.view`
  - `reports.material.export`
- Menu berada di `/dashboard/reports/material-usage`.
- Dashboard Direktur Keuangan menampilkan ringkasan material dan flow material terbaru.
- Tidak ada upload file pada tahap ini.

---

# 12A. MENU OMSET

Keputusan pemilik proyek: omset dihitung dari **file Excel export billing berisi pelanggan yang sudah membayar** pada periode tersebut, bukan dari pencatatan pembayaran di PermataOps.

- Upload dilakukan per periode operasional (`periodKey`), satu import aktif per periode. Upload ulang untuk periode yang sama **menggantikan** batch sebelumnya dan wajib tercatat di `AuditLog` (`REVENUE_PERIOD_REPLACED`, termasuk total lama).
- Kolom file wajib: `Name`, `Reseller`, `Harga Jual`. Kolom lain yang dipakai bila ada: `Username`, `Paket`, `Area`, `NIK`, `Address`, `No`.
- Kode area (`RevenueEntry.areaCode`) diambil berurutan dari: kolom area pada file (header `Area`/`Kode Area`/`Area Code`/`Wilayah`/`Kode Wilayah`/`Rayon`/`Region`), lalu prefix nama pelanggan billing (`<KODE> - <Nama>`, mis. `RAM - JIJAH` → `RAM`; export billing nyata sering mengosongkan kolom Area sehingga kode hanya ada di prefix ini), lalu area master pelanggan berdasarkan nama. Baris tanpa ketiganya tampil sebagai "Tanpa Data" pada rekap per area.
- Baris total/footer dari billing (kolom No berisi teks seperti `No`/`Total` dengan nama kosong) **dibuang otomatis** dan tidak pernah dihitung sebagai pelanggan.
- Username duplikat dalam satu file **tetap dihitung** (bisa jadi pelanggan memiliki 2 layanan) tetapi ditandai (`isDuplicateUsername`) dan dilaporkan sebagai peringatan.
- Baris dengan nama kosong **tetap dihitung** bila Username terisi (username dipakai sebagai fallback nama snapshot); baris hanya menjadi error bila nama dan username sama-sama kosong, reseller kosong, atau Harga Jual tidak valid/≤ 0.
- Reseller **disesuaikan ke master Reseller** (menu Reseller): nama di file yang cocok secara ternormalisasi (kapital/spasi diabaikan) ditulis persis seperti nama master dan ter-link ke `resellerId`-nya. Nama yang tidak ada di master (mis. alias `DIKI`/`ULUM` di file) dicari lewat master pelanggan berdasarkan nama pelanggan dan disesuaikan ke reseller master pelanggan tersebut, dengan peringatan pada hasil import. Hanya bila keduanya tidak menemukan, nama snapshot dari file dipertahankan, ditandai sebagai belum terdaftar, dan master tidak dibuat otomatis oleh import omset. (Kesalahan input reseller dari instalasi baru sebaiknya tetap dibetulkan di sumbernya — file billing/master pelanggan — sebelum upload.)
- Data tersimpan sebagai snapshot `RevenueImport` + `RevenueEntry` (nama pelanggan, username, reseller, paket, area, harga jual). Grafik dan rekap membaca snapshot ini, bukan master yang berubah kemudian.
- Tampilan: total omset, jumlah pelanggan bayar, rata-rata per pelanggan, perbandingan dengan periode ter-upload sebelumnya, grafik omset per reseller, tren antar-periode, rekap per paket dan per area, serta export Excel.
- Setiap tabel rekap (reseller/paket/area) menampilkan kontribusi %, rata-rata per pelanggan, dan Δ nominal +% vs periode ter-upload sebelumnya; baris yang hilang total tetap tampil dengan omset 0 dan Δ −100% agar jumlah Δ sama dengan Δ total. Periode bolong (bulan terlewat di antara periode pertama–terakhir) diperingatkan pada banner kualitas data.
- Kartu "Pelanggan Tidak Bayar — Penyebab Penurunan" membandingkan pelanggan antar-periode berdasarkan username (fallback nama): daftar pelanggan yang membayar pada periode sebelumnya tetapi tidak pada periode terpilih (beserta nominal pembayaran terakhir, reseller, area, paket), ringkasan pelanggan baru dan yang bertahan, pencarian, serta sheet "Tidak Bayar" pada export Excel (di samping sheet "Rekap Area" baru).
- Permission: `reports.revenue.view` (SUPER ADMIN, DIREKTUR KEUANGAN, DIREKTUR OPERASIONAL), `reports.revenue.upload`, `reports.revenue.export`, dan `reports.revenue.delete` (SUPER ADMIN dan DIREKTUR KEUANGAN).
- Tabel detail mengikuti pola tabel standar aplikasi (seperti menu Pelanggan): pemilih "Show N entries", kolom Search, dan Pagination ("Showing 1 to 10 of X entries", Sebelumnya/Berikutnya) — diterapkan pada tabel Detail Pelanggan Membayar per periode dan daftar pelanggan hilang.
- Hapus per periode: tombol **Hapus Periode** (hanya pemegang `reports.revenue.delete`) meminta konfirmasi yang menyebut label periode, jumlah pelanggan, dan total; `DELETE /api/reports/revenue?period=YYYY-MM` menghapus `RevenueImport` beserta seluruh `RevenueEntry`-nya (cascade), mencatat audit `REVENUE_PERIOD_DELETED` berisi ringkasan lama, lalu halaman kembali ke periode ter-upload terbaru yang tersisa.

---

# 13. AUDIT LOG DAN RIWAYAT

Gunakan:

- TicketActivity untuk riwayat tiket.
- AuditLog untuk aktivitas penting sistem.

Audit log dan riwayat tiket wajib mencatat:
- Pembuatan tiket (termasuk tiket `TERMINASI` yang dibuat mandiri oleh teknisi beserta pembuatnya).
- Penugasan tiket oleh Helpdesk saat create (assignee Teknisi/NOC/Helpdesk) beserta waktu penugasan.
- Alur verifikasi tiket (`MENUNGGU_VERIFIKASI`, `DITOLAK`, `DONE`) dan pembatalan tiket (`DIBATALKAN`) beserta alasan, audit, notifikasi, dan retur stok otomatis.
- Jenis tiket `PEMELIHARAAN`, master Objek Pemeliharaan, dokumentasi foto Sebelum/Sesudah, dan integrasi ke laporan/rekap.
- Push notification PWA/Web Push dan presence online pengguna.
- Penambahan teknisi tambahan pada tiket dan handover.
- Perubahan status tiket (`BARU` → `PROSES` → `MENUNGGU_VERIFIKASI` → `DONE`, `DITOLAK`, `DIBATALKAN`).
- Perubahan data.
- Perubahan pengguna.
- Perubahan role.
- Aktivitas inventory.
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
15. Pengguna tidak dapat mengubah email sendiri melalui halaman profil. Perubahan email pengguna hanya dapat dilakukan oleh role SUPER ADMIN melalui menu Pengguna; profil sendiri hanya dapat mengubah nama dan nomor telepon.
16. Perubahan email oleh selain SUPER ADMIN wajib ditolak di service/API, bukan hanya dinonaktifkan di UI.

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

Menu sidebar disusun dengan hierarki grup yang konsisten lalu difilter sesuai role/permission.

Urutan grup:
1. RINGKASAN
2. TIKET
3. NOC
4. PELANGGAN & WILAYAH
5. LAYANAN & JARINGAN
6. PETA JARINGAN
7. INVENTORY
8. LAPORAN
9. AKSES & SISTEM

Isi grup:
- RINGKASAN: Dashboard.
- TIKET: Manajemen Tiket, Performa Tiket (per akun untuk TEKNISI & NOC; ringkasan seluruh tiket untuk DIREKTUR, KEPALA TEKNISI, HELPDESK, SUPER ADMIN),
  Performa Teknisi (SUPER ADMIN, DIREKTUR KEUANGAN, DIREKTUR OPERASIONAL, HELPDESK, KEPALA TEKNISI).
- NOC: Performa NOC (SUPER ADMIN), Aktivitas (SUPER ADMIN dan NOC).
- PELANGGAN & WILAYAH: Data Pelanggan, Reseller, Area.
- LAYANAN & JARINGAN: Paket Internet, Layanan, Tipe ODP, Objek Pemeliharaan (khusus SUPER ADMIN).
- PETA JARINGAN: Peta Jaringan (SUPER ADMIN, KEPALA TEKNISI, dan NOC untuk melihat; pengelolaan khusus SUPER ADMIN).
- INVENTORY: Material & Stok dengan submenu Data Material & Stok, Kategori Material,
  Satuan Material, Gudang Stock, Mutasi & Riwayat.
- LAPORAN: Laporan Operasional, Laporan Material, Laporan Persediaan Material, Rekap Periode, Omset.
  Urutan ditampilkan sesuai prioritas role.
  Laporan Material dan Laporan Persediaan Material mengikuti permission laporan material.
- AKSES & SISTEM: Pengguna & Akses dengan submenu Daftar Pengguna,
  Role & Permission, Audit Log.
- Profil Saya ditampilkan di footer akun sidebar.

Urutan menu per role (tampilan aktual mengikuti pengaturan menu sidebar per role):
- SUPER ADMIN: Ringkasan → Tiket (Manajemen, Performa Tiket, Performa Teknisi) →
  NOC (Performa NOC, Aktivitas) →
  Pelanggan & Wilayah → Layanan & Jaringan →
  Peta Jaringan → Inventory → Laporan (Operasional, Material, Persediaan Material, Rekap Periode, Omset) →
  Akses & Sistem.
- DIREKTUR KEUANGAN: Ringkasan → Tiket (Manajemen, Performa Tiket, Performa Teknisi) → Inventory →
  Laporan (Operasional, Material, Persediaan Material, Rekap Periode, Omset).
- DIREKTUR OPERASIONAL: Ringkasan → Tiket (Manajemen, Performa Tiket, Performa Teknisi) →
  Pelanggan & Wilayah → Layanan & Jaringan → Inventory →
  Laporan (Operasional, Rekap Periode, Omset).
- HELPDESK: Ringkasan → Tiket (Manajemen, Performa Tiket, Performa Teknisi) →
  Pelanggan & Wilayah → Layanan & Jaringan → Laporan (Rekap Periode).
- NOC: Ringkasan → Tiket (Manajemen, Performa Tiket) → NOC (Aktivitas) → Peta Jaringan.
- TEKNISI: Ringkasan → Tiket (Manajemen, Performa Tiket) → Material
  (Data Material & Stok, Gudang Stock, Mutasi & Riwayat; read-only).
- KEPALA TEKNISI: Ringkasan → Tiket (Manajemen, Performa Tiket, Performa Teknisi) → Peta Jaringan.

### Topbar

Berisi:
- Judul halaman.
- Breadcrumb jika diperlukan.
- Pilihan tema (Terang, Gelap, Sistem).
- Notifikasi.
- Profil pengguna.
- Logout.

### Tema

- Pilihan tema tersedia di topbar dashboard, navbar landing page, dan halaman login.
- Mode: Terang (ikon matahari), Gelap (ikon bulan), dan Sistem (mengikuti preferensi perangkat).
- Preferensi disimpan di `localStorage` dengan key `permataops-theme` dan diterapkan sebelum hydrate agar tidak terjadi kilatan tema.
- Warna memakai CSS variables di `app/globals.css`; kelas `.dark` pada elemen `html` mengaktifkan token dark untuk seluruh komponen.

### Dashboard

Menampilkan statistik, ringkasan, dan aksi sesuai hak akses:

- Total tiket.
- Tiket `BARU`.
- Tiket `PROSES` (menampilkan nama petugas pelaksana yang ditugaskan).
- Tiket `DONE`.
- Aktivitas terbaru.
- Ringkasan teknisi.
- Ringkasan stok jika diizinkan.

**Kebutuhan khusus Dashboard Teknisi:**
- Tidak ada section/tombol **Ambil Tiket** karena penugasan berasal dari Helpdesk/handover.
- Section utama **Tiket Ditugaskan** (menggantikan istilah lama "Tiket Tersedia"): tiket `PROSES` yang ditugaskan Helpdesk/handover kepada teknisi; kartu ringkasan utama berjudul **Tiket Ditugaskan**.
- Section **Aktivitas Terbaru Teknisi**: aktivitas sesama teknisi pada tiket.
- Feed aktivitas hanya menampilkan informasi; teknisi tidak dapat membuka detail tiket milik teknisi lain.
- Ringkasan pada mobile dibuat ringkas (chip horizontal) untuk status tiket yang ditugaskan.
- Menu **Performa Tiket** (`/dashboard/performance`) memiliki dua cakupan sesuai role:
  - **TEKNISI dan NOC — performa per akun** berdasarkan penugasan tiket kepada akun tersebut:
    - tiket ditangani,
    - tiket selesai,
    - tiket sedang dikerjakan,
    - rata-rata waktu pengerjaan,
    - tingkat penyelesaian,
    - tren harian ditangani vs selesai,
    - distribusi jenis tiket selesai,
    - riwayat tiket selesai.
  - **DIREKTUR KEUANGAN, DIREKTUR OPERASIONAL, KEPALA TEKNISI, HELPDESK, dan SUPER ADMIN — ringkasan seluruh tiket** untuk pemantauan (bukan dihitung dari tiket yang dibuat akun login):
    - total tiket yang dibuat pada periode,
    - belum ditugaskan (status `BARU` saat ini),
    - sedang diproses (status `PROSES` saat ini),
    - selesai pada periode,
    - tren harian tiket dibuat vs selesai,
    - distribusi jenis tiket pada periode,
    - daftar tiket terbaru lintas akun pembuat/petugas.
- Filter periode Performa Tiket: 7 hari, 30 hari, 90 hari, dan bulan ini.

**Kebutuhan khusus Dashboard Helpdesk:**
- Dashboard Helpdesk berfokus pada operasional tiket, bukan grafik analitik.
- Section pertama **Antrian Tiket Baru**: tiket `BARU` yang belum ditugaskan ke Teknisi/NOC/Helpdesk (pemantauan; tanpa tombol Ambil Tiket).
- Urutan default FIFO (paling lama menunggu di atas), dengan opsi sorting Paling Lama, Paling Baru, dan Jenis Tiket.
- Filter jenis tiket dan badge **Terminasi Teknisi** untuk tiket Terminasi yang dibuat teknisi.
- Indikator aging:
  - **Perlu perhatian** setelah menunggu lebih dari 2 jam.
  - **Kritis** setelah menunggu lebih dari 6 jam.
- Tombol **Detail** pada antrian (tidak ada tombol Ambil Tiket; Helpdesk menugaskan petugas saat membuat tiket).
- Section **Sedang Dikerjakan**: tiket `PROSES`, nama teknisi pengambil, durasi berjalan, dan jumlah material.
- Section **Aktivitas Terbaru**: aktivitas seluruh pengguna, dapat difilter berdasarkan status tiket dan dapat diklik ke detail tiket.
- Section **Beban Teknisi**: jumlah penugasan aktif per teknisi.
- Ringkasan pada mobile dibuat ringkas di dalam header Antrian Tiket Baru agar tidak menutupi antrian.
- Grafik tren, distribusi jenis tiket, dan daftar Akses Modul **tidak ditampilkan** pada dashboard Helpdesk.
- Dashboard menyediakan aksi cepat **Buat Tiket** dan **Semua Tiket**.

**Kebutuhan khusus Dashboard NOC:**
- Dashboard NOC berfokus pada antrian tiket dan monitoring pekerjaan.
- Section pertama **Antrian Tiket Baru**: tiket `BARU` yang belum ditugaskan (pemantauan; tanpa tombol Ambil Tiket).
- Urutan default FIFO, dengan opsi sorting Paling Lama, Paling Baru, dan Jenis Tiket.
- Filter jenis tiket, badge **Terminasi Teknisi**, serta indikator aging:
  - **Perlu perhatian** setelah menunggu lebih dari 2 jam.
  - **Kritis** setelah menunggu lebih dari 6 jam.
- Tombol **Detail** pada antrian; NOC tidak dapat mengambil tiket mandiri dan hanya menerima penugasan dari Helpdesk.
- Section **Tiket Saya**: tiket `PROSES` yang ditugaskan kepada NOC.
- Section **Sedang Dikerjakan**: seluruh tiket `PROSES` beserta nama petugas yang ditangani, durasi berjalan, dan jumlah material.
- Section **Aktivitas Terbaru**: aktivitas seluruh pengguna, dapat difilter status tiket dan diklik ke detail.
- Ringkasan pada mobile dibuat ringkas di dalam header Antrian Tiket Baru.
- Grafik tren, distribusi jenis tiket, Akses Modul, dan Beban Teknisi **tidak ditampilkan** pada dashboard NOC.
- NOC tidak memiliki aksi **Buat Tiket** karena tidak memiliki permission `tickets.create`.

**Kebutuhan khusus Dashboard Direktur Operasional:**
- Dashboard berfokus pada pengawasan operasional, bukan grafik analitik.
- Section pertama **Tiket Perlu Perhatian**:
  - tiket `BARU` menunggu lebih dari 2 jam (warning) atau 6 jam (kritis),
  - tiket `PROSES` berjalan lebih dari 6 jam (warning) atau 12 jam (kritis).
- Section **Beban Teknisi**: jumlah tugas aktif, tiket yang dipegang, dan durasi tugas terlama.
- Section **Stok Kritis**: `InventoryBalance.quantity <= safetyStock` dan hanya untuk `safetyStock > 0`.
- Section **Aktivitas Terbaru**: aktivitas seluruh tiket, dapat difilter status dan diklik ke detail.
- Ringkasan mobile berupa chip di dalam header Tiket Perlu Perhatian.
- Grafik tren, distribusi jenis tiket, dan Akses Modul **tidak ditampilkan** pada dashboard Direktur Operasional.
- Halaman Laporan Operasional dibangun setelah dashboard ini.

Semua statistik wajib berasal dari database, bukan angka contoh hardcoded.

### Performa NOC

Menu **Performa NOC** (`/dashboard/noc-performance`) mengukur performa **Aktivitas/Kegiatan NOC** untuk pemantauan (default: SUPER ADMIN):
- Filter periode: 7 hari, 30 hari, 90 hari, dan bulan ini.
- Ringkasan aktivitas: NOC aktif, NOC yang melaporkan, kegiatan, kegiatan selesai/berlangsung, tingkat penyelesaian, pekerjaan tercatat, rata-rata pekerjaan per kegiatan, dan pekerjaan bercatatan revisi.
- Grafik tren kegiatan/pekerjaan dan distribusi status kegiatan.
- Tabel **Kinerja per NOC** (jumlah kegiatan, aktif, selesai, tingkat penyelesaian, pekerjaan, rata-rata pekerjaan/kegiatan, revisi, tanggal kegiatan terakhir).
- Daftar kegiatan berlangsung dan pekerjaan terbaru.
- Export Excel memuat ringkasan aktivitas, kinerja per NOC, kegiatan berlangsung, dan pekerjaan terbaru.
- Metrik tiket dihapus dari Performa NOC karena NOC tidak menangani tiket; fokus metrik pada Aktivitas NOC.
- Status kegiatan `SELESAI` hanya dapat dipilih setelah minimal 1 pekerjaan dicatat pada kegiatan tersebut.
- Validasi konten NOC menolak teks kosong/pengisi contoh (mis. "test", "asdf", "oke") pada judul, lokasi, uraian, perangkat, dan field laporan agar data kegiatan bermakna.
- Form/detail NOC mendukung pencarian IP/VLAN ke data jaringan, upload foto/galeri dengan kamera langsung + watermark logo Permata, jam WIB, dan koordinat GPS, serta konfirmasi sebelum menghapus foto. NOC juga memiliki akses melihat peta jaringan.

### Performa Teknisi

Menu **Performa Teknisi** (`/dashboard/technician-performance`) menampilkan performa kerja seluruh teknisi. Berbeda dari Performa Tiket per akun (khusus TEKNISI/NOC), menu ini memerlukan permission `technicians.performance.view` dan secara default hanya tersedia untuk SUPER ADMIN, DIREKTUR KEUANGAN, DIREKTUR OPERASIONAL, HELPDESK, dan KEPALA TEKNISI. NOC dan TEKNISI tidak memiliki permission ini.

Isi halaman:
- Filter periode: 7 hari, 30 hari, 90 hari, dan bulan ini.
- Kartu ringkasan tim:
  - teknisi aktif dan jumlah yang sedang memegang tugas,
  - tiket ditangani (tiket unik),
  - tiket selesai (tiket unik) beserta perubahan terhadap periode sebelumnya,
  - rata-rata waktu pengerjaan beserta perubahan terhadap periode sebelumnya,
  - tingkat penyelesaian dari tiket yang ditangani pada periode,
  - beban aktif saat ini beserta jumlah tugas yang melewati ambang.
- Grafik tren harian tiket unik diambil vs selesai.
- Distribusi jenis tiket selesai.
- Tabel performa per teknisi: ditangani, selesai, tingkat penyelesaian, rata-rata durasi, beban aktif, tugas terlama, dan jenis tiket terbanyak. Tabel dapat dicari dan diurutkan. Rata-rata durasi memakai durasi efektif (`completedAt - acceptedAt - pendingTotalSeconds`); tugas `PENDING` tidak dihitung sebagai beban aktif dan dikeluarkan sementara dari penyebut tingkat penyelesaian sampai dilanjutkan/selesai.
- Panel **Perlu Perhatian** untuk tugas aktif (`DIAMBIL`) yang sudah berjalan lebih dari **6 jam** (360 menit).
- Halaman detail per teknisi (`/dashboard/technician-performance/[userId]`) berisi ringkasan teknisi, tren, distribusi jenis tiket, tugas aktif saat ini, dan riwayat 10 tiket selesai terbaru.

Ketentuan perhitungan:
- Penugasan `DIBATALKAN` tidak dihitung.
- Ringkasan tim menghitung tiket unik agar tiket dengan beberapa teknisi tidak dihitung ganda.
- Tabel per teknisi memberi kredit penugasan untuk setiap teknisi yang terlibat.
- Durasi pengerjaan dihitung dari `acceptedAt` hingga `completedAt` pada penugasan selesai.
- Teknisi aktif dengan nol aktivitas tetap ditampilkan; teknisi nonaktif tetap tampil jika memiliki aktivitas pada periode.
- Zona waktu perhitungan menggunakan Asia/Jakarta.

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
17. Penugasan tiket oleh Helpdesk (satu field searchable Ditugaskan ke Teknisi/NOC/Helpdesk), nonaktifnya Ambil Tiket mandiri, pembuatan tiket TERMINASI oleh teknisi, handover Teknisi/NOC/Helpdesk, dan mekanisme penambahan teknisi lain.
18. Status dan timeline tiket.
19. Notifikasi in-app.
20. Inventory.
21. Gudang stock dan satuan material.
22. Mutasi stok.
23. Pemakaian material.
24. Pengurangan stok otomatis ketika DONE.
25. Laporan operasional.
26. Export Excel.
27. Audit log.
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
- Helpdesk dapat membuat dan menerbitkan tiket baru dan langsung menugaskannya kepada satu Teknisi, NOC, atau Helpdesk melalui satu field searchable **Ditugaskan ke**; tiket yang ditugaskan langsung berstatus `PROSES` dengan assignment `DIAMBIL`.
- Tiket tidak lagi bebas diambil oleh Teknisi, NOC, maupun Helpdesk; endpoint take ditolak `403`.
- Petugas yang ditugaskan menerima notifikasi in-app dan tiket tampil di **Tiket Saya**.
- Setelah ditugaskan, status tiket `PROSES` dan nama petugas serta waktu penugasan tercatat.
- NOC dapat melakukan handover hanya kepada Teknisi; Teknisi hanya dapat melakukan handover kepada Teknisi lain; Helpdesk dapat melakukan handover kepada Helpdesk lain atau Teknisi.
- Penambahan teknisi lain berjalan melalui mekanisme terpisah dengan pencatatan di `TicketActivity` dan `AuditLog`.
- Teknisi berlabel `SERPO` dapat membuat tiket `TERMINASI`, `INSTALASI`, dan `PEMELIHARAAN`; tiket langsung berstatus `PROSES` dengan assignment `DIAMBIL` ke pembuat (tanpa Ambil Tiket), pembuat tercatat di `createdById`, dan Helpdesk mendapat notifikasi in-app. Teknisi tanpa SERPO dan jenis `LAPORAN KHUSUS`/`MAINTENANCE` tetap ditolak HTTP 403.
- Penyelesaian tiket melalui verifikasi: petugas mengajukan `MENUNGGU_VERIFIKASI`, Helpdesk/Super Admin dengan `tickets.verify` memverifikasi (`DONE`) atau menolak (`DITOLAK` dengan alasan wajib); tiket `DITOLAK` dapat diperbaiki dan diajukan ulang.
- Tiket non-`DONE` dapat dibatalkan Helpdesk/Super Admin dengan alasan wajib menjadi `DIBATALKAN`; stok yang sudah terlanjur dikurangi diretur otomatis secara idempoten.
- Tiket selesai menjadi `DONE` setelah diverifikasi.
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

