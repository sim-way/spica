import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const scriptPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../scripts/promptfoo-agent-skill.cjs",
);

const traceByAgent = {
  claude: {
    type: "assistant",
    message: {
      content: [{
        type: "tool_use",
        name: "Skill",
        input: { skill: "spica-architect" },
      }],
    },
  },
  codex: {
    type: "item.completed",
    item: {
      type: "command_execution",
      command: "cat ~/.agents/skills/spica-architect/SKILL.md",
    },
  },
  cursor: {
    type: "tool_call",
    toolName: "skill",
    arguments: { skill: "spica-architect" },
  },
  copilot: {
    type: "tool.execution_start",
    data: {
      toolName: "skill",
      arguments: { skill: "spica-architect" },
    },
  },
};

function runSkillCheck(agent: string, projectRoot: string, event: object) {
  const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
  const output = execFileSync(
    process.execPath,
    [scriptPath, "Use the spica-architect skill"],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        SPICA_EVAL_PROJECT_ROOT: projectRoot,
        SPICA_EVAL_SKILL_AGENT: agent,
        [`${prefix}_BIN`]: process.execPath,
        [`${prefix}_ARGS`]: JSON.stringify([
          "-e",
          `process.stdout.write(${JSON.stringify(`${JSON.stringify(event)}\n`)})`,
        ]),
      },
    },
  );
  return JSON.parse(output.trim());
}

describe("agent skill-trigger check", () => {
  it("reports only created or modified artifacts for pure inputs", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-pure-artifacts-"));
    try {
      fs.mkdirSync(path.join(projectRoot, ".spica"), { recursive: true });
      fs.writeFileSync(path.join(projectRoot, ".spica", "old.adm.json"), "old");
      fs.writeFileSync(path.join(projectRoot, ".spica", "changed.adm.json"), "old");
      fs.mkdirSync(path.join(projectRoot, ".spica-eval"), { recursive: true });
      const result = execFileSync(process.execPath, [scriptPath, "ignored"], {
        encoding: "utf8",
        env: {
          ...process.env,
          SPICA_EVAL_PROJECT_ROOT: projectRoot,
          SPICA_EVAL_PURE_INPUT: "1",
          SPICA_EVAL_INPUT: "Draw a C4 system context diagram",
          SPICA_EVAL_SKILL_AGENT: "claude",
          SPICA_EVAL_CLAUDE_BIN: process.execPath,
          SPICA_EVAL_CLAUDE_ARGS: JSON.stringify([
            "-e",
            [
              "const fs = require('node:fs');",
              "fs.writeFileSync('.spica/changed.adm.json', 'new');",
              "fs.writeFileSync('.spica-eval/ignored.adm.json', '{}');",
              "fs.writeFileSync('system-context.mmd', 'flowchart TD');",
            ].join("\n"),
          ]),
        },
      });
      const report = JSON.parse(result);
      expect(report.files).toEqual([path.join(".spica", "changed.adm.json")]);
      expect(report.projections).toEqual(["system-context.mmd"]);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it.each([true, false])("uses the default Claude model (pure input: %s)", (pureInput) => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-claude-default-"));
    const invocationPath = path.join(projectRoot, "invocation.json");
    const prompt = "Draw a C4 system context diagram";
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      SPICA_EVAL_PROJECT_ROOT: projectRoot,
      SPICA_EVAL_INPUT: prompt,
      SPICA_EVAL_SKILL_AGENT: "claude",
      SPICA_EVAL_CLAUDE_BIN: process.execPath,
      SPICA_EVAL_SMOKE_INVOCATION: invocationPath,
      SPICA_EVAL_PURE_INPUT: pureInput ? "1" : "0",
    };
    delete env.SPICA_EVAL_CLAUDE_ARGS;

    try {
      const result = spawnSync(process.execPath, [scriptPath, prompt], { encoding: "utf8", env });
      expect(result.status).toBe(0);
      const invocation = JSON.parse(fs.readFileSync(invocationPath, "utf8"));
      expect(invocation.args).toEqual([
        "-p", "--output-format", "stream-json", "--verbose",
        "--dangerously-skip-permissions", "--model", "qwen3.8:27b",
        pureInput ? prompt : `${prompt} This is a non-interactive request: do not wait for ratification.`,
      ]);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it.each([true, false])(
    "reports misplaced ADMs for pure input %s without flagging unchanged files",
    (pureInput) => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-misplaced-adm-"));
      try {
        fs.mkdirSync(path.join(projectRoot, ".spica"), { recursive: true });
        fs.writeFileSync(path.join(projectRoot, ".spica", "existing.adm.json"), "old");
        fs.writeFileSync(path.join(projectRoot, ".spica", "unchanged.adm.json"), "old");
        const output = execFileSync(process.execPath, [scriptPath, "prompt"], {
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_SKILL_OUTPUT: path.join(".spica-eval", "skill-runs", "run"),
            SPICA_EVAL_PURE_INPUT: pureInput ? "1" : "0",
            SPICA_EVAL_INPUT: "prompt",
            SPICA_EVAL_SKILL_AGENT: "copilot",
            SPICA_EVAL_COPILOT_BIN: process.execPath,
            SPICA_EVAL_COPILOT_ARGS: JSON.stringify([
              "-e",
              [
                "const fs = require('node:fs');",
                "fs.writeFileSync('.spica/existing.adm.json', 'changed');",
                "fs.writeFileSync('.spica/new.adm.json', '{}');",
                "fs.mkdirSync('.spica-eval/other', { recursive: true });",
                "fs.writeFileSync('.spica-eval/other/stray.adm.json', '{}');",
                "fs.mkdirSync('.spica-eval/skill-runs/run', { recursive: true });",
                "fs.writeFileSync('.spica-eval/skill-runs/run/allowed.adm.json', '{}');",
              ].join("\n"),
            ]),
          },
        });
        const report = JSON.parse(output);
        expect(report.error).toContain(path.join(".spica", "existing.adm.json"));
        expect(report.error).toContain(path.join(".spica", "new.adm.json"));
        expect(report.error).toContain(path.join(".spica-eval", "other", "stray.adm.json"));
        expect(report.error).not.toContain("unchanged.adm.json");
        expect(report.error).not.toContain("allowed.adm.json");
        expect(report.error).toContain("not moved or reverted");
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    },
  );

  it("uses the Ollama profile and approval options for Codex by default", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-codex-default-"));
    const invocationPath = path.join(projectRoot, "invocation.json");
    const prompt = "Draw a C4 system context diagram";
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      SPICA_EVAL_PROJECT_ROOT: projectRoot,
      SPICA_EVAL_PURE_INPUT: "1",
      SPICA_EVAL_INPUT: prompt,
      SPICA_EVAL_SKILL_AGENT: "codex",
      SPICA_EVAL_CODEX_BIN: process.execPath,
      SPICA_EVAL_SMOKE_INVOCATION: invocationPath,
    };
    delete env.SPICA_EVAL_CODEX_ARGS;

    try {
      const result = spawnSync(process.execPath, [scriptPath, prompt], { encoding: "utf8", env });
      expect(result.status).toBe(0);
      const invocation = JSON.parse(fs.readFileSync(invocationPath, "utf8"));
      expect(invocation.args).toEqual([
        "--profile", "ollama", "--approve-for-me", "exec", "--json", prompt,
      ]);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it.each(["claude", "codex", "cursor", "copilot"])(
    "passes the exact smoke prompt to %s",
    (agent) => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), `spica-smoke-prompt-${agent}-`));
      const prefix = `SPICA_EVAL_${agent.toUpperCase()}`;
      const prompt = "Draw a C4 system context diagram";

      try {
        execFileSync(
          process.execPath,
          [scriptPath, prompt],
          {
            encoding: "utf8",
            env: {
              ...process.env,
              SPICA_EVAL_PROJECT_ROOT: projectRoot,
              SPICA_EVAL_PURE_INPUT: "1",
              SPICA_EVAL_INPUT: prompt,
              SPICA_EVAL_SKILL_AGENT: agent,
              [`${prefix}_BIN`]: process.execPath,
              [`${prefix}_ARGS`]: JSON.stringify([
                "-e",
                "require('node:fs').writeFileSync('prompt.txt', process.argv[1])",
                "{{prompt}}",
              ]),
            },
          },
        );
        expect(fs.readFileSync(path.join(projectRoot, "prompt.txt"), "utf8")).toBe(prompt);
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    },
  );

  it("preserves placeholder-looking text and replacement characters inside the smoke prompt", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-smoke-raw-prompt-"));
    const prompt = "Draw {{workspace}} with $& and {{prompt}}";
    try {
      execFileSync(process.execPath, [scriptPath, prompt], {
        encoding: "utf8",
        env: {
          ...process.env,
          SPICA_EVAL_PROJECT_ROOT: projectRoot,
          SPICA_EVAL_PURE_INPUT: "1",
          SPICA_EVAL_INPUT: prompt,
          SPICA_EVAL_SKILL_AGENT: "codex",
          SPICA_EVAL_CODEX_BIN: process.execPath,
          SPICA_EVAL_CODEX_ARGS: JSON.stringify([
            "-e",
            "require('node:fs').writeFileSync('prompt.txt', process.argv[1])",
            "{{prompt}}",
          ]),
        },
      });
      expect(fs.readFileSync(path.join(projectRoot, "prompt.txt"), "utf8")).toBe(prompt);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("counts skill-run outputs and excludes smoke-run artifacts", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-smoke-artifacts-"));
    const outputPath = path.join(".spica-eval", "skill-runs", "run");
    const invocationPath = path.join(projectRoot, ".smoke", "runs", "run", "codex.invocation.json");

    try {
      fs.mkdirSync(path.dirname(invocationPath), { recursive: true });
      fs.mkdirSync(path.join(projectRoot, ".spica"), { recursive: true });
      fs.writeFileSync(path.join(projectRoot, ".spica", "Existing.adm.json"), "{}");
      const env = {
        ...process.env,
        SPICA_EVAL_PROJECT_ROOT: projectRoot,
        SPICA_EVAL_PURE_INPUT: "1",
        SPICA_EVAL_INPUT: "prompt",
        SPICA_EVAL_SKILL_AGENT: "codex",
        SPICA_EVAL_SKILL_OUTPUT: outputPath,
        SPICA_EVAL_SMOKE_INVOCATION: invocationPath,
        SPICA_EVAL_CODEX_BIN: process.execPath,
      };
      const unchanged = JSON.parse(execFileSync(process.execPath, [scriptPath, "prompt"], {
        encoding: "utf8",
        env: { ...env, SPICA_EVAL_CODEX_ARGS: JSON.stringify(["-e", "process.stdout.write('done')"]) },
      }));
      expect(unchanged.files).toEqual([]);
      expect(unchanged.projections).toEqual([]);

      const changed = JSON.parse(execFileSync(process.execPath, [scriptPath, "prompt"], {
        encoding: "utf8",
        env: {
          ...env,
          SPICA_EVAL_CODEX_ARGS: JSON.stringify([
            "-e",
            "const fs = require('node:fs'); const path = require('node:path'); const output = process.env.SPICA_EVAL_SKILL_OUTPUT; fs.mkdirSync(path.join(output, 'docs', 'diagrams'), { recursive: true }); fs.writeFileSync(path.join(output, 'Allowed.adm.json'), '{}'); fs.writeFileSync(path.join(output, 'docs', 'diagrams', 'system-context.mmd'), 'flowchart TD'); fs.mkdirSync('.smoke', { recursive: true }); fs.writeFileSync('.smoke/ignored.adm.json', '{}');",
          ]),
        },
      }));
      expect(changed.error).toBeUndefined();
      expect(changed.files).toEqual([path.join(outputPath, "Allowed.adm.json")]);
      expect(changed.projections).toEqual([
        path.join(outputPath, "docs", "diagrams", "system-context.mmd"),
      ]);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("adds non-interactive instructions to custom prompts passed to the agent", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-skill-prompt-test-"));

    try {
      execFileSync(
        process.execPath,
        [scriptPath, "Draw a C4 system context diagram"],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_SKILL_AGENT: "claude",
            SPICA_EVAL_CLAUDE_BIN: process.execPath,
            SPICA_EVAL_CLAUDE_ARGS: JSON.stringify([
              "-e",
              "require('node:fs').writeFileSync('prompt.txt', process.argv[1])",
              "{{prompt}}",
            ]),
          },
        },
      );

      expect(fs.readFileSync(path.join(projectRoot, "prompt.txt"), "utf8")).toBe(
        "Draw a C4 system context diagram " +
          "This is a non-interactive request: do not wait for ratification.",
      );
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("returns a readable error when the selected agent CLI is unavailable", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-missing-agent-test-"));

    try {
      const result = spawnSync(
        process.execPath,
        [scriptPath, "Use the spica-architect skill"],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_SKILL_AGENT: "codex",
            SPICA_EVAL_CODEX_BIN: "codex-cli-that-does-not-exist",
          },
        },
      );

      expect(result.status).toBe(0);
      const report = JSON.parse(result.stdout);
      expect(report.error).toContain(
        'codex CLI executable "codex-cli-that-does-not-exist" was not found.',
      );
      expect(report.error).toContain("ensure it is on PATH");
      expect(report.error).toContain("set SPICA_EVAL_CODEX_BIN to its full path");
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("includes the agent stderr when its command exits unsuccessfully", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-agent-failure-test-"));

    try {
      const result = spawnSync(
        process.execPath,
        [scriptPath, "Use the spica-architect skill"],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            SPICA_EVAL_PROJECT_ROOT: projectRoot,
            SPICA_EVAL_SKILL_AGENT: "codex",
            SPICA_EVAL_CODEX_BIN: process.execPath,
            SPICA_EVAL_CODEX_ARGS: JSON.stringify([
              "-e",
              "process.stderr.write('profile ollama is not configured'); process.exit(42)",
            ]),
          },
        },
      );

      expect(result.status).toBe(0);
      const report = JSON.parse(result.stdout);
      expect(report.exitCode).toBe(42);
      expect(report.error).toContain("codex CLI exited with code 42");
      expect(report.error).toContain("profile ollama is not configured");
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it.each(Object.entries(traceByAgent))(
    "reports %s skill use and generated project files",
    (agent, event) => {
      const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), `spica-${agent}-skill-test-`));
      const admPath = path.join(projectRoot, ".spica", "Example.adm.json");

      try {
        fs.mkdirSync(path.dirname(admPath), { recursive: true });
        fs.writeFileSync(admPath, '{"domainName":"Example"}');

        const report = runSkillCheck(agent, projectRoot, event);

        expect(report.agent).toBe(agent);
        expect(report.skills).toContain("spica-architect");
        expect(report.files).toContain(path.join(".spica", "Example.adm.json"));
      } finally {
        fs.rmSync(projectRoot, { recursive: true, force: true });
      }
    },
  );

  it("does not mistake assistant text mentioning the skill for invocation", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-skill-text-test-"));
    try {
      const report = runSkillCheck("claude", projectRoot, {
        type: "assistant",
        message: {
          content: [{ type: "text", text: "I will use spica-architect." }],
        },
      });

      expect(report.skills).toEqual([]);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it("reports token usage when the agent emits structured usage metrics", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spica-token-usage-test-"));
    try {
      const report = runSkillCheck("claude", projectRoot, {
        type: "result",
        usage: { input_tokens: 321, output_tokens: 87 },
      });

      expect(report.tokenUsage).toEqual({
        inputTokens: 321,
        outputTokens: 87,
        totalTokens: 408,
      });
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });
});
