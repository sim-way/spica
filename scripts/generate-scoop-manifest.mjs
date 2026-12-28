import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseChecksums } from "./generate-homebrew-formula.mjs";

const REPO = "sim-way/spica";

export function renderScoopManifest({ version, checksums }) {
  const cleanVersion = version.replace(/^v/, "");
  const tag = `v${cleanVersion}`;
  const asset = "spica-windows-x64.zip";

  if (!checksums.has(asset)) {
    throw new Error(`Missing checksum for ${asset}`);
  }

  const manifest = {
    version: cleanVersion,
    description: "Open Domain-Model Specification & Multi-Lens Projection Toolchain for SDD",
    homepage: "https://spica.simway.io",
    license: "Apache-2.0",
    architecture: {
      "64bit": {
        url: `https://github.com/${REPO}/releases/download/${tag}/${asset}`,
        hash: checksums.get(asset),
      },
    },
    bin: "spica.exe",
  };

  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function main() {
  const args = process.argv.slice(2);
  let version;
  let checksumsPath;
  let outPath;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--version" && args[i + 1]) {
      version = args[++i];
    } else if (args[i] === "--checksums" && args[i + 1]) {
      checksumsPath = args[++i];
    } else if ((args[i] === "--out" || args[i] === "-o") && args[i + 1]) {
      outPath = args[++i];
    }
  }

  if (!version || !checksumsPath) {
    console.error("Usage: node scripts/generate-scoop-manifest.mjs --version <semver> --checksums <path> [--out <path>]");
    process.exit(1);
  }

  const checksums = parseChecksums(fs.readFileSync(path.resolve(process.cwd(), checksumsPath), "utf-8"));
  const manifest = renderScoopManifest({ version, checksums });

  if (outPath) {
    const resolved = path.resolve(process.cwd(), outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, manifest, "utf-8");
    console.log(`Generated Scoop manifest at ${resolved}`);
  } else {
    process.stdout.write(manifest);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
