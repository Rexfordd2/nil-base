import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const configuredDir = process.env.NEXT_BUILD_DIR;
const buildDir = configuredDir && configuredDir.trim()
  ? configuredDir.trim()
  : process.env.VERCEL === "1"
    ? ".next"
    : `.next-build-${Date.now()}`;

const markerPath = path.join(root, ".next-build-dir");
await fs.writeFile(markerPath, `${buildDir}\n`, "utf8");
console.log(`[next-build] using dist dir: ${buildDir}`);

const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
const generate = spawn(process.execPath, [prismaCli, "generate"], {
  stdio: "inherit",
  cwd: root,
  env: process.env,
});
const generateCode = await new Promise((resolve) => {
  generate.on("exit", (code) => resolve(code ?? 1));
});
if (generateCode !== 0) process.exit(generateCode);

const nextCli = path.join(root, "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextCli, "build"], {
  stdio: "inherit",
  cwd: root,
  env: {
    ...process.env,
    NEXT_BUILD_DIR: buildDir,
  },
});

const exitCode = await new Promise((resolve) => {
  child.on("exit", (code) => resolve(code ?? 1));
});

if (exitCode === 0) {
  const tsconfigPath = path.join(root, "tsconfig.json");
  try {
    const raw = await fs.readFile(tsconfigPath, "utf8");
    const config = JSON.parse(raw);
    const include = Array.isArray(config.include) ? config.include : [];
    const cleaned = include.filter(
      (entry) => entry !== `${buildDir}/types/**/*.ts`,
    );
    if (!cleaned.includes(".next-build-*/types/**/*.ts")) {
      cleaned.push(".next-build-*/types/**/*.ts");
    }
    config.include = cleaned;
    await fs.writeFile(tsconfigPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[next-build] unable to normalize tsconfig include: ${message}`);
  }
}

process.exit(exitCode);
