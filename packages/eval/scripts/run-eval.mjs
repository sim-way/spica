import { spawnSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const promptfooEntry = require.resolve("promptfoo");
const promptfooCli = path.join(path.dirname(promptfooEntry), "main.js");

const preparation = spawnSync(
  process.execPath,
  [path.join(packageRoot, "scripts", "prepare-eval.mjs")],
  { cwd: packageRoot, env: process.env, stdio: "inherit" },
);
if (preparation.error) throw preparation.error;
if (preparation.status !== 0) {
  process.exitCode = preparation.status ?? 1;
} else {
  const forwardedArgs = process.argv.slice(2);
  if (forwardedArgs[0] === "--") forwardedArgs.shift();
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
      "promptfooconfig.yaml",
      "--no-cache",
      "--max-concurrency",
      "1",
      "--output",
      ".spica-eval/results.json",
      ...forwardedArgs,
    ],
    { cwd: packageRoot, env: promptfooEnv, stdio: "inherit" },
  );
  if (evaluation.error) throw evaluation.error;
  process.exitCode = evaluation.status ?? 1;
}
