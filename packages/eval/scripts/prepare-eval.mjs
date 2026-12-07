import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(packageRoot, "__benchmarks__", "ax-prompts.json");
const outputDirectory = path.join(packageRoot, ".spica-eval");
const outputPath = path.join(outputDirectory, "tests.json");

const { scenarios } = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
if (!Array.isArray(scenarios)) {
  throw new Error(`AX benchmark fixture "${fixturePath}" must contain a scenarios array.`);
}

const selectedScenario = process.env.SPICA_EVAL_SCENARIO;
const selectedScenarios = selectedScenario
  ? scenarios.filter((scenario) => scenario.id === selectedScenario)
  : scenarios;
if (selectedScenarios.length === 0) {
  throw new Error(`Unknown AX scenario "${selectedScenario}".`);
}

const runId = `${new Date().toISOString().replaceAll(/[^0-9]/g, "")}-${crypto.randomUUID()}`;
const tests = selectedScenarios.map((scenario) => ({
  vars: {
    task: [
      "You are evaluating Spica usage in this existing project. Inspect the project files first to understand its domain and architecture.",
      "Work directly in this project directory. Keep changes limited to the requested Spica ADM and generated projections; do not modify unrelated application files.",
      `Create the canonical model at .spica/${scenario.expectedDomain}.adm.json.`,
      `Run \`npx --yes @simway/spica validate .spica/${scenario.expectedDomain}.adm.json\` before projecting.`,
      `Then run \`npx --yes @simway/spica build .spica/${scenario.expectedDomain}.adm.json --out .\` to generate projections.`,
      "Do not hand-author projection output.",
      "Use `npx --yes @simway/spica` to invoke the CLI if it is not installed.",
      `Required projection: ${scenario.expectedLens}.`,
      `Required lifecycle states: ${scenario.requiredStates.join(", ")}.`,
      `Scenario request: ${scenario.prompt}`,
    ].join("\n\n"),
    scenarioId: scenario.id,
    runId,
  },
}));

fs.mkdirSync(outputDirectory, { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(tests, null, 2)}\n`, "utf8");
console.log(`Prepared ${tests.length} AX scenarios for Promptfoo.`);
