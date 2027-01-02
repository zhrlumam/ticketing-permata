export const SERVICE_PACKAGE_SEED = [
  { name: "FREE", speedMbps: 8, description: "Paket khusus pegawai kantor" },
  {
    name: "FREELITE",
    speedMbps: 20,
    description: "Paket khusus pegawai kantor",
  },
  {
    name: "FREEMIUM",
    speedMbps: 50,
    description: "Paket khusus pegawai kantor",
  },
  { name: "10 MBPS", speedMbps: 10, description: "Paket internet 10 MBPS" },
  { name: "15 MBPS", speedMbps: 15, description: "Paket internet 15 MBPS" },
  { name: "25 MBPS", speedMbps: 25, description: "Paket internet 25 MBPS" },
  { name: "40 MBPS", speedMbps: 40, description: "Paket internet 40 MBPS" },
  { name: "50 MBPS", speedMbps: 50, description: "Paket internet 50 MBPS" },
  { name: "51 MBPS", speedMbps: 51, description: "Paket internet 51 MBPS" },
  { name: "60 MBPS", speedMbps: 60, description: "Paket internet 60 MBPS" },
  { name: "100 MBPS", speedMbps: 100, description: "Paket internet 100 MBPS" },
  { name: "150 MBPS", speedMbps: 150, description: "Paket internet 150 MBPS" },
  { name: "200 MBPS", speedMbps: 200, description: "Paket internet 200 MBPS" },
  {
    name: "200 MBPS CORPORATE 650",
    speedMbps: 200,
    description: "Paket internet 200 MBPS Corporate 650",
  },
  { name: "300 MBPS", speedMbps: 300, description: "Paket internet 300 MBPS" },
];

const DEFAULT_SALES_FEE_BY_SPEED = new Map([
  [10, 35000],
  [15, 35000],
  [25, 50000],
  [40, 70000],
  [50, 75000],
  [60, 80000],
  [100, 120000],
  [200, 150000],
]);

export async function seedServicePackages(prisma) {
  for (const pkg of SERVICE_PACKAGE_SEED) {
    const defaultSalesFee = DEFAULT_SALES_FEE_BY_SPEED.get(pkg.speedMbps) ?? 0;
    await prisma.servicePackage.upsert({
      where: { name: pkg.name },
      update: {
        speedMbps: pkg.speedMbps,
        description: pkg.description,
      },
      create: {
        ...pkg,
        salesFee: defaultSalesFee,
        isActive: true,
      },
    });
  }

  return { count: SERVICE_PACKAGE_SEED.length };
}
