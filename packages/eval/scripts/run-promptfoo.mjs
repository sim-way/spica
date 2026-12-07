import { spawnSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const configPath = args.shift();
const outputPath = args.shift();
const prepareBenchmark = args[0] === "--prepare";
if (prepareBenchmark) args.shift();
if (args[0] === "--") args.shift();
if (!configPath || !outputPath) {
  throw new Error("Usage: run-promptfoo.mjs <config> <output> [--prepare] [promptfoo options]");
}

if (prepareBenchmark) {
  const preparation = spawnSync(
    process.execPath,
    [path.join(packageRoot, "scripts", "prepare-eval.mjs")],
    { cwd: packageRoot, env: process.env, stdio: "inherit" },
  );
  if (preparation.error) throw preparation.error;
  if (preparation.status !== 0) {
    process.exitCode = preparation.status ?? 1;
  }
}

if (process.exitCode === undefined) {
  const require = createRequire(import.meta.url);
  const promptfooEntry = require.resolve("promptfoo");
  const promptfooCli = path.join(path.dirname(promptfooEntry), "main.js");
  const promptfooEnv = {
    ...process.env,
    PROMPTFOO_DISABLE_TELEMETRY: process.env.PROMPTFOO_DISABLE_TELEMETRY ?? "true",
    PROMPTFOO_DISABLE_UPDATE: process.env.PROMPTFOO_DISABLE_UPDATE ?? "true",
  };
  const evaluation = spawnSync(
    process.execPath,
    [
      promptfooCli,
      "eval",
      "--config",
      configPath,
      "--no-cache",
      "--max-concurrency",
      "1",
      "--output",
      outputPath,
      ...args,
    ],
    { cwd: packageRoot, env: promptfooEnv, stdio: "inherit" },
  );
  if (evaluation.error) throw evaluation.error;
  process.exitCode = evaluation.status ?? 1;
}
