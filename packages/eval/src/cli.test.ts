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
});
