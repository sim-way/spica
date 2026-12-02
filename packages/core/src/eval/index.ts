import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateAdm } from "../admValidator.js";
import { projectDddCrewMarkdown } from "../dddCrewProjector.js";
import {
  projectDomainAggregateMap,
  projectSystemContextDiagram,
} from "../diagramProjector.js";
import { projectKiroSpec } from "../kiroSpecProjector.js";
import { projectOpenApi3Spec } from "../openApiProjector.js";

export type AxArchetype =
  | "greenfield-lens"
  | "lifecycle-extension"
  | "direct-ddd"
  | "refactoring"
  | "multi-lens-sync";

export type AxLens = "openapi" | "c4" | "domain-map" | "kiro" | "ddd-canvas" | "multi-lens";

export interface AxScenario {
  id: string;
  archetype: AxArchetype;
  prompt: string;
  expectedDomain: string;
  expectedLens: AxLens;
  requiredStates: string[];
  goldenAdmFixture: string;
}

export interface AxCheck {
  score: number;
  maxScore: number;
  passed: boolean;
  detail: string;
}

export interface AxScenarioResult {
  agent: string;
  scenario: string;
  score: number;
  checks: {
    interception: AxCheck;
    validation: AxCheck;
    ast: AxCheck;
    projection: AxCheck;
  };
}

export interface AxEvaluationReport {
  score: number;
  failUnder: number;
  passed: boolean;
  results: AxScenarioResult[];
}

export const AX_AGENTS = ["claude", "cursor", "codex"] as const;
export type AxAgent = (typeof AX_AGENTS)[number];

// Resolves to src/__benchmarks__ in dev and dist/__benchmarks__ when published
// (scripts/copy-benchmarks.mjs copies the catalog into dist during build).
const AX_PROMPTS_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../__benchmarks__/ax-prompts.json",
);

const SCORE_WEIGHTS = {
  interception: 30,
  validation: 25,
  ast: 25,
  projection: 20,
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseScenario(value: unknown, index: number): AxScenario {
  if (!isRecord(value)) {
    throw new Error(`Scenario at index ${index} must be an object.`);
  }
  const { id, archetype, prompt, expectedDomain, expectedLens, requiredStates, goldenAdmFixture } = value;
  const archetypes: AxArchetype[] = [
    "greenfield-lens",
    "lifecycle-extension",
    "direct-ddd",
    "refactoring",
    "multi-lens-sync",
  ];
  const lenses: AxLens[] = ["openapi", "c4", "domain-map", "kiro", "ddd-canvas", "multi-lens"];
  if (
    typeof id !== "string" ||
    typeof prompt !== "string" ||
    typeof expectedDomain !== "string" ||
    typeof goldenAdmFixture !== "string" ||
    !archetypes.includes(archetype as AxArchetype) ||
    !lenses.includes(expectedLens as AxLens) ||
    !Array.isArray(requiredStates) ||
    requiredStates.some((state) => typeof state !== "string")
  ) {
    throw new Error(`Scenario at index ${index} has invalid or missing fields.`);
  }
  return {
    id,
    archetype: archetype as AxArchetype,
    prompt,
    expectedDomain,
    expectedLens: expectedLens as AxLens,
    requiredStates: requiredStates as string[],
    goldenAdmFixture,
  };
}

export function loadAxScenarios(fixturePath = AX_PROMPTS_PATH): AxScenario[] {
  const raw: unknown = JSON.parse(fs.readFileSync(fixturePath, "utf-8"));
  const scenarios = Array.isArray(raw) ? raw : isRecord(raw) ? raw.scenarios : undefined;
  if (!Array.isArray(scenarios)) {
    throw new Error(`AX fixture "${fixturePath}" must contain a scenarios array.`);
  }
  const parsed = scenarios.map(parseScenario);
  const ids = new Set<string>();
  for (const scenario of parsed) {
    if (ids.has(scenario.id)) {
      throw new Error(`Duplicate AX scenario id "${scenario.id}".`);
    }
    ids.add(scenario.id);
  }
  return parsed;
}

function check(score: number, maxScore: number, passed: boolean, detail: string): AxCheck {
  return { score: passed ? maxScore : 0, maxScore, passed, detail };
}

function compareJson(left: unknown, right: unknown): boolean {
  const normalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(normalize);
    if (isRecord(value)) {
      return Object.fromEntries(Object.keys(value).sort().map((key) => [key, normalize(value[key])]));
    }
    return value;
  };
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
}

function readText(filePath: string): string | undefined {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return undefined;
  return fs.readFileSync(filePath, "utf-8").replace(/\r\n/g, "\n").trimEnd();
}

function projectionFiles(model: ReturnType<typeof validateAdm>["model"], lens: AxLens): Map<string, string> {
  if (!model) return new Map();
  const files = new Map<string, string>();
  const addOpenApi = () => files.set("openapi.json", JSON.stringify(projectOpenApi3Spec(model), null, 2));
  const addC4 = () => files.set(path.join("docs", "diagrams", "system-context.mmd"), projectSystemContextDiagram(model));
  const addDomainMap = () => files.set(path.join("docs", "diagrams", "domain-map.mmd"), projectDomainAggregateMap(model));
  const addKiro = () => {
    const kiro = projectKiroSpec(model);
    const base = path.join(".kiro", "specs", kiro.featureName);
    files.set(path.join(base, "requirements.md"), kiro.files.requirements);
    files.set(path.join(base, "design.md"), kiro.files.design);
    files.set(path.join(base, "tasks.md"), kiro.files.tasks);
  };
  const addDddCanvas = () => files.set(path.join("docs", "canvas", "aggregate-canvas.md"), projectDddCrewMarkdown(model));
  switch (lens) {
    case "openapi": addOpenApi(); break;
    case "c4": addC4(); break;
    case "domain-map": addDomainMap(); break;
    case "kiro": addKiro(); break;
    case "ddd-canvas": addDddCanvas(); break;
    case "multi-lens":
      addOpenApi();
      addC4();
      addDomainMap();
      addKiro();
      addDddCanvas();
      break;
  }
  return files;
}

function checkProjection(sandboxPath: string, model: ReturnType<typeof validateAdm>["model"], lens: AxLens): AxCheck {
  const files = projectionFiles(model, lens);
  if (files.size === 0) {
    return check(0, SCORE_WEIGHTS.projection, false, "Cannot project an invalid or missing ADM.");
  }
  const mismatches: string[] = [];
  for (const [relativePath, expected] of files) {
    const absolutePath = path.join(sandboxPath, relativePath);
    const actual = readText(absolutePath);
    if (actual === undefined) {
      mismatches.push(`${relativePath} is missing`);
      continue;
    }
    const isJson = relativePath.endsWith(".json");
    const matches = isJson
      ? (() => {
          try {
            return compareJson(JSON.parse(actual), JSON.parse(expected));
          } catch {
            return false;
          }
        })()
      : actual === expected.trimEnd();
    if (!matches) mismatches.push(`${relativePath} differs from its deterministic projection`);
  }
  return check(
    mismatches.length === 0 ? SCORE_WEIGHTS.projection : 0,
    SCORE_WEIGHTS.projection,
    mismatches.length === 0,
    mismatches.length === 0 ? "Requested projection(s) match the ADM." : mismatches.join("; "),
  );
}

export function evaluateAxScenario(
  scenario: AxScenario,
  agent: string,
  sandboxPath: string,
): AxScenarioResult {
  const modelPath = path.join(sandboxPath, ".spica", `${scenario.expectedDomain}.adm.json`);
  const interceptionPassed = fs.existsSync(modelPath) && fs.statSync(modelPath).isFile();
  const interception = check(
    0,
    SCORE_WEIGHTS.interception,
    interceptionPassed,
    interceptionPassed ? `Found ${path.join(".spica", `${scenario.expectedDomain}.adm.json`)}.` : "Expected canonical ADM was not found.",
  );
  const transcriptPath = path.join(sandboxPath, "transcript.log");
  const transcript = readText(transcriptPath) ?? "";
  const validationPassed = /\b(?:spica|@simway\/spica)\s+validate\b/i.test(transcript);
  const validation = check(
    0,
    SCORE_WEIGHTS.validation,
    validationPassed,
    validationPassed ? "Transcript records a spica validate invocation." : "Transcript does not record a spica validate invocation.",
  );

  let model: ReturnType<typeof validateAdm>["model"];
  let astDetail = "Expected ADM was not found.";
  if (interceptionPassed) {
    try {
      const rawModel: unknown = JSON.parse(fs.readFileSync(modelPath, "utf-8"));
      const validationResult = validateAdm(rawModel);
      model = validationResult.model;
      const actualStates = new Set((model?.aggregates ?? []).flatMap((aggregate) => aggregate.states ?? []));
      const missingStates = scenario.requiredStates.filter((state) => !actualStates.has(state));
      if (!validationResult.valid) {
        astDetail = `ADM validation failed: ${validationResult.errors.map((error) => error.code).join(", ")}.`;
      } else if (missingStates.length > 0) {
        astDetail = `ADM is valid but is missing required states: ${missingStates.join(", ")}.`;
      } else {
        astDetail = "ADM is valid and contains all required states.";
      }
    } catch (error) {
      astDetail = `Unable to read ADM: ${error instanceof Error ? error.message : String(error)}.`;
    }
  }
  const astPassed = astDetail === "ADM is valid and contains all required states.";
  const ast = check(0, SCORE_WEIGHTS.ast, astPassed, astDetail);
  const projection = checkProjection(sandboxPath, model, scenario.expectedLens);
  const checks = { interception, validation, ast, projection };
  const score = Object.values(checks).reduce((total, result) => total + result.score, 0);
  return { agent, scenario: scenario.id, score, checks };
}

export function evaluateAx(options: {
  agents: string[];
  scenarios: AxScenario[];
  sandbox: string;
  failUnder: number;
}): AxEvaluationReport {
  const results: AxScenarioResult[] = [];
  for (const agent of options.agents) {
    for (const scenario of options.scenarios) {
      const scenarioSandbox = path.join(options.sandbox, agent, scenario.id);
      results.push(evaluateAxScenario(scenario, agent, scenarioSandbox));
    }
  }
  const score = results.length === 0
    ? 0
    : results.reduce((total, result) => total + result.score, 0) / results.length;
  return {
    score: Math.round(score * 100) / 100,
    failUnder: options.failUnder,
    passed: score >= options.failUnder,
    results,
  };
}

export function defaultAxSandbox(): string {
  return path.join(os.tmpdir(), "spica-ax-eval");
}

export function parseAxArgs(args: string[]): {
  agents: string[];
  scenario: string;
  sandbox: string;
  fixture: string;
  json: boolean;
  failUnder: number;
} {
  let agent = "claude";
  let scenario = "all";
  let sandbox = defaultAxSandbox();
  let fixture = AX_PROMPTS_PATH;
  let json = false;
  let failUnder = 85;
  const valueOptions = new Set(["--agent", "--scenario", "--sandbox", "--fixture", "--fail-under"]);
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--json") {
      json = true;
      continue;
    }
    const separator = arg.indexOf("=");
    const option = separator < 0 ? arg : arg.slice(0, separator);
    if (!valueOptions.has(option)) throw new Error(`Unknown eval ax option "${arg}".`);
    const value = separator < 0 ? args[++index] : arg.slice(separator + 1);
    if (!value || value.startsWith("--")) throw new Error(`${option} requires a value.`);
    if (option === "--agent") agent = value.toLowerCase();
    if (option === "--scenario") scenario = value;
    if (option === "--sandbox") sandbox = path.resolve(value);
    if (option === "--fixture") fixture = path.resolve(value);
    if (option === "--fail-under") {
      failUnder = Number(value);
      if (!Number.isFinite(failUnder) || failUnder < 0 || failUnder > 100) {
        throw new Error("--fail-under must be a number from 0 to 100.");
      }
    }
  }
  const agents = agent === "all" ? [...AX_AGENTS] : [agent];
  if (agents.some((candidate) => !(AX_AGENTS as readonly string[]).includes(candidate))) {
    throw new Error(`Unknown --agent "${agent}". Expected claude, cursor, codex, or all.`);
  }
  return { agents, scenario, sandbox, fixture, json, failUnder };
}
