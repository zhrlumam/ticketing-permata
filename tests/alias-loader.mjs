import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(import.meta.dirname, "..");

function resolveProjectFile(relativePath) {
  const base = path.join(projectRoot, relativePath);

  for (const candidate of [
    base,
    `${base}.js`,
    `${base}.mjs`,
    path.join(base, "index.js"),
  ]) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return base;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    return nextResolve(
      pathToFileURL(resolveProjectFile(specifier.slice(2))).href,
      context
    );
  }

  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code === "ERR_MODULE_NOT_FOUND" && !specifier.startsWith(".")) {
      return nextResolve(`${specifier}.js`, context);
    }
    throw error;
  }
}
