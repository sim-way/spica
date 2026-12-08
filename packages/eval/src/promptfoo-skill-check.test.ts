import { execFileSync } from "node:child_process";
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
});
