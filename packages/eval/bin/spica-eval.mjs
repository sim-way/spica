#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectRoot = path.resolve(
  process.env.SPICA_EVAL_PROJECT_ROOT ?? process.env.INIT_CWD ?? process.cwd(),
);
const [command, ...forwardedArgs] = process.argv.slice(2);
const defaultCopilotSkillInput = `Inspect this existing project's source code to understand its domain and
architecture. Use the spica-architect skill to create or update the
canonical Open ADM under .spica/<domain>.adm.json based on that source.
Validate it and generate its C4 system context diagram with Spica at
docs/diagrams/system-context.mmd. Do not modify application source files.`;

if (command === "--help" || command === "-h") {
  console.log([
    "Usage: spica-eval <command> [options] [Promptfoo options]",
    "",
    "Commands:",
    "  eval           Run the AX benchmark scenarios",
    "  copilot-skill  Check the spica-architect skill with GitHub Copilot",
    "",
    "Options:",
    "  --input <text>  Set the Copilot skill-check prompt",
  ].join("\n"));
  process.exit(0);
}

const commands = {
  eval: {
    output: "results.json",
  },
  "copilot-skill": {
    config: "promptfooconfig.copilot-skill.yaml",
    output: "copilot-skill-results.json",
  },
};

const selected = commands[command];
if (!selected) {
  console.error(`Unknown spica-eval command "${command ?? ""}". Use --help for usage.`);
  process.exit(2);
}

let copilotSkillInput = process.env.SPICA_EVAL_INPUT || defaultCopilotSkillInput;
if (command === "copilot-skill") {
  const inputIndex = forwardedArgs.findIndex(
    (arg) => arg === "--input" || arg.startsWith("--input="),
  );
  if (inputIndex !== -1) {
    const inputArg = forwardedArgs[inputIndex];
    copilotSkillInput = inputArg === "--input"
      ? forwardedArgs[inputIndex + 1]
      : inputArg.slice("--input=".length);
    if (copilotSkillInput === undefined || copilotSkillInput.length === 0) {
      console.error("Option --input requires non-empty prompt text.");
      process.exit(2);
    }
    forwardedArgs.splice(inputIndex, inputArg === "--input" ? 2 : 1);
  }
}

const outputDirectory = path.join(projectRoot, ".spica-eval");
fs.mkdirSync(outputDirectory, { recursive: true });

const env = {
  ...process.env,
  SPICA_EVAL_PROJECT_ROOT: projectRoot,
  SPICA_EVAL_INPUT: copilotSkillInput,
  SPICA_EVAL_SANDBOX:
    process.env.SPICA_EVAL_SANDBOX
      ? path.resolve(projectRoot, process.env.SPICA_EVAL_SANDBOX)
      : path.join(outputDirectory, "runs"),
  SPICA_EVAL_OUTPUT: path.join(outputDirectory, selected.output),
};
const runnerArgs =
  command === "eval"
    ? [path.join(packageRoot, "scripts", "run-eval.mjs"), ...forwardedArgs]
    : [
        path.join(packageRoot, "scripts", "run-promptfoo.mjs"),
        selected.config,
        path.join(outputDirectory, selected.output),
        "--",
        "--var",
        `input=${copilotSkillInput}`,
        ...forwardedArgs,
      ];
const result = spawnSync(process.execPath, runnerArgs, {
  cwd: packageRoot,
  env,
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
