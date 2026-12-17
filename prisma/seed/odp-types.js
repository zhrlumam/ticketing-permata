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
    await prisma.odpType.upsert({
      where: { name },
      update: { isActive: true },
      create: { name, isActive: true },
    });
  }

  return { count: ODP_TYPE_SEED.length };
}
