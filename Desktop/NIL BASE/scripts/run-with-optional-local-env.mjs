import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

function applyEnvFileIfPresent(env, envPath) {
  if (!fs.existsSync(envPath)) return env;
  const raw = fs.readFileSync(envPath, "utf8");
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith("\"") && value.endsWith("\"")) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in env)) {
      env[key] = value;
    }
  }
  return env;
}

const [, , ...args] = process.argv;
if (args.length === 0) {
  console.error("[run-with-optional-local-env] Missing command.");
  process.exit(1);
}

const envFilePath = path.join(process.cwd(), ".env.local");
const mergedEnv = applyEnvFileIfPresent({ ...process.env }, envFilePath);

const [command, ...commandArgs] = args;
const child = spawn(command, commandArgs, {
  stdio: "inherit",
  cwd: process.cwd(),
  env: mergedEnv,
  shell: true,
});

child.on("exit", (code) => process.exit(code ?? 1));
