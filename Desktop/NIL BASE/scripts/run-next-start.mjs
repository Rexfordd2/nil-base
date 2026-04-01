import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const markerPath = path.join(root, ".next-build-dir");

async function resolveBuildDir() {
  if (process.env.NEXT_BUILD_DIR && process.env.NEXT_BUILD_DIR.trim()) {
    return process.env.NEXT_BUILD_DIR.trim();
  }

  try {
    const markerValue = await fs.readFile(markerPath, "utf8");
    const markerDir = markerValue.trim();
    if (markerDir) return markerDir;
  } catch {
    // Fall through to default when marker file does not exist.
  }

  return ".next-build";
}

const buildDir = await resolveBuildDir();
console.log(`[next-start] using dist dir: ${buildDir}`);

const nextCli = path.join(root, "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextCli, "start"], {
  stdio: "inherit",
  cwd: root,
  env: {
    ...process.env,
    NEXT_BUILD_DIR: buildDir,
  },
});

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
