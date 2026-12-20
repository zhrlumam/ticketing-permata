export const ODP_TYPE_SEED = [
  "ODP 8 CORE",
  "ODP 16 CORE",
  "ODP 24 CORE",
  "ODP 48 CORE",
  "ODP KAPSUL",
  "ODP SOLID",
];

export async function seedOdpTypes(prisma) {
  for (const name of ODP_TYPE_SEED) {
    const existing = await prisma.odpType.findUnique({
      where: { name },
      select: { id: true },
    });

    if (existing) {
      // Jangan mengubah status aktif data yang sudah ada saat seed ulang.
      continue;
    }

    await prisma.odpType.create({
      data: { name, isActive: true },
    });
  }

  return { count: ODP_TYPE_SEED.length };
}
