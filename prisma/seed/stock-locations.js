export const STOCK_LOCATION_SEED = [
  {
    code: "MGR",
    name: "Made Great",
    type: "KANTOR",
    description: "Gudang stock kantor Made Great",
  },
];

export async function seedStockLocations(prisma) {
  for (const location of STOCK_LOCATION_SEED) {
    const existing = await prisma.stockLocation.findUnique({
      where: { code: location.code },
      select: { id: true },
    });

    if (existing) {
      // Perbarui identitas gudang tanpa mengubah status aktif yang sudah ada.
      await prisma.stockLocation.update({
        where: { id: existing.id },
        data: {
          name: location.name,
          description: location.description,
          type: location.type,
          resellerId: null,
        },
      });
      continue;
    }

    await prisma.stockLocation.create({
      data: {
        ...location,
        isActive: true,
      },
    });
  }

  return { count: STOCK_LOCATION_SEED.length };
}
