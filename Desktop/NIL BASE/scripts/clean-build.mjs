import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const targets = [".next", ".next-build-dir", path.join("src", "generated", "prisma")];

async function removeBestEffort(relativePath) {
  const fullPath = path.join(root, relativePath);
  try {
    await fs.rm(fullPath, { recursive: true, force: true });
    console.log(`[clean-build] removed ${relativePath}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[clean-build] skipped ${relativePath}: ${message}`);
  }
}

for (const target of targets) {
  // Best effort by design: locked files should not hard-fail cleanup.
  // Build still runs and uses deterministic `.next-build` output.
  await removeBestEffort(target);
}

// Remove any timestamped build directories created by run-next-build.mjs.
try {
  const entries = await fs.readdir(root, { withFileTypes: true });
  const buildDirs = entries
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(".next-build"))
    .map((entry) => entry.name);

  for (const dir of buildDirs) {
    await removeBestEffort(dir);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.warn(`[clean-build] unable to enumerate build directories: ${message}`);
}
