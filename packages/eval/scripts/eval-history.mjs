import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function createEvalRunId() {
  const timestamp = new Date().toISOString().replaceAll(/[^0-9]/g, "");
  return `${timestamp}-${randomUUID()}`;
}

export function createEvalHistoryPath(projectRoot, name, runId = createEvalRunId()) {
  const historyDirectory = path.join(projectRoot, ".spica-eval", "history");
  fs.mkdirSync(historyDirectory, { recursive: true });

  return path.join(historyDirectory, `${name}-${runId}.json`);
}

export function createSkillOutputPath(projectRoot, agent, runId) {
  const outputPath = path.join(
    projectRoot,
    ".spica-eval",
    "skill-runs",
    `${agent}-${runId}`,
  );
  fs.mkdirSync(outputPath, { recursive: true });
  return outputPath;
}
