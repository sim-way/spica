import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distPath = path.join(packageRoot, "dist");
const buildInfo = { builtAt: new Date().toISOString() };

fs.mkdirSync(distPath, { recursive: true });
fs.writeFileSync(
  path.join(distPath, "build-info.json"),
  `${JSON.stringify(buildInfo, null, 2)}\n`,
  "utf8",
);
