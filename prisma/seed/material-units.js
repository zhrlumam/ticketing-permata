import { DEFAULT_MATERIAL_UNITS } from "../../lib/inventory-constants.js";

export const MATERIAL_UNIT_SEED = DEFAULT_MATERIAL_UNITS;

export async function seedMaterialUnits(prisma) {
  for (const unit of MATERIAL_UNIT_SEED) {
    await prisma.materialUnit.upsert({
      where: { name: unit.name },
      update: {
        description: unit.description,
        isActive: true,
      },
      create: {
        ...unit,
        isActive: true,
      },
    });
  }

  return { count: MATERIAL_UNIT_SEED.length };
}
