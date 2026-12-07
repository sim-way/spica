import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CallApiContextParams } from "promptfoo";
import { loadAxScenarios } from "./evaluator.js";
import SpicaAgentProvider, { resolveAgentCommand } from "./promptfoo-provider.js";

describe("Promptfoo agent provider configuration", () => {
  it("uses the built-in Claude CLI arguments without shell interpolation", () => {
    const prompt = "Write a file; do not execute this text";
    const invocation = resolveAgentCommand("claude", prompt, "F:\\temp\\workspace", {});

    expect(invocation.command).toBe("claude");
    expect(invocation.args).toEqual([
      "-p",
      "--output-format",
      "text",
      prompt,
    ]);
  });

  it("uses the GitHub Copilot CLI in prompt mode without shell interpolation", () => {
    const prompt = "Create the ADM; do not execute this text";
    const invocation = resolveAgentCommand("copilot", prompt, "F:\\temp\\workspace", {});

    expect(invocation.command).toBe("copilot");
    expect(invocation.args).toEqual([
      "-p",
      prompt,
      "--allow-all",
      "--no-ask-user",
      "--output-format",
      "json",
    ]);
  });

  it("accepts per-agent executable and JSON argv overrides", () => {
    const invocation = resolveAgentCommand(
      "codex",
      "Create the ADM",
      "F:\\temp\\workspace",
      {
        SPICA_EVAL_CODEX_BIN: "codex-test.exe",
        SPICA_EVAL_CODEX_ARGS: '["exec","--cd","{{workspace}}","{{prompt}}"]',
      },
    );

    expect(invocation.command).toBe("codex-test.exe");
    expect(invocation.args).toEqual([
      "exec",
      "--cd",
      "F:\\temp\\workspace",
      "Create the ADM",
    ]);
  });

  it("rejects malformed agent argv overrides and provider names", () => {
    expect(() =>
      resolveAgentCommand("claude", "prompt", ".", { SPICA_EVAL_CLAUDE_ARGS: "not-json" }),
    ).toThrow(/must be a JSON string array/);
    expect(() => new SpicaAgentProvider({ config: { agent: "unknown" } })).toThrow(
      /must be one of/,
    );
    expect(() => new SpicaAgentProvider({ config: { agent: "copilot" } })).not.toThrow();
  });

  it("runs a configured local CLI in the target project and stores its transcript separately", async () => {
    const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "spica-agent-provider-test-"));
    const envKeys = [
      "SPICA_EVAL_CLAUDE_BIN",
      "SPICA_EVAL_CLAUDE_ARGS",
      "SPICA_EVAL_SANDBOX",
      "SPICA_EVAL_PROJECT_ROOT",
      "SPICA_EVAL_FAIL_UNDER",
    ];
    const previousEnv = new Map(envKeys.map((key) => [key, process.env[key]]));
    const scenario = loadAxScenarios()[0];

    try {
      process.env.SPICA_EVAL_CLAUDE_BIN = process.execPath;
      process.env.SPICA_EVAL_CLAUDE_ARGS = JSON.stringify([
        "-e",
        "process.stdout.write(process.cwd())",
      ]);
      process.env.SPICA_EVAL_SANDBOX = sandbox;
      const projectRoot = path.join(sandbox, "target-project");
      process.env.SPICA_EVAL_PROJECT_ROOT = projectRoot;
      fs.mkdirSync(projectRoot, { recursive: true });
      process.env.SPICA_EVAL_FAIL_UNDER = "85";

      const provider = new SpicaAgentProvider({ config: { agent: "claude" } });
      const context: CallApiContextParams = {
        prompt: { raw: "fake task", label: "fake task" },
        vars: { scenarioId: scenario.id, runId: "provider-test" },
      };
      const response = await provider.callApi("fake task", context);

      expect(response.error).toBeUndefined();
      if (typeof response.output !== "string") {
        throw new Error("Provider must return its evaluation report as JSON text.");
      }
      expect(JSON.parse(response.output).passed).toBe(false);

      const transcriptPath = path.join(
        sandbox,
        "provider-test",
        "claude",
        scenario.id,
        "transcript.log",
      );
      expect(fs.readFileSync(transcriptPath, "utf8")).toContain(projectRoot);
      expect(fs.existsSync(path.join(projectRoot, ".spica"))).toBe(false);
    } finally {
      for (const key of envKeys) {
        const value = previousEnv.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      fs.rmSync(sandbox, { recursive: true, force: true });
    }
  });

  it("runs GitHub Copilot through the Spica scenario scorer", async () => {
    const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "spica-copilot-provider-test-"));
    const envKeys = [
      "SPICA_EVAL_COPILOT_BIN",
      "SPICA_EVAL_COPILOT_ARGS",
      "SPICA_EVAL_SANDBOX",
      "SPICA_EVAL_PROJECT_ROOT",
      "SPICA_EVAL_FAIL_UNDER",
    ];
    const previousEnv = new Map(envKeys.map((key) => [key, process.env[key]]));
    const scenario = loadAxScenarios()[0];

    try {
      process.env.SPICA_EVAL_COPILOT_BIN = process.execPath;
      process.env.SPICA_EVAL_COPILOT_ARGS = JSON.stringify([
        "-e",
        "process.stdout.write('fake Copilot ran')",
      ]);
      process.env.SPICA_EVAL_SANDBOX = sandbox;
      process.env.SPICA_EVAL_PROJECT_ROOT = sandbox;
      process.env.SPICA_EVAL_FAIL_UNDER = "85";

      const provider = new SpicaAgentProvider({ config: { agent: "copilot" } });
      const context: CallApiContextParams = {
        prompt: { raw: "fake task", label: "fake task" },
        vars: { scenarioId: scenario.id, runId: "copilot-provider-test" },
      };
      const response = await provider.callApi("fake task", context);

      expect(response.error).toBeUndefined();
      if (typeof response.output !== "string") {
        throw new Error("Provider must return its evaluation report as JSON text.");
      }
      expect(JSON.parse(response.output).agent).toBe("copilot");

      const transcriptPath = path.join(
        sandbox,
        "copilot-provider-test",
        "copilot",
        scenario.id,
        "transcript.log",
      );
      expect(fs.readFileSync(transcriptPath, "utf8")).toContain("fake Copilot ran");
    } finally {
      for (const key of envKeys) {
        const value = previousEnv.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      fs.rmSync(sandbox, { recursive: true, force: true });
    }
  });

  it("terminates a running agent when Promptfoo aborts the provider call", async () => {
    const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "spica-agent-abort-test-"));
    const envKeys = [
      "SPICA_EVAL_CLAUDE_BIN",
      "SPICA_EVAL_CLAUDE_ARGS",
      "SPICA_EVAL_SANDBOX",
      "SPICA_EVAL_PROJECT_ROOT",
      "SPICA_EVAL_FAIL_UNDER",
    ];
    const previousEnv = new Map(envKeys.map((key) => [key, process.env[key]]));
    const scenario = loadAxScenarios()[0];

    try {
      process.env.SPICA_EVAL_CLAUDE_BIN = process.execPath;
      process.env.SPICA_EVAL_CLAUDE_ARGS = JSON.stringify([
        "-e",
        "setInterval(() => {}, 1000)",
      ]);
      process.env.SPICA_EVAL_SANDBOX = sandbox;
      process.env.SPICA_EVAL_FAIL_UNDER = "85";

      const provider = new SpicaAgentProvider({ config: { agent: "claude" } });
      const context: CallApiContextParams = {
        prompt: { raw: "fake task", label: "fake task" },
        vars: { scenarioId: scenario.id, runId: "abort-test" },
      };
      const abortController = new AbortController();
      const responsePromise = provider.callApi("fake task", context, {
        abortSignal: abortController.signal,
      });
      setTimeout(() => abortController.abort(), 50);
      const response = await responsePromise;

      expect(response.error).toContain("Agent execution was aborted");
    } finally {
      for (const key of envKeys) {
        const value = previousEnv.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      fs.rmSync(sandbox, { recursive: true, force: true });
    }
  });
});
