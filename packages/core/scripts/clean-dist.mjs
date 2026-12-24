import fs from "node:fs";
import { fileURLToPath } from "node:url";

const distDirectory = fileURLToPath(new URL("../dist/", import.meta.url));
fs.rmSync(distDirectory, { recursive: true, force: true });
