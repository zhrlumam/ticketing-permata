import { DEFAULT_MATERIAL_CATEGORIES } from "../../lib/inventory-constants.js";

export const MATERIAL_CATEGORY_SEED = DEFAULT_MATERIAL_CATEGORIES;

export async function seedMaterialCategories(prisma) {
  for (const category of MATERIAL_CATEGORY_SEED) {
    const existingByCode = await prisma.inventoryCategory.findUnique({
      where: { code: category.code },
      select: { id: true },
    });

    if (existingByCode) {
      await prisma.inventoryCategory.update({
        where: { id: existingByCode.id },
        data: {
          name: category.name,
          description: category.description,
        },
      });
      continue;
    }

    const existingByName = await prisma.inventoryCategory.findUnique({
      where: { name: category.name },
      select: { id: true },
    });

    if (existingByName) {
      await prisma.inventoryCategory.update({
        where: { id: existingByName.id },
        data: {
          code: category.code,
          description: category.description,
        },
      });
      continue;
    }

    await prisma.inventoryCategory.create({
      data: {
        code: category.code,
        name: category.name,
        description: category.description,
      },
    });
  }

  return { count: MATERIAL_CATEGORY_SEED.length };
}
