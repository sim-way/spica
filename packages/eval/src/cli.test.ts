import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { projectSystemContextDiagram, validateAdm } from "@simway/spica";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("spica-eval build metadata", () => {
  it("prints the generated build datetime", () => {
    execFileSync(process.execPath, [path.join(packageRoot, "scripts", "write-build-info.mjs")]);
    const buildInfo = JSON.parse(
      fs.readFileSync(path.join(packageRoot, "dist", "build-info.json"), "utf8"),
    );
    const output = execFileSync(
      process.execPath,
      [path.join(packageRoot, "bin", "spica-eval.mjs"), "--help"],
      { cwd: packageRoot, encoding: "utf8" },
    );

    expect(output).toContain(`Build datetime (UTC): ${buildInfo.builtAt}`);
  });
});

describe("spica-eval skill startup", () => {
  it("routes Spica CLI outputs to a per-run directory without changing the prompt", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-output-"));
    const prompt = "Draw a C4 system context diagram";
    const coreCli = path.resolve(packageRoot, "../core/dist/cli.js");
    const fakeAgent = [
      "const fs = require('node:fs');",
      "const cp = require('node:child_process');",
      "fs.writeFileSync('prompt.txt', process.argv[1]);",
      "fs.writeFileSync('output-path.txt', process.env.SPICA_OUTPUT_DIR);",
      "cp.execFileSync(process.execPath, [process.env.SPICA_TEST_CLI, 'new', 'Example']);",
      "cp.execFileSync(process.execPath, [process.env.SPICA_TEST_CLI, 'build']);",
      "console.log(JSON.stringify({ type: 'tool_call', toolName: 'skill', arguments: { skill: 'spica-architect' } }));",
    ].join("\n");
    try {
      const result = spawnSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "skill", "--agent", "claude", "--input", prompt],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CLAUDE_BIN: process.execPath,
            SPICA_EVAL_CLAUDE_ARGS: JSON.stringify(["-e", fakeAgent, "{{prompt}}"]),
            SPICA_TEST_CLI: coreCli,
          },
          timeout: 120_000,
        },
      );
      expect(result.error).toBeUndefined();
      expect(result.status, result.stderr || result.stdout).toBe(0);
      expect(fs.readFileSync(path.join(projectRoot, "prompt.txt"), "utf8")).toBe(prompt);
      const output = fs.readFileSync(path.join(projectRoot, "output-path.txt"), "utf8");
      expect(output.startsWith(path.join(projectRoot, ".spica-eval", "skill-runs") + path.sep)).toBe(true);
      expect(fs.existsSync(path.join(output, "Example.adm.json"))).toBe(true);
      expect(fs.existsSync(path.join(output, "docs", "diagrams", "system-context.mmd"))).toBe(true);
      expect(fs.existsSync(path.join(projectRoot, ".spica"))).toBe(false);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  }, 120_000);

  it.each(["claude", "codex", "cursor", "copilot"])(
    "passes the exact --input prompt to %s and checks run artifacts",
    (agent) => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), `spica-eval-${agent}-input-`));
      const prompt = "Draw a C4 \"system context\" diagram with {{workspace}} and $&\nSecond line";
      const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
      const fakeAgent = [
        "const fs = require('node:fs');",
        "const path = require('node:path');",
        "fs.writeFileSync('prompt.txt', process.argv[1]);",
        "const output = process.env.SPICA_OUTPUT_DIR;",
        "fs.mkdirSync(path.join(output, 'docs', 'diagrams'), { recursive: true });",
        "fs.writeFileSync(path.join(output, 'Example.adm.json'), '{}');",
        "fs.writeFileSync(path.join(output, 'docs', 'diagrams', 'system-context.mmd'), 'flowchart TD');",
        "console.log(JSON.stringify({ type: 'tool_call', toolName: 'skill', arguments: { skill: 'spica-architect' } }));",
      ].join("\n");
      try {
        const result = spawnSync(
          process.execPath,
          [path.join(packageRoot, "bin", "spica-eval.mjs"), "skill", "--agent", agent, "--input", prompt],
          {
            cwd: projectRoot,
            encoding: "utf8",
            env: {
              ...process.env,
              SPICA_EVAL_PROJECT_ROOT: projectRoot,
              [`${prefix}_BIN`]: process.execPath,
              [`${prefix}_ARGS`]: JSON.stringify(["-e", fakeAgent, "{{prompt}}"]),
            },
            timeout: 120_000,
          },
        );
        expect(result.error).toBeUndefined();
        expect(result.status, result.stderr || result.stdout).toBe(0);
        expect(fs.readFileSync(path.join(projectRoot, "prompt.txt"), "utf8")).toBe(prompt);
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    },
    120_000,
  );

  it("fails a pure-input evaluation when the agent writes an ADM outside the run directory", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-misplaced-"));
    const fakeAgent = [
      "const fs = require('node:fs');",
      "fs.mkdirSync('.spica', { recursive: true });",
      "fs.writeFileSync('.spica/stray.adm.json', '{}');",
      "fs.mkdirSync('docs/diagrams', { recursive: true });",
      "fs.writeFileSync('docs/diagrams/system-context.mmd', 'flowchart TD');",
      "console.log(JSON.stringify({ type: 'tool_call', toolName: 'skill', arguments: { skill: 'spica-architect' } }));",
    ].join("\n");
    try {
      const result = spawnSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "skill", "--agent", "copilot", "--input", "Draw a C4 system context diagram"],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_COPILOT_BIN: process.execPath,
            SPICA_EVAL_COPILOT_ARGS: JSON.stringify(["-e", fakeAgent]),
          },
          timeout: 120_000,
        },
      );
      expect(result.error).toBeUndefined();
      expect(result.status, result.stderr + result.stdout).toBe(100);
      const historyDir = path.join(projectRoot, ".spica-eval", "history");
      const reportPath = path.join(historyDir, fs.readdirSync(historyDir)[0]);
      expect(fs.readFileSync(reportPath, "utf8")).toContain("stray.adm.json");
      expect(fs.existsSync(path.join(projectRoot, ".spica", "stray.adm.json"))).toBe(true);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  }, 120_000);

  it.each(["claude", "codex", "cursor", "copilot"])(
    "keeps %s Spica outputs under the local eval directory",
    (agent) => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), `spica-eval-${agent}-skill-`));
      const markerPath = path.join(projectRoot, "agent-run.json");
      const sourcePath = path.join(projectRoot, "src", "domain.ts");
      const agentPrefix = `SPICA_EVAL_${agent.toUpperCase()}`;
      const fakeAgent = [
        "const fs = require('node:fs');",
        "const path = require('node:path');",
        "const root = process.cwd();",
        "const output = process.env.SPICA_EVAL_SKILL_OUTPUT;",
        "const outputRoot = path.resolve(root, output);",
        "fs.writeFileSync(process.env.SPICA_EVAL_TEST_MARKER, JSON.stringify({ root, output, agent: process.env.SPICA_EVAL_SKILL_AGENT, sourceExists: fs.existsSync(path.join(root, 'src', 'domain.ts')) }));",
        "fs.mkdirSync(path.join(outputRoot, 'docs', 'diagrams'), { recursive: true });",

        "fs.writeFileSync(path.join(outputRoot, 'SkillCheck.adm.json'), '{}');",
        "fs.writeFileSync(path.join(outputRoot, 'docs', 'diagrams', 'system-context.mmd'), 'flowchart TD');",
        "process.stdout.write(JSON.stringify({ type: 'tool.execution_start', data: { toolName: 'skill', arguments: { skill: 'spica-architect' } } }) + '\\n');",
      ].join("\n");

      fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
      fs.writeFileSync(sourcePath, "export const domain = 'example';");
      try {
        const result = spawnSync(
          process.execPath,
          [path.join(packageRoot, "bin", "spica-eval.mjs"), "skill", "--agent", agent],
          {
            cwd: projectRoot,
            encoding: "utf8",
            env: {
              ...process.env,
              SPICA_EVAL_PROJECT_ROOT: projectRoot,
              SPICA_EVAL_TEST_MARKER: markerPath,
              [`${agentPrefix}_BIN`]: process.execPath,
              [`${agentPrefix}_ARGS`]: JSON.stringify(["-e", fakeAgent]),
            },
            timeout: 120_000,
          },
        );

        expect(result.error).toBeUndefined();
        expect(result.status, result.stderr).toBe(0);

        const agentRun = JSON.parse(fs.readFileSync(markerPath, "utf8"));
        expect(agentRun.root).toBe(projectRoot);
        expect(agentRun.agent).toBe(agent);
        expect(agentRun.sourceExists).toBe(true);
        expect(agentRun.output).toMatch(
          new RegExp(`^\\.spica-eval[\\\\/]+skill-runs[\\\\/]+${agent}-`),
        );
        expect(fs.existsSync(path.join(projectRoot, ".spica"))).toBe(false);

        const generatedOutput = path.join(projectRoot, agentRun.output);
        expect(fs.existsSync(path.join(generatedOutput, "SkillCheck.adm.json"))).toBe(true);
        expect(fs.existsSync(path.join(generatedOutput, "docs", "diagrams", "system-context.mmd"))).toBe(true);

        const historyDirectory = path.join(projectRoot, ".spica-eval", "history");
        const reports = fs.readdirSync(historyDirectory).filter((entry) => entry.endsWith(".json"));
        expect(reports).toHaveLength(1);
        expect(reports[0]).toContain(`skill-${agent}-`);
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    },
    120_000,
  );

  it("reports a missing agent CLI before starting Promptfoo", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-missing-cli-"));

    try {
      const result = spawnSync(
        process.execPath,
        [
          path.join(packageRoot, "bin", "spica-eval.mjs"),
          "skill",
          "--agent",
          "codex",
          "--input",
          "Draw a C4 system context diagram",
        ],
        {
          cwd: packageRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CODEX_BIN: "spica-codex-cli-that-does-not-exist",
          },
        },
      );

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        'Codex CLI "spica-codex-cli-that-does-not-exist" was not found.',
      );
      expect(result.stderr).toContain("ensure it is on PATH");
      expect(result.stderr).toContain("set SPICA_EVAL_CODEX_BIN to its full executable path");
      expect(result.stderr).toContain(
        "The skill check did not start, so no evaluation assertions ran.",
      );
      expect(result.stdout).not.toContain("Cache is disabled.");
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it.each(["stderr", "stdout"])(
    "reports a failed agent version check with its %s before starting Promptfoo",
    (outputStream) => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-broken-cli-"));
      const isWindows = process.platform === "win32";
      const agentPath = path.join(projectRoot, isWindows ? "broken-agent.cmd" : "broken-agent");

      try {
        fs.writeFileSync(
          agentPath,
          isWindows
            ? `@echo off\r\necho no platform package found${outputStream === "stderr" ? " 1>&2" : ""}\r\nexit /b 1\r\n`
            : `#!/bin/sh\nprintf 'no platform package found\\n'${outputStream === "stderr" ? " >&2" : ""}\nexit 1\n`,
          { mode: 0o755 },
        );
        const result = spawnSync(
          process.execPath,
          [path.join(packageRoot, "bin", "spica-eval.mjs"), "skill", "--agent", "copilot"],
          {
            cwd: packageRoot,
            encoding: "utf8",
            env: {
              ...process.env,
              SPICA_EVAL_PROJECT_ROOT: projectRoot,
              SPICA_EVAL_COPILOT_BIN: agentPath,
            },
          },
        );

        expect(result.status).toBe(1);
        expect(result.stderr).toContain("failed its --version check: exited with code 1");
        expect(result.stderr).toContain("no platform package found");
        expect(result.stderr).toContain("The skill check did not start");
        expect(result.stdout).not.toContain("Cache is disabled.");
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    },
  );
});

describe("spica-eval smoke runner", () => {
  it("writes deterministic failure codes and canonical evidence for a no-skill response", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-no-skill-"));
    try {
      const result = spawnSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "smoke", "--agents", "claude"],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CLAUDE_BIN: process.execPath,
            SPICA_EVAL_CLAUDE_ARGS: JSON.stringify(["-e", "process.stdout.write('conversational response')", "{{prompt}}"]),
          },
        },
      );
      expect(result.status).toBe(1);
      const scorecardFile = fs.readdirSync(path.join(projectRoot, ".smoke")).find((entry) => entry.endsWith(".json"));
      const scorecard = JSON.parse(fs.readFileSync(path.join(projectRoot, ".smoke", scorecardFile!), "utf8"));
      expect(scorecard.agents.claude.failureCode).toBe("E_NO_SKILL_TRIGGER");
      expect(fs.existsSync(path.join(projectRoot, "evidence", "smoke", `${scorecard.runId}.json`))).toBe(true);
      expect(fs.existsSync(path.join(projectRoot, "evidence", "smoke", "visual_diff.md"))).toBe(true);
      expect(fs.existsSync(path.join(projectRoot, "evidence", "smoke", "stream_replay.jsonl"))).toBe(true);
      expect(fs.existsSync(path.join(projectRoot, "evals", "results", "LATEST_SMOKE.md"))).toBe(true);
      const status = execFileSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "status"],
        { cwd: projectRoot, encoding: "utf8", env: { ...process.env, SPICA_EVAL_PROJECT_ROOT: projectRoot } },
      );
      expect(status).toContain("E_NO_SKILL_TRIGGER");
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    }
  });

  it("classifies tampered subprocess prompts with E_INPUT_TAMPERED", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-tampered-"));
    try {
      const result = spawnSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "smoke", "--agents", "claude"],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CLAUDE_BIN: process.execPath,
            SPICA_EVAL_CLAUDE_ARGS: JSON.stringify(["-e", "process.stdout.write('done')", "{{prompt}} appended"]),
          },
        },
      );
      expect(result.status).toBe(1);
      const scorecardFile = fs.readdirSync(path.join(projectRoot, ".smoke")).find((entry) => entry.endsWith(".json"));
      const scorecard = JSON.parse(fs.readFileSync(path.join(projectRoot, ".smoke", scorecardFile!), "utf8"));
      expect(scorecard.agents.claude.failureCode).toBe("E_INPUT_TAMPERED");
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    }
  });

  it("classifies malformed generated ADM content with E_AST_INVALID", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-invalid-adm-"));
    try {
      const fakeAgent = [
        "const fs=require('node:fs');",
        "const path=require('node:path');",
        "const output=process.env.SPICA_EVAL_SKILL_OUTPUT;",
        "fs.mkdirSync(output,{recursive:true});",
        "fs.writeFileSync(path.join(output,'Invalid.adm.json'),'{}');",
      ].join("");
      const result = spawnSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "smoke", "--agents", "claude"],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CLAUDE_BIN: process.execPath,
            SPICA_EVAL_CLAUDE_ARGS: JSON.stringify(["-e", fakeAgent, "{{prompt}}"]),
          },
        },
      );
      expect(result.status).toBe(1);
      const scorecardFile = fs.readdirSync(path.join(projectRoot, ".smoke")).find((entry) => entry.endsWith(".json"));
      const scorecard = JSON.parse(fs.readFileSync(path.join(projectRoot, ".smoke", scorecardFile!), "utf8"));
      expect(scorecard.agents.claude.failureCode).toBe("E_AST_INVALID");
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    }
  });

  it("scores a valid generated ADM and records agent token metrics", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-smoke-pass-"));
    const admPath = path.join(packageRoot, "..", "core", "test", "fixtures", "canonical-library.adm.json");
    const admText = fs.readFileSync(admPath, "utf8");
    const validation = validateAdm(JSON.parse(admText));
    if (!validation.model) throw new Error("The canonical fixture must produce a valid ADM model.");
    const diagram = projectSystemContextDiagram(validation.model);
    const fakeAgent = [
      "const fs = require('node:fs');",
      "const path = require('node:path');",
      "const output = process.env.SPICA_EVAL_SKILL_OUTPUT;",
      "fs.mkdirSync(path.join(output, 'docs', 'diagrams'), { recursive: true });",
      `fs.writeFileSync(path.join(output, 'Library.adm.json'), ${JSON.stringify(admText)});`,
      `fs.writeFileSync(path.join(output, 'docs', 'diagrams', 'system-context.mmd'), ${JSON.stringify(diagram)});`,
      "process.stdout.write(JSON.stringify({ type: 'tool.execution_start', data: { toolName: 'skill', arguments: { skill: 'spica-architect' } } }) + '\\n');",
      "process.stdout.write(JSON.stringify({ type: 'result', usage: { input_tokens: 321, output_tokens: 87 } }) + '\\n');",
    ].join("\n");

    try {
      const result = spawnSync(
        process.execPath,
        [
          path.join(packageRoot, "bin", "spica-eval.mjs"),
          "smoke",
          "--agents",
          "claude",
          "--input",
          "Draw a C4 'system' context diagram with {{workspace}} and $&",
        ],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CLAUDE_BIN: process.execPath,
            SPICA_EVAL_CLAUDE_ARGS: JSON.stringify(["-e", fakeAgent, "{{prompt}}", "{{workspace}}"]),
            ANTHROPIC_AUTH_TOKEN: "test-environment-secret",
            ANTHROPIC_BASE_URL: "http://127.0.0.1:11434",
            UNRELATED_SMOKE_TEST_SECRET: "unrelated-environment-secret",
          },
        },
      );

      expect(result.status, result.stderr).toBe(0);
      const smokeDirectory = path.join(projectRoot, ".smoke");
      const scorecardName = fs.readdirSync(smokeDirectory).find((entry) => entry.endsWith(".json"));
      expect(scorecardName).toBeDefined();
      const scorecard = JSON.parse(fs.readFileSync(path.join(smokeDirectory, scorecardName!), "utf8"));
      expect(scorecard.passed).toBe(true);
      expect(scorecard.agents.claude.validation.status).toBe("pass");
      expect(scorecard.agents.claude.validation.elapsedMs).toBeLessThan(50);
      expect(scorecard.agents.claude.tokenUsage).toEqual({
        inputTokens: 321,
        outputTokens: 87,
        totalTokens: 408,
      });
      const invocation = scorecard.agents.claude.invocation;
      const skillOutput = path.join(projectRoot, invocation.environment.SPICA_EVAL_SKILL_OUTPUT);
      expect(invocation.command).toBe(process.execPath);
      expect(invocation.cwd).toBe(projectRoot);
      expect(invocation.args.slice(0, 2)).toEqual(["-e", fakeAgent]);
      expect(invocation.args[2]).toBe("Draw a C4 'system' context diagram with {{workspace}} and $&");
      expect(invocation.args[3]).toBe(projectRoot);
      expect(invocation.environment.SPICA_EVAL_SKILL_OUTPUT).toMatch(
        /^\.spica-eval[\\/]+skill-runs[\\/]+claude-/,
      );
      expect(fs.existsSync(path.join(skillOutput, "Library.adm.json"))).toBe(true);
      expect(fs.existsSync(path.join(skillOutput, "docs", "diagrams", "system-context.mmd"))).toBe(true);
      expect(fs.existsSync(path.join(projectRoot, ".spica"))).toBe(false);
      expect(scorecard.agents.claude.environment).toMatchObject({
        SPICA_EVAL_CLAUDE_BIN: process.execPath,
        SPICA_EVAL_CLAUDE_ARGS: JSON.stringify(["-e", fakeAgent, "{{prompt}}", "{{workspace}}"]),
        ANTHROPIC_BASE_URL: "http://127.0.0.1:11434",
        ANTHROPIC_AUTH_TOKEN: "[REDACTED]",
      });
      expect(scorecard.agents.claude.environment).not.toHaveProperty("UNRELATED_SMOKE_TEST_SECRET");
      const log = fs.readFileSync(
        path.join(projectRoot, scorecard.artifacts.logs, "claude.log"),
        "utf8",
      );
      const summary = fs.readFileSync(path.join(projectRoot, scorecard.artifacts.summary), "utf8");
      expect(log).toContain(JSON.stringify(invocation, null, 2));
      expect(summary).toContain("## Agent commands");
      expect(summary).toContain("Draw a C4 'system' context diagram");
      expect(summary).toContain("ANTHROPIC_BASE_URL");
      expect(summary).toContain("[REDACTED]");
      expect(scorecard.agents.claude.reproduce).toContain("Export ANTHROPIC_AUTH_TOKEN");
      expect(scorecard.agents.claude.reproduce).toContain("'\\''system'\\''");
      expect(JSON.stringify(scorecard)).not.toContain("test-environment-secret");
      expect(log).not.toContain("test-environment-secret");
      expect(summary).not.toContain("test-environment-secret");
      if (process.platform !== "win32") {
        const replay = spawnSync("bash", ["-c", scorecard.agents.claude.reproduce], {
          encoding: "utf8",
          env: { ...process.env, ANTHROPIC_AUTH_TOKEN: "test-environment-secret" },
        });
        expect(replay.status, replay.stderr).toBe(0);
        expect(replay.stdout).toContain("tool.execution_start");
      }
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("writes a failed scorecard and exposes it through status when an agent CLI is missing", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-smoke-"));

    try {
      const result = spawnSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "smoke", "--agents", "claude"],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CLAUDE_BIN: "spica-smoke-cli-that-does-not-exist",
          },
        },
      );

      expect(result.status, result.stderr).toBe(1);
      const smokeDirectory = path.join(projectRoot, ".smoke");
      const scorecardName = fs.readdirSync(smokeDirectory).find((entry) => entry.endsWith(".json"));
      expect(scorecardName).toBeDefined();

      const scorecard = JSON.parse(fs.readFileSync(path.join(smokeDirectory, scorecardName!), "utf8"));
      expect(scorecard.status).toBe("completed");
      expect(scorecard.passed).toBe(false);
      expect(scorecard.agents.claude.status).toBe("failed");
      expect(scorecard.agents.claude.invocation).toBeNull();
      expect(scorecard.agents.codex.status).toBe("skipped");
      expect(scorecard.artifacts.summary).toBe(".smoke/LATEST_SMOKE.md");
      expect(fs.existsSync(path.join(projectRoot, scorecard.artifacts.summary))).toBe(true);
      const log = fs.readFileSync(path.join(projectRoot, scorecard.artifacts.logs, "claude.log"), "utf8");
      expect(log).toContain("Agent invocation: not recorded");

      const status = execFileSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "status"],
        { cwd: projectRoot, encoding: "utf8", env: { ...process.env, SPICA_EVAL_PROJECT_ROOT: projectRoot } },
      );
      expect(status).toContain(scorecard.runId);
      expect(status).toContain("claude: failed");
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("records the attempted invocation when the agent exits unsuccessfully", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-smoke-failed-agent-"));

    try {
      const result = spawnSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "smoke", "--agents", "codex"],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CODEX_BIN: process.execPath,
            SPICA_EVAL_CODEX_ARGS: JSON.stringify(["-e", "process.exit(42)", "{{prompt}}"]),
          },
        },
      );
      expect(result.status, result.stderr).toBe(1);
      const smokeDirectory = path.join(projectRoot, ".smoke");
      const scorecardName = fs.readdirSync(smokeDirectory).find((entry) => entry.endsWith(".json"));
      expect(scorecardName).toBeDefined();
      const scorecard = JSON.parse(fs.readFileSync(path.join(smokeDirectory, scorecardName!), "utf8"));
      expect(scorecard.agents.codex.status).toBe("failed");
      expect(scorecard.agents.codex.invocation.command).toBe(process.execPath);
      expect(scorecard.agents.codex.invocation.args.slice(0, 2)).toEqual(["-e", "process.exit(42)"]);
      expect(scorecard.agents.codex.invocation.args[2]).toContain("Draw a C4 system context diagram");
      const log = fs.readFileSync(path.join(projectRoot, scorecard.artifacts.logs, "codex.log"), "utf8");
      expect(log).toContain('"process.exit(42)"');
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("runs detached smoke jobs and makes their completion inspectable", async () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-smoke-bg-"));

    try {
      const start = spawnSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "smoke", "--agents", "claude", "--bg"],
        {
          cwd: projectRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_CLAUDE_BIN: "spica-smoke-cli-that-does-not-exist",
          },
        },
      );
      expect(start.status, start.stderr).toBe(0);
      const runId = start.stdout.match(/Started smoke run ([A-Za-z0-9-]+)/)?.[1];
      expect(runId).toBeDefined();

      const statePath = path.join(
        projectRoot,
        ".smoke",
        "runs",
        runId!,
        "status.json",
      );
      let state;
      for (let attempt = 0; attempt < 50; attempt += 1) {
        if (fs.existsSync(statePath)) {
          state = JSON.parse(fs.readFileSync(statePath, "utf8"));
          if (state.status === "completed" || state.status === "failed") break;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      expect(state?.status).toBe("completed");
      const status = execFileSync(
        process.execPath,
        [path.join(packageRoot, "bin", "spica-eval.mjs"), "status", "--run-id", runId!],
        { cwd: projectRoot, encoding: "utf8", env: { ...process.env, SPICA_EVAL_PROJECT_ROOT: projectRoot } },
      );
      expect(status).toContain(`${runId}: completed (FAIL)`);
      expect(fs.existsSync(path.join(projectRoot, ".smoke", "LATEST_SMOKE.md"))).toBe(true);
    } finally {
      fs.rmSync(projectRoot, {
        recursive: true,
        force: true,
        maxRetries: 20,
        retryDelay: 100,
      });
    }
  });
});
