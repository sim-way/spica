import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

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
