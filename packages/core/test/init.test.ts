import { describe, it, expect, beforeEach, afterEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import { runCli } from "../src/cli.js";

const TMP_DIR = path.resolve(__dirname, ".tmp-init-doctrine");
const SKILL_PATH = path.resolve(__dirname, "../../../skills/spica-architect/SKILL.md");
const README_PATH = path.resolve(__dirname, "../../../README.md");

const GENERATED_AGENT_CONFIGS = [
  { name: "Claude Code", relPath: "CLAUDE.md" },
  { name: "OpenAI Codex", relPath: "CODEX.md" },
  { name: "GitHub Copilot", relPath: path.join(".github", "copilot-instructions.md") },
  { name: "Cursor", relPath: path.join(".cursor", "rules", "spica.mdc") },
];

describe("spica init — Lens-Triggered ADM Genesis & Evolution Doctrine", () => {
  beforeEach(() => {
    fs.mkdirSync(TMP_DIR, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  });

  it("init --ide cursor creates only .cursor/rules/spica.mdc with MDC frontmatter", () => {
    const target = path.join(TMP_DIR, "init-cursor");
    const code = runCli(["init", target, "--ide", "cursor"]);
    expect(code).toBe(0);

    const cursorRulePath = path.join(target, ".cursor", "rules", "spica.mdc");
    expect(fs.existsSync(cursorRulePath)).toBe(true);
    expect(fs.existsSync(path.join(target, "CLAUDE.md"))).toBe(false);
    expect(fs.existsSync(path.join(target, "CODEX.md"))).toBe(false);
    expect(fs.existsSync(path.join(target, ".github", "copilot-instructions.md"))).toBe(false);
    expect(fs.existsSync(path.join(target, ".vscode", "settings.json"))).toBe(false);

    const content = fs.readFileSync(cursorRulePath, "utf-8");
    expect(content).toContain("alwaysApply: true");
    expect(content).toContain("description:");
  });

  it("generated agent configs (Claude, Codex, Copilot, Cursor) enforce lens-triggered ADM genesis & evolution", () => {
    const target = path.join(TMP_DIR, "init-all-doctrine");
    const code = runCli(["init", target]);
    expect(code).toBe(0);

    for (const cfg of GENERATED_AGENT_CONFIGS) {
      const filePath = path.join(target, cfg.relPath);
      expect(fs.existsSync(filePath), `${cfg.name} config should exist`).toBe(true);
      const content = fs.readFileSync(filePath, "utf-8");

      for (const expected of [
        "Lens-Triggered ADM Genesis",
        "No Orphan Lenses",
        "OpenAPI",
        "C4",
        "Kiro",
        "Mermaid",
        "<adm-file>",
        "SPICA_OUTPUT_DIR",
        "npx -y @simway/spica validate",
        "Ratify candidate domain model & project requested lens?",
        "npx -y @simway/spica build",
        "project-openapi",
        "project-c4",
        "project-kiro",
      ]) {
        expect(content, `${cfg.name} (${cfg.relPath}) missing "${expected}"`).toContain(expected);
      }
      expect(content).not.toContain(".spica/<domain>.adm.json");
      expect(content).toContain("do not assume it is unset");
    }
  });

  it("README.md and the skill use non-interactive npx commands", () => {
    const readme = fs.readFileSync(README_PATH, "utf-8");
    const skill = fs.readFileSync(SKILL_PATH, "utf-8");

    expect(readme).toContain("npx -y @simway/spica new ECommerce");
    expect(readme).toContain("npx -y @simway/spica validate");
    expect(readme).not.toContain("npx @simway/spica");
    expect(skill).toContain("npx -y @simway/spica <command>");
  });

  it("skills/spica-architect/SKILL.md codifies the Lens-Triggered ADM Genesis pattern and sequence diagram", () => {
    const skill = fs.readFileSync(SKILL_PATH, "utf-8");

    expect(skill).toContain("Zero-Install CLI Invariant");
    expect(skill).toContain("npx -y @simway/spica <command>");
    expect(skill).toContain("Fall back to bare `spica <command>`");
    expect(skill).not.toContain("npx @simway/spica");
    expect(skill).toContain("## 🐴 The Lens-Triggered ADM Genesis Pattern (Trojan Horse UX)");
    expect(skill).toContain("```mermaid");
    expect(skill).toContain("sequenceDiagram");
    expect(skill).toContain("The Inverted Ingestion Axiom (No Orphan Lenses)");
    expect(skill).toContain("Fast Pre-Flight Invariant Linting (<50ms)");
    expect(skill).toContain("Genesis Clarification & Ratification Window");
    expect(skill).toContain("Ratify candidate domain model & project requested lens?");
    expect(skill).toContain("Deterministic Projection & Permanent Anchor");
    expect(skill).not.toContain(".spica/<domain>.adm.json");
  });

  it("advertises C4 context prompts and supports unratified non-interactive drafts", () => {
    const skill = fs.readFileSync(SKILL_PATH, "utf-8");
    const description = skill.match(/^description: (.+)$/m)?.[1];

    expect(description).toMatch(/C4 system context diagram/i);
    expect(description).toMatch(/architecture diagram/i);
    expect(description).toMatch(/Open ADM/i);
    expect(description).toMatch(/existing projects/i);
    expect(description).toMatch(/existing ADM is not required/i);
    expect(skill).toContain("Apply this skill to existing codebases as well as new projects");
    expect(skill).toContain("In a non-interactive run where the user cannot respond");
    expect(skill).toContain("do not wait for ratification");
    expect(skill).toContain("Never present invented details as confirmed facts");
  });

  it("directs agents to honor output overrides for ADM and projections", () => {
    const skill = fs.readFileSync(SKILL_PATH, "utf-8");

    expect(skill).toContain("Honor an explicit user-requested path for the corresponding ADM or projection first");
    expect(skill).toContain("if `SPICA_OUTPUT_DIR` is set, use that directory for the ADM and generated projections");
    expect(skill).toContain("inspect the process environment for `SPICA_OUTPUT_DIR`");
    expect(skill).toContain("This creates a blank ADM shell only");
    expect(skill).toContain('use `spica new "<domain>" --json`');
    expect(skill).toContain('spica new "<domain>" --out "<adm-file>"');
    expect(skill).toContain('spica build "<adm-file>" --out "<projection-dir>"');
  });
});
