import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projectOpenApi3Spec, validateAdm } from "@simway/spica";
import {
  defaultAxSandbox,
  evaluateAx,
  evaluateAxScenario,
  loadAxScenarios,
  type AxScenario,
} from "./evaluator.js";

const CANONICAL_MODEL_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../core/test/fixtures/canonical-library.adm.json",
);

describe("AX evaluator", () => {
  let tempDir: string;
  let validModel: unknown;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "spica-eval-test-"));
    validModel = JSON.parse(fs.readFileSync(CANONICAL_MODEL_PATH, "utf8"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("loads the benchmark scenarios and rejects duplicate IDs", () => {
    const scenarios = loadAxScenarios();
    expect(scenarios.length).toBeGreaterThan(0);
    expect(scenarios[0].id).toMatch(/^scenario-/);

    const fixturePath = path.join(tempDir, "duplicate-scenarios.json");
    const duplicate = { ...scenarios[0] };
    fs.writeFileSync(fixturePath, JSON.stringify({ scenarios: [duplicate, duplicate] }));
    expect(() => loadAxScenarios(fixturePath)).toThrow(/Duplicate AX scenario id/);
  });

  it("scores a validated ADM and matching deterministic projection", () => {
    const scenario: AxScenario = {
      id: "valid-library",
      archetype: "greenfield-lens",
      prompt: "Model the library",
      expectedDomain: "PublicLibraryCirculation",
      expectedLens: "openapi",
      requiredStates: ["Active", "Suspended"],
      goldenAdmFixture: "unused-by-score.json",
    };
    const validation = validateAdm(validModel);
    if (!validation.valid || !validation.model) {
      throw new Error("Canonical test ADM must pass validation.");
    }

    const admDirectory = path.join(tempDir, ".spica");
    fs.mkdirSync(admDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(admDirectory, `${scenario.expectedDomain}.adm.json`),
      JSON.stringify(validModel),
    );

    const output = projectOpenApi3Spec(validation.model);
    fs.writeFileSync(path.join(tempDir, "openapi.json"), JSON.stringify(output, null, 2));

    const result = evaluateAxScenario(scenario, "claude", tempDir);
    expect(result.checks.interception.passed).toBe(true);
    expect(result.checks.validation.passed).toBe(true);
    expect(result.checks.ast.passed).toBe(true);
    expect(result.checks.projection.passed).toBe(true);
    expect(result.score).toBe(100);
  });

  it("fails validation and required-state checks for an invalid ADM", () => {
    const scenario: AxScenario = {
      id: "invalid-library",
      archetype: "greenfield-lens",
      prompt: "Model the library",
      expectedDomain: "PublicLibraryCirculation",
      expectedLens: "openapi",
      requiredStates: ["Missing"],
      goldenAdmFixture: "unused-by-score.json",
    };
    const admDirectory = path.join(tempDir, ".spica");
    fs.mkdirSync(admDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(admDirectory, `${scenario.expectedDomain}.adm.json`),
      JSON.stringify({ aggregates: [] }),
    );

    const result = evaluateAxScenario(scenario, "codex", tempDir);
    expect(result.checks.interception.passed).toBe(true);
    expect(result.checks.validation.passed).toBe(false);
    expect(result.checks.ast.passed).toBe(false);
    expect(result.checks.projection.passed).toBe(false);
  });

  it("computes the average score and fail-under result across scenarios", () => {
    const scenarios: AxScenario[] = [
      {
        id: "pass",
        archetype: "greenfield-lens",
        prompt: "Model the library",
        expectedDomain: "PublicLibraryCirculation",
        expectedLens: "openapi",
        requiredStates: ["Active"],
        goldenAdmFixture: "unused-by-score.json",
      },
      {
        id: "missing",
        archetype: "greenfield-lens",
        prompt: "Model a missing domain",
        expectedDomain: "Missing",
        expectedLens: "openapi",
        requiredStates: ["ACTIVE"],
        goldenAdmFixture: "unused-by-score.json",
      },
    ];
    const admDirectory = path.join(tempDir, "claude", "pass", ".spica");
    fs.mkdirSync(admDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(admDirectory, "PublicLibraryCirculation.adm.json"),
      JSON.stringify(validModel),
    );

    const report = evaluateAx({
      agents: ["claude"],
      scenarios,
      sandbox: tempDir,
      failUnder: 85,
    });

    expect(report.results).toHaveLength(2);
    expect(report.score).toBeGreaterThanOrEqual(0);
    expect(report.score).toBeLessThan(85);
    expect(report.passed).toBe(false);
  });

  it("uses a deterministic, absolute sandbox path", () => {
    expect(path.isAbsolute(defaultAxSandbox())).toBe(true);
    expect(defaultAxSandbox()).toContain(".spica-eval");
  });
});
