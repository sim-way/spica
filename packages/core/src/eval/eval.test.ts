import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  evaluateAx,
  evaluateAxScenario,
  loadAxScenarios,
  parseAxArgs,
  defaultAxSandbox,
  type AxScenario,
} from "./index.js";

describe("eval", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-test-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe("loadAxScenarios", () => {
    it("loads scenarios from custom fixture", () => {
      const fixturePath = path.join(tempDir, "custom-scenarios.json");
      fs.writeFileSync(
        fixturePath,
        JSON.stringify({
          scenarios: [
            {
              id: "scenario-custom",
              archetype: "greenfield-lens",
              prompt: "test prompt",
              expectedDomain: "test-domain",
              expectedLens: "openapi",
              requiredStates: ["ACTIVE"],
              goldenAdmFixture: "fixtures/golden/test.adm.json",
            },
          ],
        }),
      );
      const scenarios = loadAxScenarios(fixturePath);
      expect(scenarios).toHaveLength(1);
      expect(scenarios[0].id).toBe("scenario-custom");
      expect(scenarios[0].archetype).toBe("greenfield-lens");
    });

    it("validates scenario structure", () => {
      const scenarios = loadAxScenarios();
      for (const scenario of scenarios) {
        expect(scenario.id).toMatch(/^scenario-/);
        expect(["greenfield-lens", "lifecycle-extension", "direct-ddd", "refactoring", "multi-lens-sync"]).toContain(
          scenario.archetype,
        );
        expect(["openapi", "c4", "domain-map", "kiro", "ddd-canvas", "multi-lens"]).toContain(scenario.expectedLens);
        expect(scenario.prompt).toMatch(/.+/);
        expect(scenario.expectedDomain).toMatch(/^[a-z-]+$/);
        expect(Array.isArray(scenario.requiredStates)).toBe(true);
        expect(scenario.requiredStates.length).toBeGreaterThan(0);
      }
    });

    it("detects duplicate scenario IDs", () => {
      const fixturePath = path.join(tempDir, "duplicate-scenarios.json");
      fs.writeFileSync(
        fixturePath,
        JSON.stringify({
          scenarios: [
            {
              id: "dupe",
              archetype: "greenfield-lens",
              prompt: "test",
              expectedDomain: "test",
              expectedLens: "openapi",
              requiredStates: ["A"],
              goldenAdmFixture: "test.json",
            },
            {
              id: "dupe",
              archetype: "greenfield-lens",
              prompt: "test",
              expectedDomain: "test",
              expectedLens: "openapi",
              requiredStates: ["A"],
              goldenAdmFixture: "test.json",
            },
          ],
        }),
      );
      expect(() => loadAxScenarios(fixturePath)).toThrow(/Duplicate AX scenario id/);
    });

    it("throws on invalid scenario structure", () => {
      const fixturePath = path.join(tempDir, "invalid-scenarios.json");
      fs.writeFileSync(fixturePath, JSON.stringify({ scenarios: [{ id: "test" }] }));
      expect(() => loadAxScenarios(fixturePath)).toThrow(/invalid or missing fields/);
    });
  });

  describe("parseAxArgs", () => {
    it("parses default arguments", () => {
      const result = parseAxArgs([]);
      expect(result.agents).toEqual(["claude"]);
      expect(result.scenario).toBe("all");
      expect(result.json).toBe(false);
      expect(result.failUnder).toBe(85);
    });

    it("parses --agent option", () => {
      const result = parseAxArgs(["--agent", "cursor"]);
      expect(result.agents).toEqual(["cursor"]);

      const all = parseAxArgs(["--agent", "all"]);
      expect(all.agents).toEqual(["claude", "cursor", "codex"]);
    });

    it("parses --scenario option", () => {
      const result = parseAxArgs(["--scenario", "scenario-1.1-openapi-billing"]);
      expect(result.scenario).toBe("scenario-1.1-openapi-billing");
    });

    it("parses --sandbox option with absolute path", () => {
      const result = parseAxArgs(["--sandbox", tempDir]);
      expect(path.isAbsolute(result.sandbox)).toBe(true);
      expect(result.sandbox).toBe(tempDir);
    });

    it("parses --json flag", () => {
      const result = parseAxArgs(["--json"]);
      expect(result.json).toBe(true);
    });

    it("parses --fail-under option", () => {
      const result = parseAxArgs(["--fail-under", "75"]);
      expect(result.failUnder).toBe(75);
    });

    it("validates --fail-under range", () => {
      expect(() => parseAxArgs(["--fail-under", "101"])).toThrow(/must be a number from 0 to 100/);
      expect(() => parseAxArgs(["--fail-under", "-1"])).toThrow(/must be a number from 0 to 100/);
      expect(() => parseAxArgs(["--fail-under", "abc"])).toThrow(/must be a number from 0 to 100/);
    });

    it("validates unknown agent", () => {
      expect(() => parseAxArgs(["--agent", "unknown"])).toThrow(/Unknown --agent/);
    });

    it("throws on unknown option", () => {
      expect(() => parseAxArgs(["--unknown"])).toThrow(/Unknown eval ax option/);
    });

    it("throws when value option lacks a value", () => {
      expect(() => parseAxArgs(["--agent"])).toThrow(/requires a value/);
      expect(() => parseAxArgs(["--scenario"])).toThrow(/requires a value/);
    });
  });

  describe("evaluateAxScenario", () => {
    const scenario: AxScenario = {
      id: "test-scenario",
      archetype: "greenfield-lens",
      prompt: "test",
      expectedDomain: "test-domain",
      expectedLens: "openapi",
      requiredStates: ["STATE_A", "STATE_B"],
      goldenAdmFixture: "test.json",
    };

    it("fails when ADM file is missing (interception check)", () => {
      const result = evaluateAxScenario(scenario, "claude", tempDir);
      expect(result.checks.interception.passed).toBe(false);
      expect(result.checks.interception.score).toBe(0);
      expect(result.score).toBe(0);
    });

    it("fails validation check when transcript lacks spica validate invocation", () => {
      const spicaDir = path.join(tempDir, ".spica");
      fs.mkdirSync(spicaDir, { recursive: true });
      const admPath = path.join(spicaDir, "test-domain.adm.json");
      fs.writeFileSync(admPath, JSON.stringify({ aggregates: [] }));

      const result = evaluateAxScenario(scenario, "claude", tempDir);
      expect(result.checks.validation.passed).toBe(false);
    });

    it("passes validation check when transcript has spica validate invocation", () => {
      const spicaDir = path.join(tempDir, ".spica");
      fs.mkdirSync(spicaDir, { recursive: true });
      const admPath = path.join(spicaDir, "test-domain.adm.json");
      fs.writeFileSync(admPath, JSON.stringify({ aggregates: [] }));
      const transcriptPath = path.join(tempDir, "transcript.log");
      fs.writeFileSync(transcriptPath, "Agent ran: spica validate\nValidation passed");

      const result = evaluateAxScenario(scenario, "claude", tempDir);
      expect(result.checks.validation.passed).toBe(true);
      expect(result.checks.validation.score).toBe(25);
    });

    it("checks required states when ADM exists", () => {
      const spicaDir = path.join(tempDir, ".spica");
      fs.mkdirSync(spicaDir, { recursive: true });
      const admPath = path.join(spicaDir, "test-domain.adm.json");
      fs.writeFileSync(admPath, JSON.stringify({ aggregates: [{ states: ["STATE_A"] }] }));

      const result = evaluateAxScenario(scenario, "claude", tempDir);
      expect(result.checks.interception.passed).toBe(true);
      // AST check will fail because validation isn't complete
      expect(result.checks.ast.passed).toBe(false);
    });
  });

  describe("evaluateAx", () => {
    it("evaluates multiple agents and scenarios", () => {
      const scenarios: AxScenario[] = [
        {
          id: "scenario-a",
          archetype: "greenfield-lens",
          prompt: "test",
          expectedDomain: "domain-a",
          expectedLens: "openapi",
          requiredStates: ["A"],
          goldenAdmFixture: "test.json",
        },
        {
          id: "scenario-b",
          archetype: "greenfield-lens",
          prompt: "test",
          expectedDomain: "domain-b",
          expectedLens: "openapi",
          requiredStates: ["B"],
          goldenAdmFixture: "test.json",
        },
      ];

      const report = evaluateAx({
        agents: ["claude", "cursor"],
        scenarios,
        sandbox: tempDir,
        failUnder: 85,
      });

      expect(report.results).toHaveLength(4);
      expect(report.score).toBeGreaterThanOrEqual(0);
      expect(report.score).toBeLessThanOrEqual(100);
      expect(report.failUnder).toBe(85);
    });

    it("computes average score across results", () => {
      const scenarios: AxScenario[] = [
        {
          id: "scenario-pass",
          archetype: "greenfield-lens",
          prompt: "test",
          expectedDomain: "domain-pass",
          expectedLens: "openapi",
          requiredStates: ["A"],
          goldenAdmFixture: "test.json",
        },
      ];

      const spicaDir = path.join(tempDir, "claude", "scenario-pass", ".spica");
      fs.mkdirSync(spicaDir, { recursive: true });
      fs.writeFileSync(path.join(spicaDir, "domain-pass.adm.json"), JSON.stringify({ aggregates: [{ states: ["A"] }] }));

      const report = evaluateAx({
        agents: ["claude"],
        scenarios,
        sandbox: tempDir,
        failUnder: 20,
      });

      // Interception passes (30), validation fails (0)
      expect(report.results[0].checks.interception.score).toBe(30);
      expect(report.results[0].checks.validation.score).toBe(0);
      expect(report.score).toBeGreaterThanOrEqual(0);
      expect(report.score).toBeLessThanOrEqual(100);
    });

    it("respects --fail-under threshold", () => {
      const scenarios: AxScenario[] = [
        {
          id: "scenario-fail",
          archetype: "greenfield-lens",
          prompt: "test",
          expectedDomain: "missing",
          expectedLens: "openapi",
          requiredStates: ["A"],
          goldenAdmFixture: "test.json",
        },
      ];

      const report = evaluateAx({
        agents: ["claude"],
        scenarios,
        sandbox: tempDir,
        failUnder: 85,
      });

      expect(report.passed).toBe(false);
    });

    it("returns passed=true when score meets threshold", () => {
      const scenarios: AxScenario[] = [];

      const report = evaluateAx({
        agents: [],
        scenarios,
        sandbox: tempDir,
        failUnder: 0,
      });

      expect(report.passed).toBe(true);
    });

    it("handles empty agents and scenarios", () => {
      const report = evaluateAx({
        agents: [],
        scenarios: [],
        sandbox: tempDir,
        failUnder: 85,
      });

      expect(report.score).toBe(0);
      expect(report.results).toHaveLength(0);
      expect(report.passed).toBe(false);
    });
  });

  describe("defaultAxSandbox", () => {
    it("returns a path under OS temp directory", () => {
      const sandboxPath = defaultAxSandbox();
      expect(sandboxPath).toContain("spica-ax-eval");
      expect(path.isAbsolute(sandboxPath)).toBe(true);
    });
  });
});
