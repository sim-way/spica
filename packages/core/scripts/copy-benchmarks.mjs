import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src", "__benchmarks__", "ax-prompts.json");
const destDir = path.join(root, "dist", "__benchmarks__");

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, path.join(destDir, "ax-prompts.json"));
console.log("Copied AX prompt catalog to dist/__benchmarks__/ax-prompts.json");
