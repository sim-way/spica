import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseChecksums, renderHomebrewFormula } from "../../../scripts/generate-homebrew-formula.mjs";
import { renderScoopManifest } from "../../../scripts/generate-scoop-manifest.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const coreRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(coreRoot, "..", "..");

describe("Homebrew formula generator", () => {
  it("parses checksums.txt and renders a multi-platform Homebrew formula", () => {
    const checksumsText = [
      `${"a".repeat(64)}  spica-darwin-arm64.tar.gz`,
      `${"b".repeat(64)}  spica-darwin-x64.tar.gz`,
      `${"c".repeat(64)}  spica-linux-arm64.tar.gz`,
      `${"d".repeat(64)}  spica-linux-x64.tar.gz`,
      `${"e".repeat(64)}  spica-windows-x64.zip`,
    ].join("\n");

    const checksums = parseChecksums(checksumsText);
    const formula = renderHomebrewFormula({ version: "v0.0.14", checksums });

    expect(formula).toContain('version "0.0.14"');
    expect(formula).toContain("https://github.com/sim-way/spica/releases/download/v0.0.14/spica-darwin-arm64.tar.gz");
    expect(formula).toContain(`sha256 "${"a".repeat(64)}"`);
    expect(formula).toContain(`sha256 "${"d".repeat(64)}"`);
    expect(formula).toContain('bin.install "spica"');
  });

  it("throws when a required platform checksum is missing", () => {
    const checksums = parseChecksums(`${"a".repeat(64)}  spica-darwin-arm64.tar.gz`);
    expect(() => renderHomebrewFormula({ version: "0.0.14", checksums })).toThrow(/Missing checksum/);
  });
});

describe("Scoop manifest generator", () => {
  it("parses checksums.txt and renders a valid Windows Scoop manifest", () => {
    const checksumsText = `${"e".repeat(64)}  spica-windows-x64.zip\n`;
    const checksums = parseChecksums(checksumsText);
    const rendered = renderScoopManifest({ version: "v0.0.19-alpha", checksums });
    const manifest = JSON.parse(rendered);

    expect(manifest.version).toBe("0.0.19-alpha");
    expect(manifest.bin).toBe("spica.exe");
    expect(manifest.architecture["64bit"].url).toBe(
      "https://github.com/sim-way/spica/releases/download/v0.0.19-alpha/spica-windows-x64.zip"
    );
    expect(manifest.architecture["64bit"].hash).toBe("e".repeat(64));
  });

  it("throws when spica-windows-x64.zip checksum is missing", () => {
    const checksums = parseChecksums(`${"a".repeat(64)}  spica-linux-x64.tar.gz`);
    expect(() => renderScoopManifest({ version: "0.0.19-alpha", checksums })).toThrow(/Missing checksum/);
  });
});

describe("Zero-Node.js installers", () => {
  it("keeps install.sh with LF line endings and pre-release fallback", () => {
    const installSh = fs.readFileSync(path.join(repoRoot, "apps/web/public/install.sh"), "utf-8");
    expect(installSh).not.toContain("\r");
    expect(installSh).toContain("resolve_latest_tag");
    expect(installSh).toContain("/releases?per_page=10");
    expect(installSh).toContain("verify_sha256");
    expect(installSh).toContain("/usr/local/bin");
    expect(installSh).toContain(".local/bin");
  });

  it("supports pre-release fallback and checksum verification in install.ps1", () => {
    const installPs1 = fs.readFileSync(path.join(repoRoot, "apps/web/public/install.ps1"), "utf-8");
    expect(installPs1).toContain("Resolve-LatestTag");
    expect(installPs1).toContain("/releases?per_page=10");
    expect(installPs1).toContain("Get-FileHash");
    expect(installPs1).toContain("Checksum mismatch");
  });
});

describe("Alpha release packaging", () => {
  it("uses the public alpha version and includes package front matter", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(coreRoot, "package.json"), "utf-8"));

    expect(manifest.name).toBe("@simway/spica");
    expect(manifest.version).toBe("0.0.19-alpha");
    expect(manifest.repository).toEqual({
      type: "git",
      url: "https://github.com/sim-way/spica.git",
      directory: "packages/core",
    });
    expect(manifest.bin.spica).toBe("./dist/cli.js");
    expect(fs.existsSync(path.join(coreRoot, "README.md"))).toBe(true);
    expect(fs.existsSync(path.join(coreRoot, "LICENSE"))).toBe(true);
  });
});
