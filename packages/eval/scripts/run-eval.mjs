import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createEvalHistoryPath } from "./eval-history.mjs";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectRoot = path.resolve(
  process.env.SPICA_EVAL_PROJECT_ROOT ?? process.env.INIT_CWD ?? process.cwd(),
);
const args = process.argv.slice(2);
if (args[0] === "--") args.shift();

const env = {
  ...process.env,
  SPICA_EVAL_PROJECT_ROOT: projectRoot,
  SPICA_EVAL_SANDBOX: path.resolve(
    projectRoot,
    process.env.SPICA_EVAL_SANDBOX ?? path.join(projectRoot, ".spica-eval", "runs"),
  ),
  SPICA_EVAL_OUTPUT:
    process.env.SPICA_EVAL_OUTPUT ?? createEvalHistoryPath(projectRoot, "eval"),
};
const evaluation = spawnSync(
  process.execPath,
  [
    path.join(packageRoot, "scripts", "run-promptfoo.mjs"),
    "promptfooconfig.yaml",
    env.SPICA_EVAL_OUTPUT,
    "--prepare",
    "--",
    ...args,
  ],
  { cwd: packageRoot, env, stdio: "inherit" },
);
if (evaluation.error) throw evaluation.error;
process.exitCode = evaluation.status ?? 1;
