import fs from "node:fs";
import path from "node:path";
import spawn from "cross-spawn";
import type {
  ApiProvider,
  CallApiContextParams,
  CallApiOptionsParams,
  ProviderOptions,
  ProviderResponse,
} from "promptfoo";
import {
  AX_AGENTS,
  defaultAxProjectRoot,
  defaultAxSandbox,
  evaluateAxScenario,
  loadAxScenarios,
  type AxAgent,
} from "./evaluator.js";

const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;

const DEFAULT_COMMANDS: Record<AxAgent, { command: string; args: string[] }> = {
  claude: {
    command: "claude",
    args: ["-p", "--output-format", "text", "{{prompt}}"],
  },
  cursor: {
    command: "agent",
    args: ["-p", "--output-format", "text", "{{prompt}}"],
  },
  codex: {
    command: "codex",
    args: ["exec", "--full-auto", "{{prompt}}"],
  },
  copilot: {
    command: "copilot",
    args: ["-p", "{{prompt}}", "--allow-all", "--no-ask-user", "--output-format", "json"],
  },
};

interface AgentCommand {
  command: string;
  args: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requiredString(vars: Record<string, string | object>, key: string): string {
  const value = vars[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Promptfoo test variable "${key}" must be a non-empty string.`);
  }
  return value;
}

function resolveAgentCommand(
  agent: AxAgent,
  prompt: string,
  workspace: string,
  env: NodeJS.ProcessEnv = process.env,
): AgentCommand {
  const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
  const command = env[`${prefix}_BIN`] || DEFAULT_COMMANDS[agent].command;
  if (command.trim().length === 0) {
    throw new Error(`${prefix}_BIN must be a non-empty executable path.`);
  }

  let args = DEFAULT_COMMANDS[agent].args;
  const configuredArgs = env[`${prefix}_ARGS`];
  if (configuredArgs) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(configuredArgs);
    } catch (error) {
      throw new Error(
        `${prefix}_ARGS must be a JSON string array: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (!Array.isArray(parsed) || parsed.some((arg) => typeof arg !== "string")) {
      throw new Error(`${prefix}_ARGS must be a JSON string array.`);
    }
    args = parsed;
  }

  return {
    command,
    args: args.map((arg) => arg.replaceAll("{{prompt}}", prompt).replaceAll("{{workspace}}", workspace)),
  };
}

function getTimeout(env: NodeJS.ProcessEnv = process.env): number {
  const value = env.SPICA_EVAL_AGENT_TIMEOUT_MS;
  if (value === undefined) return DEFAULT_TIMEOUT_MS;
  const timeoutMs = Number(value);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error("SPICA_EVAL_AGENT_TIMEOUT_MS must be a positive integer.");
  }
  return timeoutMs;
}

function runAgentCommand(
  invocation: AgentCommand,
  workspace: string,
  transcriptPath: string,
  timeoutMs: number,
  abortSignal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (abortSignal?.aborted) {
      reject(new Error("Agent execution was aborted."));
      return;
    }

    const child = spawn(invocation.command, invocation.args, {
      cwd: workspace,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
    });
    let stdout = "";
    let stderr = "";
    let outputBytes = 0;
    let executionError: Error | undefined;
    let settled = false;

    const appendOutput = (target: "stdout" | "stderr", chunk: Buffer) => {
      outputBytes += chunk.byteLength;
      if (outputBytes > MAX_OUTPUT_BYTES) {
        executionError = new Error(`Agent output exceeded ${MAX_OUTPUT_BYTES} bytes.`);
        child.kill();
        return;
      }
      if (target === "stdout") stdout += chunk.toString("utf8");
      else stderr += chunk.toString("utf8");
    };

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      abortSignal?.removeEventListener("abort", onAbort);
      try {
        fs.writeFileSync(transcriptPath, `${stdout}\n${stderr}`, "utf8");
      } catch (writeError) {
        reject(writeError);
        return;
      }
      if (error) reject(error);
      else resolve();
    };

    const onAbort = () => {
      executionError = new Error("Agent execution was aborted.");
      child.kill();
    };
    const timer = setTimeout(() => {
      executionError = new Error(`Agent command exceeded timeout (${timeoutMs} ms).`);
      child.kill();
    }, timeoutMs);

    abortSignal?.addEventListener("abort", onAbort, { once: true });
    if (abortSignal?.aborted) onAbort();
    child.stdout?.on("data", (chunk: Buffer) => appendOutput("stdout", chunk));
    child.stderr?.on("data", (chunk: Buffer) => appendOutput("stderr", chunk));
    child.once("error", (error) => {
      finish(new Error(`Unable to start "${invocation.command}": ${error.message}`));
    });
    child.once("close", (code) => {
      if (executionError) {
        finish(executionError);
      } else if (code !== 0) {
        const detail = stderr.trim().slice(-1000);
        finish(new Error(`Agent command exited with code ${code}${detail ? `: ${detail}` : "."}`));
      } else {
        finish();
      }
    });
  });
}

function isAgent(value: unknown): value is AxAgent {
  return typeof value === "string" && (AX_AGENTS as readonly string[]).includes(value);
}

export default class SpicaAgentProvider implements ApiProvider {
  private readonly agent: AxAgent;

  constructor(options: ProviderOptions) {
    const config = isRecord(options.config) ? options.config : {};
    if (!isAgent(config.agent)) {
      throw new Error(`Provider config "agent" must be one of: ${AX_AGENTS.join(", ")}.`);
    }
    this.agent = config.agent;
  }

  id(): string {
    return `spica-agent:${this.agent}`;
  }

  async callApi(
    prompt: string,
    context?: CallApiContextParams,
    options?: CallApiOptionsParams,
  ): Promise<ProviderResponse> {
    try {
      if (!context) throw new Error("Promptfoo provider context is required.");
      const scenarioId = requiredString(context.vars, "scenarioId");
      const runId = requiredString(context.vars, "runId");
      if (!/^[A-Za-z0-9._-]+$/.test(runId)) {
        throw new Error("Promptfoo test variable \"runId\" contains unsupported characters.");
      }
      const scenario = loadAxScenarios().find((candidate) => candidate.id === scenarioId);
      if (!scenario) throw new Error(`Unknown AX scenario "${scenarioId}".`);

      const sandboxPath = path.join(defaultAxSandbox(), runId, this.agent, scenario.id);
      const projectRoot = defaultAxProjectRoot();
      fs.mkdirSync(sandboxPath, { recursive: true });
      const failUnder = Number(process.env.SPICA_EVAL_FAIL_UNDER ?? 85);
      if (!Number.isFinite(failUnder) || failUnder < 0 || failUnder > 100) {
        throw new Error("SPICA_EVAL_FAIL_UNDER must be a number from 0 to 100.");
      }
      const invocation = resolveAgentCommand(this.agent, prompt, projectRoot);
      await runAgentCommand(
        invocation,
        projectRoot,
        path.join(sandboxPath, "transcript.log"),
        getTimeout(),
        options?.abortSignal,
      );

      const result = evaluateAxScenario(scenario, this.agent, projectRoot);
      return {
        output: JSON.stringify({
          ...result,
          passed: result.score >= failUnder,
          failUnder,
          sandboxPath,
          projectRoot,
        }),
        metadata: { sandboxPath, scenarioId, agent: this.agent, projectRoot },
      };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

export { resolveAgentCommand };
