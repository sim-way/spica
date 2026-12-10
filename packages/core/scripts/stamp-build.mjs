import fs from "node:fs";
import { fileURLToPath } from "node:url";

const destination = fileURLToPath(new URL("../dist/buildTimestamp.js", import.meta.url));
fs.writeFileSync(destination, `export const BUILD_TIMESTAMP = ${JSON.stringify(new Date().toISOString())};\n`);
