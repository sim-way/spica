import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { validateAdm } from "@simway/spica";
import { createEvalRunId } from "./eval-history.mjs";
import { AX_TROJAN_C4_CONTEXT, classifySmokeVerdict } from "./verdict-contract.mjs";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cliPath = path.join(packageRoot, "bin", "spica-eval.mjs");
const agents = ["copilot", "codex", "claude", "cursor"];
const defaultInput = AX_TROJAN_C4_CONTEXT.rawPrompt;
const validationBudgetMs = 50;

function parseOptions(args, command) {
  const options = { agents: [...agents], background: false };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--bg" && command === "smoke") {
      options.background = true;
    } else if (arg === "--agents" && (command === "smoke" || command === "run")) {
      const value = args[++index];
      if (!value) throw new Error("--agents requires a comma-separated agent list.");
      options.agents = value.split(",").map((agent) => agent.trim()).filter(Boolean);
    } else if (arg === "--input" && command === "smoke") {
      options.input = args[++index];
      if (!options.input) throw new Error("--input requires non-empty prompt text.");
    } else if (arg === "--run-id" && (command === "status" || command === "run")) {
      options.runId = args[++index];
      if (!options.runId) throw new Error("--run-id requires a run ID.");
    } else {
      throw new Error(`Unknown ${command} option "${arg}".`);
    }
  }

  if (command === "smoke") {
    if (options.agents.length === 0) throw new Error("--agents must select at least one agent.");
    const invalid = options.agents.filter((agent) => !agents.includes(agent));
    if (invalid.length > 0) {
      throw new Error(`Unknown smoke agent(s): ${invalid.join(", ")}. Choose from ${agents.join(", ")}.`);
    }
    if (new Set(options.agents).size !== options.agents.length) {
      throw new Error("--agents cannot contain duplicates.");
    }
    options.input ??= defaultInput;
  }

  return options;
}

function getPaths(projectRoot, runId) {
  const smokeDirectory = path.join(projectRoot, ".smoke");
  const runDirectory = path.join(smokeDirectory, "runs", runId);
  const evidenceDirectory = path.join(projectRoot, "evidence", "smoke");
  const resultsDirectory = path.join(projectRoot, "evals", "results");
  return {
    runDirectory,
    reportPath: path.join(smokeDirectory, `${runId}.json`),
    statePath: path.join(runDirectory, "status.json"),
    summaryPath: path.join(smokeDirectory, "LATEST_SMOKE.md"),
    evidenceReportPath: path.join(evidenceDirectory, `${runId}.json`),
    visualDiffPath: path.join(evidenceDirectory, "visual_diff.md"),
    streamReplayPath: path.join(evidenceDirectory, "stream_replay.jsonl"),
    latestSummaryPath: path.join(resultsDirectory, "LATEST_SMOKE.md"),
  };
}

function createSmokeSandbox(projectRoot, runId) {
  const sandboxRoot = fs.mkdtempSync(path.join(os.tmpdir(), `spica-eval-${runId}-`));
  const excludedDirectories = new Set([
    ".git",
    "node_modules",
    ".smoke",
    ".spica",
    ".spica-eval",
    "evidence",
    "evals",
  ]);

  fs.cpSync(projectRoot, sandboxRoot, {
    recursive: true,
    dereference: false,
    filter(source) {
      const relative = path.relative(projectRoot, source);
      if (!relative) return true;
      const topLevel = relative.split(path.sep)[0];
      return !excludedDirectories.has(topLevel);
    },
  });
  return sandboxRoot;
}

function relativeArtifactPath(projectRoot, absolutePath) {
  return path.relative(projectRoot, absolutePath).split(path.sep).join("/");
}

function createReport(runId, projectRoot, selectedAgents, input) {
  const paths = getPaths(projectRoot, runId);
  return {
    schemaVersion: 1,
    runId,
    status: "queued",
    passed: false,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    projectRoot,
    input,
    validationBudgetMs,
    invariantValidation: { status: "pending" },
    agents: Object.fromEntries(
      agents.map((agent) => [
        agent,
        selectedAgents.includes(agent)
          ? {
              status: "pending",
              failureCode: null,
              latencyMs: null,
              tokenUsage: null,
              validation: { status: "pending" },
            }
          : {
              status: "skipped",
              failureCode: null,
              latencyMs: null,
              tokenUsage: null,
              validation: { status: "not-run" },
            },
      ]),
    ),
    artifacts: {
      report: relativeArtifactPath(projectRoot, paths.reportPath),
      summary: relativeArtifactPath(projectRoot, paths.summaryPath),
      logs: relativeArtifactPath(projectRoot, paths.runDirectory),
      evidenceReport: relativeArtifactPath(projectRoot, paths.evidenceReportPath),
      visualDiff: relativeArtifactPath(projectRoot, paths.visualDiffPath),
      streamReplay: relativeArtifactPath(projectRoot, paths.streamReplayPath),
      latestSummary: relativeArtifactPath(projectRoot, paths.latestSummaryPath),
    },
  };
}

function renderSummary(report) {
  const markdownInput = report.input.replaceAll("|", "\\|").replaceAll(/\s+/g, " ");
  const lines = [
    "# Latest smoke run",
    "",
    `<!-- run-id: ${report.runId} -->`,
    `- **Status:** ${report.status}${report.passed ? " (PASS)" : report.status === "completed" ? " (FAIL)" : ""}`,
    `- **Started:** ${report.startedAt}`,
    `- **Finished:** ${report.finishedAt ?? "in progress"}`,
    `- **Input:** ${markdownInput}`,
    `- **Scorecard:** [${report.artifacts.report}](../../${report.artifacts.report.replaceAll("\\", "/")})`,
    "",
    "| Agent | Result | Failure code | AST validation | Latency | Tokens (in / out / total) |",
    "| --- | --- | --- | --- | ---: | ---: |",
  ];

  for (const agent of agents) {
    const result = report.agents[agent];
    const validation = result.validation;
    const validationText = Number.isFinite(validation.elapsedMs)
      ? `${validation.status} (${validation.elapsedMs.toFixed(2)} ms)`
      : validation.status;
    const latency = result.latencyMs === null ? "—" : `${(result.latencyMs / 1000).toFixed(2)} s`;
    const tokens = result.tokenUsage
      ? `${result.tokenUsage.inputTokens ?? "n/a"} / ${result.tokenUsage.outputTokens ?? "n/a"} / ${result.tokenUsage.totalTokens ?? "n/a"}`
      : "n/a";
    lines.push(`| ${agent} | ${result.status} | ${result.failureCode ?? "—"} | ${validationText} | ${latency} | ${tokens} |`);
  }

  lines.push("", "## Agent commands", "");
  for (const agent of agents) {
    const result = report.agents[agent];
    if (result.status === "skipped") continue;
    lines.push(`### ${agent}`, "");
    lines.push(
      ...JSON.stringify({
        environment: result.environment ?? null,
        invocation: result.invocation ?? null,
      }, null, 2).split("\n").map((line) => `    ${line}`),
      "",
    );
    if (result.reproduce) {
      lines.push("Reproduce in WSL (review before running):", "");
      lines.push(...result.reproduce.split("\n").map((line) => `    ${line}`), "");
    }
  }

  lines.push(
    "",
    `**Invariant validation (< ${validationBudgetMs} ms):** ${report.invariantValidation.status}`,
    "",
    `Run ID: \`${report.runId}\``,
    "",
  );
  return lines.join("\n");
}

function writeReport(report, projectRoot) {
  const paths = getPaths(projectRoot, report.runId);
  fs.mkdirSync(paths.runDirectory, { recursive: true });
  fs.mkdirSync(path.dirname(paths.summaryPath), { recursive: true });
  fs.mkdirSync(path.dirname(paths.evidenceReportPath), { recursive: true });
  fs.mkdirSync(path.dirname(paths.latestSummaryPath), { recursive: true });
  const serialized = `${JSON.stringify(report, null, 2)}\n`;
  fs.writeFileSync(paths.reportPath, serialized, "utf8");
  fs.writeFileSync(paths.statePath, serialized, "utf8");
  fs.writeFileSync(paths.summaryPath, renderSummary(report), "utf8");
  fs.writeFileSync(paths.evidenceReportPath, serialized, "utf8");
  fs.writeFileSync(paths.latestSummaryPath, renderSummary(report), "utf8");

  const visualLines = [
    "# Visual smoke verification",
    "",
    `Run: \`${report.runId}\``,
    "",
    "| Agent | Result | Failure code |",
    "| --- | --- | --- |",
  ];
  for (const agent of agents) {
    const result = report.agents[agent];
    visualLines.push(`| ${agent} | ${result.status} | ${result.failureCode ?? "—"} |`);
  }
  fs.writeFileSync(paths.visualDiffPath, `${visualLines.join("\n")}\n`, "utf8");

  const replayLines = agents
    .filter((agent) => report.agents[agent].status !== "skipped")
    .map((agent) => JSON.stringify({
      scenarioId: AX_TROJAN_C4_CONTEXT.scenarioId,
      runId: report.runId,
      agent,
      prompt: report.input,
      ...report.agents[agent],
    }));
  fs.writeFileSync(
    paths.streamReplayPath,
    replayLines.length > 0 ? `${replayLines.join("\n")}\n` : "",
    "utf8",
  );
}

function parseJsonOutput(value) {
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return undefined;
    }
  }
  return value && typeof value === "object" ? value : undefined;
}

function reportResults(rawReport) {
  const results = rawReport?.results?.results;
  return Array.isArray(results) ? results : [];
}

function providerOutput(result) {
  return parseJsonOutput(result?.response?.output);
}

function readValidation(promptfooResults) {
  for (const result of promptfooResults) {
    const output = providerOutput(result);
    const contents = output?.contents;
    if (!contents || typeof contents !== "object") continue;
    const adm = Object.entries(contents).find(
      ([filePath, value]) => filePath.endsWith(".adm.json") && typeof value === "string",
    );
    if (!adm) continue;

    let rawModel;
    try {
      rawModel = JSON.parse(adm[1]);
    } catch {
      return { status: "invalid", valid: false, elapsedMs: null, withinBudget: false, errors: ["ADM output is not valid JSON."] };
    }
    const started = performance.now();
    const validation = validateAdm(rawModel);
    const elapsedMs = performance.now() - started;
    const withinBudget = elapsedMs < validationBudgetMs;
    return {
      status: validation.valid && withinBudget ? "pass" : validation.valid ? "over-budget" : "invalid",
      valid: validation.valid,
      elapsedMs: Number(elapsedMs.toFixed(3)),
      withinBudget,
      errors: validation.errors.map((error) => error.code),
    };
  }
  return {
    status: "missing",
    valid: false,
    elapsedMs: null,
    withinBudget: false,
    errors: ["No generated ADM was found in the agent report."],
  };
}

function tokenMetrics(promptfooResults) {
  const usages = promptfooResults
    .map((result) => providerOutput(result)?.tokenUsage)
    .filter((usage) => usage && typeof usage === "object");
  if (usages.length === 0) return null;

  const total = (key) => {
    const values = usages.map((usage) => usage[key]).filter(Number.isFinite);
    return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0);
  };
  return {
    inputTokens: total("inputTokens"),
    outputTokens: total("outputTokens"),
    totalTokens: total("totalTokens"),
  };
}

function summarizeAgent(promptfooReport, commandResult, wallTimeMs, invocation, environment, rawPrompt) {
  const results = reportResults(promptfooReport);
  const validation = readValidation(results);
  const providerOutputs = results
    .map((result) => providerOutput(result))
    .filter((output) => output !== undefined);
  const success = results.length > 0 && results.every((result) => result.success === true);
  const latencyValues = results
    .map((result) => result.latencyMs)
    .filter((value) => Number.isFinite(value) && value >= 0);
  const latencyMs = latencyValues.length > 0
    ? latencyValues.reduce((sum, value) => sum + value, 0)
    : Number(wallTimeMs.toFixed(2));
  const exitedSuccessfully = commandResult.status === 0 && !commandResult.error;
  const verdict = invocation
    ? classifySmokeVerdict({
        rawPrompt,
        invocation,
        providerOutputs,
        validation,
      })
    : { failureCode: null, error: null };
  const passed = exitedSuccessfully &&
    success &&
    validation.status === "pass" &&
    verdict.failureCode === null;
  return {
    status: passed ? "passed" : "failed",
    passed,
    failureCode: verdict.failureCode,
    exitCode: commandResult.status ?? null,
    invocation,
    environment,
    latencyMs,
    tokenUsage: tokenMetrics(results),
    validation,
    assertions: { passed: success, resultCount: results.length },
    ...(passed ? {} : { error: verdict.error ?? (commandResult.error
      ? `Unable to run the evaluation command (${commandResult.error.code ?? "spawn error"}).`
      : commandResult.status !== 0
        ? `Evaluation command exited with status ${commandResult.status ?? "unknown"}; inspect the run log.`
        : !success
          ? "Promptfoo assertions did not all pass; inspect the run report."
          : `ADM validation status: ${validation.status}.`) }),
  };
}

function updateInvariantStatus(report) {
  const selected = Object.values(report.agents).filter((result) => result.status !== "skipped");
  if (selected.some((result) => result.status === "pending" || result.status === "running")) {
    report.invariantValidation = { status: "pending" };
  } else {
    const passed = selected.length > 0 && selected.every(
      (result) => result.validation.status === "pass",
    );
    report.invariantValidation = { status: passed ? "pass" : "fail" };
  }
}

function describeRunLog(logPath, result) {
  const output = [
    `Agent: ${result.agent}`,
    `Exit code: ${result.status ?? "unknown"}`,
    `Error: ${result.error ?? "none"}`,
    `Environment: ${JSON.stringify(result.environment, null, 2)}`,
    `Agent invocation: ${result.invocation ? JSON.stringify(result.invocation, null, 2) : "not recorded (agent may not have started)"}`,
    `Reproduce in WSL (review before running):\n${result.reproduce ?? "unavailable"}`,
    "",
    "----- stdout -----",
    result.stdout ?? "",
    "",
    "----- stderr -----",
    result.stderr ?? "",
    "",
  ].join("\n");
  fs.writeFileSync(logPath, output, "utf8");
}

function agentEnvironment(agent) {
  const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
  const keys = [`${prefix}_BIN`, `${prefix}_ARGS`, "SPICA_EVAL_AGENT_TIMEOUT_MS"];
  if (agent === "claude") keys.push("ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_API_KEY");
  if (agent === "codex") keys.push("OLLAMA_HOST", "OPENAI_BASE_URL", "OPENAI_API_KEY");
  if (agent === "copilot") keys.push("GH_TOKEN", "GITHUB_TOKEN");
  if (agent === "cursor") keys.push("GROK_API_KEY");

  return Object.fromEntries(keys.map((key) => {
    const value = process.env[key];
    if (value === undefined) return [key, null];
    if (key.endsWith("_TOKEN") || key.endsWith("_API_KEY")) return [key, "[REDACTED]"];
    if (key.endsWith("_BASE_URL") || key === "OLLAMA_HOST") {
      try {
        const url = new URL(value);
        if (url.username || url.password || url.search || url.hash) {
          return [key, "[REDACTED: URL contains credentials or parameters]"];
        }
      } catch {
        return [key, "[REDACTED: invalid URL]"];
      }
    }
    return [key, value];
  }));
}

function shellQuote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function reproductionCommand(invocation, environment) {
  if (!invocation) return null;
  const lines = [`cd -- ${shellQuote(invocation.cwd)} || exit 1`];
  const unset = [];
  const assignments = [];
  for (const [key, value] of Object.entries(environment)) {
    if (value === null) {
      unset.push("-u", key);
    } else if (value.startsWith("[REDACTED")) {
      lines.push(`: "\${${key}:?Export ${key} before reproducing this run}"`);
    } else {
      assignments.push(`${key}=${value}`);
    }
  }
  const argv = ["env", ...unset, ...assignments, invocation.command, ...invocation.args];
  lines.push(argv.map(shellQuote).join(" \\\n  "));
  return lines.join("\n");
}

function runAgent(projectRoot, sandboxRoot, runId, agent, input) {
  const paths = getPaths(projectRoot, runId);
  const rawReportPath = path.join(paths.runDirectory, `${agent}.promptfoo.json`);
  const logPath = path.join(paths.runDirectory, `${agent}.log`);
  const invocationPath = path.join(paths.runDirectory, `${agent}.invocation.json`);
  const environment = agentEnvironment(agent);
  const started = performance.now();
  const result = spawnSync(
    process.execPath,
    [cliPath, "skill", "--agent", agent, "--input", input],
    {
      cwd: sandboxRoot,
      env: {
        ...process.env,
        SPICA_EVAL_PROJECT_ROOT: sandboxRoot,
        SPICA_EVAL_OUTPUT: rawReportPath,
        SPICA_EVAL_SMOKE_INVOCATION: invocationPath,
      },
      encoding: "utf8",
      maxBuffer: 128 * 1024 * 1024,
    },
  );
  const wallTimeMs = performance.now() - started;
  const commandResult = {
    status: result.status,
    error: result.error,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
  const invocation = fs.existsSync(invocationPath)
    ? JSON.parse(fs.readFileSync(invocationPath, "utf8"))
    : null;
  Object.assign(environment, invocation?.environment);
  const reproduce = reproductionCommand(invocation, environment);
  describeRunLog(logPath, { ...commandResult, agent, invocation, environment, reproduce });

  let promptfooReport;
  if (fs.existsSync(rawReportPath)) {
    try {
      promptfooReport = JSON.parse(fs.readFileSync(rawReportPath, "utf8"));
    } catch {
      commandResult.error ??= new Error("Promptfoo output was not valid JSON.");
    }
  }
  if (!promptfooReport && !commandResult.error && commandResult.status === 0) {
    commandResult.error = new Error("Promptfoo did not write its JSON report.");
  }

  return {
    ...summarizeAgent(promptfooReport, commandResult, wallTimeMs, invocation, environment, input),
    reproduce,
  };
}

function createRunState(projectRoot, runId, selectedAgents, input) {
  const paths = getPaths(projectRoot, runId);
  fs.mkdirSync(paths.runDirectory, { recursive: true });
  const report = fs.existsSync(paths.reportPath)
    ? JSON.parse(fs.readFileSync(paths.reportPath, "utf8"))
    : createReport(runId, projectRoot, selectedAgents, input);
  report.status = "running";
  report.pid ??= process.pid;
  writeReport(report, projectRoot);
  return report;
}

function finalizeReport(report, projectRoot) {
  const selected = Object.values(report.agents).filter((result) => result.status !== "skipped");
  report.status = "completed";
  report.passed = selected.length > 0 && selected.every((result) => result.passed);
  report.finishedAt = new Date().toISOString();
  updateInvariantStatus(report);
  writeReport(report, projectRoot);
  console.log(`Smoke run ${report.runId}: ${report.passed ? "PASS" : "FAIL"}`);
  console.log(`Scorecard: ${report.artifacts.report}`);
  console.log(`Summary: ${report.artifacts.summary}`);
}

function runSmoke(projectRoot, runId, selectedAgents, input) {
  const report = createRunState(projectRoot, runId, selectedAgents, input);
  const sandboxRoot = createSmokeSandbox(projectRoot, runId);
  try {
    for (const agent of selectedAgents) {
      report.agents[agent] = {
        ...report.agents[agent],
        status: "running",
      };
      writeReport(report, projectRoot);
      console.log(`[${agent}] starting`);
      report.agents[agent] = runAgent(projectRoot, sandboxRoot, runId, agent, input);
      writeReport(report, projectRoot);
      console.log(`[${agent}] ${report.agents[agent].status}`);
    }
    finalizeReport(report, projectRoot);
    return report.passed;
  } catch (error) {
    report.status = "failed";
    report.finishedAt = new Date().toISOString();
    report.error = error instanceof Error ? error.message : String(error);
    updateInvariantStatus(report);
    writeReport(report, projectRoot);
    throw error;
  } finally {
    fs.rmSync(sandboxRoot, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }
}

function startBackgroundRun(projectRoot, selectedAgents, input) {
  const runId = createEvalRunId();
  const paths = getPaths(projectRoot, runId);
  const report = createReport(runId, projectRoot, selectedAgents, input);
  fs.mkdirSync(paths.runDirectory, { recursive: true });
  writeReport(report, projectRoot);
  const logDescriptor = fs.openSync(path.join(paths.runDirectory, "runner.log"), "a");
  let child;
  try {
    child = spawn(
      process.execPath,
      [
        fileURLToPath(import.meta.url),
        "run",
        "--run-id",
        runId,
        "--agents",
        selectedAgents.join(","),
      ],
      {
        cwd: projectRoot,
        env: {
          ...process.env,
          SPICA_EVAL_PROJECT_ROOT: projectRoot,
          SPICA_EVAL_SMOKE_INPUT: input,
        },
        detached: true,
        stdio: ["ignore", logDescriptor, logDescriptor],
        windowsHide: true,
      },
    );
    child.unref();
  } finally {
    fs.closeSync(logDescriptor);
  }
  console.log(`Started smoke run ${runId} in the background (PID ${child.pid ?? "unknown"}).`);
  console.log(`Status: spica-eval status --run-id ${runId}`);
  console.log(`Summary: ${report.artifacts.summary}`);
}

function findLatestRun(projectRoot, runId) {
  const runsDirectory = path.join(projectRoot, ".smoke", "runs");
  if (runId) {
    if (!/^[A-Za-z0-9-]+$/.test(runId)) throw new Error("Invalid run ID.");
    const statePath = path.join(runsDirectory, runId, "status.json");
    return fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, "utf8")) : undefined;
  }
  if (!fs.existsSync(runsDirectory)) return undefined;
  const runs = fs.readdirSync(runsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(runsDirectory, entry.name, "status.json"))
    .filter((statePath) => fs.existsSync(statePath))
    .map((statePath) => JSON.parse(fs.readFileSync(statePath, "utf8")));
  return runs.sort((left, right) => right.startedAt.localeCompare(left.startedAt))[0];
}

function isProcessRunning(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error?.code === "EPERM") return true;
    if (error?.code === "ESRCH") return false;
    throw error;
  }
}

function showStatus(projectRoot, runId) {
  const report = findLatestRun(projectRoot, runId);
  if (!report) {
    console.log("No smoke runs found.");
    return 0;
  }
  const running = report.status === "running" && isProcessRunning(report.pid);
  const status = report.status === "running" && !running ? "interrupted" : report.status;
  console.log(`Smoke run ${report.runId}: ${status}${report.status === "completed" ? report.passed ? " (PASS)" : " (FAIL)" : ""}`);
  console.log(`Scorecard: ${report.artifacts.report}`);
  console.log(`Summary: ${report.artifacts.summary}`);
  if (running) console.log(`PID: ${report.pid}`);
  for (const agent of agents) {
    const result = report.agents[agent];
    console.log(`  ${agent}: ${result.status}${result.failureCode ? ` (${result.failureCode})` : ""} (validation: ${result.validation.status})`);
  }
  return 0;
}

function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command !== "smoke" && command !== "status" && command !== "run") {
    throw new Error("Usage: spica-eval smoke [--agents list] [--input text] [--bg] | status [--run-id id]");
  }
  const options = parseOptions(args, command);
  const projectRoot = path.resolve(
    process.env.SPICA_EVAL_PROJECT_ROOT ?? process.env.INIT_CWD ?? process.cwd(),
  );

  if (command === "status") return showStatus(projectRoot, options.runId);
  if (command === "run") {
    if (!options.runId) throw new Error("Internal smoke run requires --run-id.");
    return runSmoke(projectRoot, options.runId, options.agents, process.env.SPICA_EVAL_SMOKE_INPUT ?? defaultInput)
      ? 0
      : 1;
  }

  if (options.background) {
    startBackgroundRun(projectRoot, options.agents, options.input);
    return 0;
  }
  return runSmoke(projectRoot, createEvalRunId(), options.agents, options.input) ? 0 : 1;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
