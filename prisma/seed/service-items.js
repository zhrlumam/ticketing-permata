export const SERVICE_ITEM_SEED = [
  { type: "MAINTENANCE", name: "LOS", category: "TINGGI" },
  { type: "MAINTENANCE", name: "No Internet", category: "TINGGI" },
  { type: "MAINTENANCE", name: "Lemot", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Ganti Modem", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Ganti Adaptor", category: "RENDAH" },
  { type: "MAINTENANCE", name: "Pindah Rumah", category: "TINGGI" },
  { type: "MAINTENANCE", name: "Pindah Jalur", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Ganti Password", category: "RENDAH" },
  { type: "MAINTENANCE", name: "Cek Perangkat", category: "RENDAH" },
  { type: "MAINTENANCE", name: "Tambah Perangkat", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Ganti Perangkat", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Migrasi", category: "TINGGI" },
  { type: "MAINTENANCE", name: "Redaman Tinggi", category: "TINGGI" },
  { type: "MAINTENANCE", name: "Jalur Utama Putus", category: "TINGGI" },
  { type: "MAINTENANCE", name: "Open Isolir", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Perawatan ODP", category: "SEDANG" },
  {
    type: "MAINTENANCE",
    name: "Perawatan Jalur Backbone",
    category: "TINGGI",
  },
  { type: "MAINTENANCE", name: "Jointing Ulang", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Pindah Modem", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Tambah Kabel LAN", category: "RENDAH" },
  { type: "MAINTENANCE", name: "Ganti SFP", category: "SEDANG" },
  { type: "MAINTENANCE", name: "Pergantian ODP", category: "TINGGI" },
  {
    type: "MAINTENANCE",
    name: "Krimping ulang RJ45",
    category: "RENDAH",
  },
  { type: "MAINTENANCE", name: "Tambah Access Point", category: "SEDANG" },
  { type: "LAPORAN_KHUSUS", name: "Upgrade" },
  { type: "LAPORAN_KHUSUS", name: "Downgrade" },
  { type: "LAPORAN_KHUSUS", name: "Berlangganan Kembali" },
  { type: "LAPORAN_KHUSUS", name: "Berhenti" },
  { type: "LAPORAN_KHUSUS", name: "Update Data" },
  { type: "INSTALASI", name: "Instalasi Baru" },
  { type: "INSTALASI", name: "Migrasi" },
  { type: "INSTALASI", name: "Free" },
  { type: "PEMELIHARAAN", name: "Preventive Maintenance", category: "SEDANG" },
  { type: "PEMELIHARAAN", name: "Corrective Maintenance", category: "TINGGI" },
  { type: "PEMELIHARAAN", name: "Inspeksi Infrastruktur", category: "SEDANG" },
  { type: "PEMELIHARAAN", name: "Perapian Jaringan", category: "SEDANG" },
  { type: "PEMELIHARAAN", name: "Pengecekan Perangkat", category: "RENDAH" },
];

export async function seedServiceItems(prisma) {
  for (const item of SERVICE_ITEM_SEED) {
    await prisma.serviceItem.upsert({
      where: {
        type_name: { type: item.type, name: item.name },
      },
      update: {
        category: item.category ?? null,
      },
      create: {
        ...item,
        category: item.category ?? null,
        isActive: true,
      },
    });
  }

  return { count: SERVICE_ITEM_SEED.length };
}
