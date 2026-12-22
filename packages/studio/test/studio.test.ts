import { describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { ingestSharedModel } from "../src/App";
import { CANONICAL_LIBRARY_MODEL } from "../src/sampleModel";

describe("@simway/spica-studio", () => {
  it("ingests a JSON model from a share URL", () => {
    const encoded = btoa(JSON.stringify(CANONICAL_LIBRARY_MODEL))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const model = ingestSharedModel(`https://spica.simway.io/studio?adm=${encoded}`);
    expect(model?.domainName).toBe(CANONICAL_LIBRARY_MODEL.domainName);
  });

  it("ingests a JSON model from a #spec= share URL", () => {
    const encoded = encodeURIComponent(btoa(JSON.stringify(CANONICAL_LIBRARY_MODEL)));
    const model = ingestSharedModel(`https://spica.simway.io/#spec=${encoded}`);
    expect(model?.domainName).toBe(CANONICAL_LIBRARY_MODEL.domainName);
  });

  it("ingests a JSON model from a ?spec= share URL", () => {
    const encoded = encodeURIComponent(btoa(JSON.stringify(CANONICAL_LIBRARY_MODEL)));
    const model = ingestSharedModel(`https://spica.simway.io/studio?spec=${encoded}`);
    expect(model?.domainName).toBe(CANONICAL_LIBRARY_MODEL.domainName);
  });

  it("returns null for an invalid share URL", () => {
    expect(ingestSharedModel("https://spica.simway.io/studio?adm=not-json")).toBeNull();
  });

  it("rejects bundles containing jsxDEV", async () => {
    const directory = await mkdtemp(join(tmpdir(), "spica-studio-"));
    const bundle = join(directory, "index.js");
    await writeFile(bundle, "export const value = s.jsxDEV();");

    try {
      const result = spawnSync(
        process.execPath,
        [join(process.cwd(), "scripts/check-studio-bundle.mjs"), bundle],
        { encoding: "utf8" }
      );

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("FATAL: jsxDEV leaked");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("accepts bundles without jsxDEV", async () => {
    const directory = await mkdtemp(join(tmpdir(), "spica-studio-"));
    const bundle = join(directory, "index.js");
    await writeFile(bundle, 'import { jsx } from "react/jsx-runtime";');

    try {
      const result = spawnSync(
        process.execPath,
        [join(process.cwd(), "scripts/check-studio-bundle.mjs"), bundle],
        { encoding: "utf8" }
      );

      expect(result.status).toBe(0);
      expect(result.stdout).toContain("Verified production bundle");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("builds and checks with production NODE_ENV when publishing", async () => {
    const directory = await mkdtemp(join(tmpdir(), "spica-publish-"));
    try {
      await writeFile(join(directory, "package.json"), JSON.stringify({
        name: "spica-publish-test",
        version: "1.0.0",
        private: true,
        scripts: {
          build: "node verify.cjs build",
          "check:bundle": "node verify.cjs check"
        }
      }));
      await writeFile(join(directory, "verify.cjs"), `
        const { appendFileSync } = require("node:fs");
        if (process.env.NODE_ENV !== "production") process.exit(1);
        appendFileSync("events.txt", process.argv[2] + "\\n");
      `);

      const result = spawnSync(
        process.execPath,
        [join(process.cwd(), "scripts/prepare-publish.mjs")],
        {
          cwd: directory,
          env: { ...process.env, NODE_ENV: "development" },
          encoding: "utf8"
        }
      );

      expect(result.status, result.stderr).toBe(0);
      expect(await readFile(join(directory, "events.txt"), "utf8")).toBe("build\ncheck\n");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("externalizes both React JSX runtimes", async () => {
    const config = await readFile(join(process.cwd(), "vite.config.ts"), "utf8");
    expect(config).toContain('"react/jsx-runtime"');
    expect(config).toContain('"react/jsx-dev-runtime"');
  });
});
