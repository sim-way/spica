import { execSync } from "node:child_process";

execSync("pnpm build && pnpm check:bundle", {
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "production" }
});
