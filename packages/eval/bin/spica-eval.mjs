#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import spawn from "cross-spawn";
import {
  createEvalHistoryPath,
  createEvalRunId,
  createSkillOutputPath,
} from "../scripts/eval-history.mjs";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildInfoPath = path.join(packageRoot, "dist", "build-info.json");
let buildDatetime = "unavailable (run pnpm --filter @simway/spica-eval build)";
if (fs.existsSync(buildInfoPath)) {
  const buildInfo = JSON.parse(fs.readFileSync(buildInfoPath, "utf8"));
  if (
    typeof buildInfo.builtAt !== "string" ||
    Number.isNaN(Date.parse(buildInfo.builtAt))
  ) {
    throw new Error(`Invalid build datetime in ${buildInfoPath}.`);
  }
  buildDatetime = new Date(buildInfo.builtAt).toISOString();
}
console.log(`Build datetime (UTC): ${buildDatetime}`);

const projectRoot = path.resolve(
  process.env.SPICA_EVAL_PROJECT_ROOT ?? process.env.INIT_CWD ?? process.cwd(),
);
const [command, ...forwardedArgs] = process.argv.slice(2);
if (command === "smoke" || command === "status") {
  const result = spawnSync(
    process.execPath,
    [path.join(packageRoot, "scripts", "run-smoke.mjs"), command, ...forwardedArgs],
    {
      cwd: projectRoot,
      env: { ...process.env, SPICA_EVAL_PROJECT_ROOT: projectRoot },
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

const defaultSkillInput = `Inspect this existing project's source code to understand its domain and
architecture. Use the spica-architect skill to create or update a canonical
Open ADM based on that source. Validate it with Spica and generate useful
projections. Do not modify application source files.`;
const skillAgents = ["claude", "codex", "cursor", "copilot"];

if (command === "--help" || command === "-h") {
  console.log([
    "Usage: spica-eval <command> [options] [Promptfoo options]",
    "",
    "Commands:",
    "  eval           Run the AX benchmark scenarios",
    "  skill          Check the spica-architect skill with a coding agent",
    "  smoke          Run the C4 skill smoke matrix",
    "  status         Inspect the latest smoke run",
    "",
    "Options:",
    "  --agent <name>  Select claude, codex, cursor, or copilot for skill",
    "  --input <text>  Set the skill-check prompt",
    "  --agents <list> Comma-separated smoke agents (default: all four)",
    "  --bg            Start a detached smoke run",
  ].join("\n"));
  process.exit(0);
}

const isSkillCommand = command === "skill";
let skillAgent;
if (command === "skill") {
  const agentIndex = forwardedArgs.findIndex(
    (arg) => arg === "--agent" || arg.startsWith("--agent="),
  );
  if (agentIndex === -1) {
    console.error('Command "skill" requires --agent <name>.');
    process.exit(2);
  }
  const agentArg = forwardedArgs[agentIndex];
  skillAgent = agentArg === "--agent"
    ? forwardedArgs[agentIndex + 1]
    : agentArg.slice("--agent=".length);
  if (!skillAgents.includes(skillAgent)) {
    console.error(`Option --agent must be one of: ${skillAgents.join(", ")}.`);
    process.exit(2);
  }
  forwardedArgs.splice(agentIndex, agentArg === "--agent" ? 2 : 1);
}

if (command !== "eval" && !isSkillCommand) {
  console.error(`Unknown spica-eval command "${command ?? ""}". Use --help for usage.`);
  process.exit(2);
}

const selected = command === "eval"
  ? {}
  : {
      config: "promptfooconfig.skill.yaml",
    };

let skillInput = process.env.SPICA_EVAL_INPUT || defaultSkillInput;
let pureSkillInput = false;
if (isSkillCommand) {
  const inputIndex = forwardedArgs.findIndex(
    (arg) => arg === "--input" || arg.startsWith("--input="),
  );
  if (inputIndex !== -1) {
    pureSkillInput = true;
    const inputArg = forwardedArgs[inputIndex];
    skillInput = inputArg === "--input"
      ? forwardedArgs[inputIndex + 1]
      : inputArg.slice("--input=".length);
    if (skillInput === undefined || skillInput.length === 0) {
      console.error("Option --input requires non-empty prompt text.");
      process.exit(2);
    }
    forwardedArgs.splice(inputIndex, inputArg === "--input" ? 2 : 1);
  }
}

const runId = createEvalRunId();
const outputDirectory = path.join(projectRoot, ".spica-eval");
fs.mkdirSync(outputDirectory, { recursive: true });
const canonicalSmokeOutput = isSkillCommand &&
  pureSkillInput &&
  process.env.SPICA_EVAL_SMOKE_INVOCATION;
const skillOutputPath = isSkillCommand
  ? canonicalSmokeOutput
    ? path.join(projectRoot, ".spica")
    : createSkillOutputPath(projectRoot, skillAgent, runId)
  : undefined;
const skillOutputRelative = skillOutputPath
  ? path.relative(projectRoot, skillOutputPath).split(path.sep).join("/")
  : undefined;
if (skillOutputRelative && !pureSkillInput) {
  const skillAdmPath = `${skillOutputRelative}/SkillCheck.adm.json`;
  skillInput = [
    skillInput,
    `For this run, write the ADM to ${skillAdmPath}.`,
    `Validate it with \`npx --yes @simway/spica validate ${skillAdmPath}\`.`,
    `Generate Spica projections with \`npx --yes @simway/spica build ${skillAdmPath} --out ${skillOutputRelative}\`.`,
    `Keep the ADM and all Spica-generated projections inside ${skillOutputRelative}; do not write them under .spica/ or normal project paths.`,
  ].join("\n\n");
}
const reportPath = process.env.SPICA_EVAL_OUTPUT
  ? path.resolve(projectRoot, process.env.SPICA_EVAL_OUTPUT)
  : createEvalHistoryPath(
      projectRoot,
      isSkillCommand ? `skill-${skillAgent}` : "eval",
      runId,
    );

const env = {
  ...process.env,
  SPICA_EVAL_PROJECT_ROOT: projectRoot,
  SPICA_EVAL_INPUT: skillInput,
  SPICA_EVAL_PURE_INPUT: pureSkillInput ? "1" : "0",
  ...(isSkillCommand ? { SPICA_EVAL_SKILL_AGENT: skillAgent } : {}),
  ...(skillOutputRelative ? { SPICA_EVAL_SKILL_OUTPUT: skillOutputRelative } : {}),
  ...(pureSkillInput ? { SPICA_OUTPUT_DIR: skillOutputPath } : {}),
  SPICA_EVAL_SANDBOX:
    process.env.SPICA_EVAL_SANDBOX
      ? path.resolve(projectRoot, process.env.SPICA_EVAL_SANDBOX)
      : path.join(outputDirectory, "runs"),
  SPICA_EVAL_OUTPUT: reportPath,
};
const runnerArgs =
  command === "eval"
    ? [path.join(packageRoot, "scripts", "run-eval.mjs"), ...forwardedArgs]
    : [
        path.join(packageRoot, "scripts", "run-promptfoo.mjs"),
        selected.config,
        reportPath,
        "--",
        "--var",
        `input=${skillInput}`,
        ...forwardedArgs,
      ];
if (isSkillCommand) {
  const commandByAgent = {
    claude: "claude",
    codex: "codex",
    cursor: "agent",
    copilot: "copilot",
  };
  const nameByAgent = {
    claude: "Claude Code",
    codex: "Codex",
    cursor: "Cursor Agent",
    copilot: "GitHub Copilot",
  };
  const prefix = `SPICA_EVAL_${skillAgent.toUpperCase()}`;
  const agentCommand = process.env[`${prefix}_BIN`] || commandByAgent[skillAgent];
  const agentName = nameByAgent[skillAgent];
  const availability = spawn.sync(agentCommand, ["--version"], {
    cwd: projectRoot,
    env,
    encoding: "utf8",
    timeout: 5000,
  });
  if (availability.error?.code === "ENOENT") {
    console.error(
      `${agentName} CLI "${agentCommand}" was not found. Install ${agentName} CLI and ensure it is on PATH, or set ${prefix}_BIN to its full executable path. The skill check did not start, so no evaluation assertions ran.`,
    );
    process.exit(1);
  }
  if (availability.error || availability.status !== 0) {
    const reason = availability.error
      ? availability.error.message
      : availability.signal
        ? `terminated by signal ${availability.signal}`
        : `exited with code ${availability.status}`;
    const detail = [availability.stderr?.trim(), availability.stdout?.trim()]
      .filter(Boolean)
      .join("\n");
    console.error(
      `${agentName} CLI "${agentCommand}" failed its --version check: ${reason}.` +
      `${detail ? `\n${detail}` : ""}\n` +
      "The skill check did not start, so no evaluation assertions ran.",
    );
    process.exit(1);
  }
}
const result = spawnSync(process.execPath, runnerArgs, {
  cwd: packageRoot,
  env,
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
