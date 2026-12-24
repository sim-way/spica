import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import path from "node:path";
import fs from "node:fs";
import { runCli, buildBlankAdmModel, toPascalCase } from "../src/cli.js";
import { validateAdm } from "../src/admValidator.js";

const TMP_DIR = path.resolve(__dirname, ".tmp-scaffold");

describe("spica new (blank ADM)", () => {
  beforeEach(() => {
    fs.mkdirSync(TMP_DIR, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  });

  it("toPascalCase normalizes identifiers", () => {
    expect(toPascalCase("order-fulfillment")).toBe("OrderFulfillment");
    expect(toPascalCase("order_fulfillment")).toBe("OrderFulfillment");
    expect(toPascalCase("OrderFulfillment")).toBe("OrderFulfillment");
    expect(toPascalCase("billing")).toBe("Billing");
  });

  it("buildBlankAdmModel creates a valid envelope without domain elements", () => {
    const model = buildBlankAdmModel({ domain: "order-fulfillment", createdAt: "2026-11-16T00:00:00Z" });
    expect(model).toEqual({
      $schema: "https://spica.simway.io/schema/adm.json",
      specVersion: "0.0.0",
      createdAt: "2026-11-16T00:00:00Z",
      domainName: "OrderFulfillment",
      systemName: "OrderFulfillment System",
      aggregates: [],
    });
    const result = validateAdm(model);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("creates a blank default file under .spica/ in the current working directory", () => {
    const dir = path.join(TMP_DIR, "cwd");
    fs.mkdirSync(dir, { recursive: true });
    const prev = process.cwd();
    process.chdir(dir);
    try {
      const code = runCli(["new", "order-fulfillment"]);
      expect(code).toBe(0);
      const file = path.join(dir, ".spica", "OrderFulfillment.adm.json");
      expect(fs.existsSync(file)).toBe(true);
      const parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
      expect(parsed.domainName).toBe("OrderFulfillment");
      expect(parsed.systemName).toBe("OrderFulfillment System");
      expect(parsed.aggregates).toEqual([]);
      expect(parsed.actors).toBeUndefined();
      expect(validateAdm(parsed).valid).toBe(true);
    } finally {
      process.chdir(prev);
    }
  });

  it("writes to a custom output directory with --out", () => {
    const targetDir = path.join(TMP_DIR, "specs");
    const code = runCli(["new", "billing", "--out", targetDir]);
    expect(code).toBe(0);
    expect(fs.existsSync(path.join(targetDir, "Billing.adm.json"))).toBe(true);
  });

  it("uses SPICA_OUTPUT_DIR as a directory and lets --out override it", () => {
    const configuredDir = path.join(TMP_DIR, "configured.json");
    const explicitFile = path.join(TMP_DIR, "explicit.adm.json");
    vi.stubEnv("SPICA_OUTPUT_DIR", configuredDir);
    try {
      expect(runCli(["new", "billing"])).toBe(0);
      expect(fs.existsSync(path.join(configuredDir, "Billing.adm.json"))).toBe(true);
      expect(runCli(["new", "orders", "--out", explicitFile])).toBe(0);
      expect(fs.existsSync(explicitFile)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("rejects an empty SPICA_OUTPUT_DIR", () => {
    vi.stubEnv("SPICA_OUTPUT_DIR", " ");
    try {
      expect(() => runCli(["new", "billing"])).toThrow("SPICA_OUTPUT_DIR must be a non-empty directory path.");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("writes to an explicit file path when --out ends in .json", () => {
    const targetFile = path.join(TMP_DIR, "custom-name.adm.json");
    const code = runCli(["new", "billing", "--out", targetFile]);
    expect(code).toBe(0);
    expect(fs.existsSync(targetFile)).toBe(true);
    const parsed = JSON.parse(fs.readFileSync(targetFile, "utf-8"));
    expect(parsed.domainName).toBe("Billing");
  });

  it("sets the system title and primary actor with --title and --actor", () => {
    const targetFile = path.join(TMP_DIR, "custom-metadata.adm.json");
    const code = runCli([
      "new",
      "billing",
      "--title=Billing Platform",
      "--actor",
      "Customer",
      "--out",
      targetFile,
    ]);

    expect(code).toBe(0);
    const parsed = JSON.parse(fs.readFileSync(targetFile, "utf-8"));
    expect(parsed.systemName).toBe("Billing Platform");
    expect(parsed.actors).toEqual([{ name: "Customer" }]);
    expect(validateAdm(parsed).valid).toBe(true);
  });

  it("rejects missing values for metadata flags and unknown model-element flags", () => {
    expect(runCli(["new", "billing", "--title"])).toBe(1);
    expect(runCli(["new", "billing", "--actor="])).toBe(1);
    expect(runCli(["new", "billing", "--aggregate", "Example"])).toBe(1);
  });

  it("guards against overwriting an existing file without --force", () => {
    const targetFile = path.join(TMP_DIR, "guard.adm.json");
    fs.writeFileSync(targetFile, "CUSTOM", "utf-8");

    const code = runCli(["new", "billing", "--out", targetFile]);
    expect(code).toBe(1);
    expect(fs.readFileSync(targetFile, "utf-8")).toBe("CUSTOM");
  });

  it("overwrites an existing file with --force", () => {
    const targetFile = path.join(TMP_DIR, "force.adm.json");
    fs.writeFileSync(targetFile, "CUSTOM", "utf-8");

    const code = runCli(["new", "billing", "--out", targetFile, "--force"]);
    expect(code).toBe(0);
    const parsed = JSON.parse(fs.readFileSync(targetFile, "utf-8"));
    expect(parsed.domainName).toBe("Billing");
  });

  it("emits machine-readable JSON with --json", () => {
    const targetFile = path.join(TMP_DIR, "json-out.adm.json");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = runCli(["new", "billing", "--out", targetFile, "--json"]);
    const output = logSpy.mock.calls.map((c) => c.join(" ")).join("\n");
    logSpy.mockRestore();

    expect(code).toBe(0);
    const parsed = JSON.parse(output);
    expect(parsed.domain).toBe("Billing");
    expect(parsed.aggregates).toBe(0);
    expect(parsed.validated).toBe(true);
    expect(parsed.states).toBeUndefined();
    expect(parsed.commands).toBeUndefined();
    expect(parsed.path).toBe(targetFile);
    expect(fs.existsSync(targetFile)).toBe(true);
  });

  it("returns exit code 1 when domain is missing and stdin is not a TTY", () => {
    const code = runCli(["new"]);
    expect(code).toBe(1);
  });
});
