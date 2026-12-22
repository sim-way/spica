import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const bundlePath = resolve(process.argv[2] ?? "dist/index.js");

try {
  const bundle = await readFile(bundlePath, "utf8");

  if (bundle.includes("jsxDEV")) {
    throw new Error(`FATAL: jsxDEV leaked into ${bundlePath}`);
  }

  console.log(`Verified production bundle: ${bundlePath}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
