import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createRequire } from "node:module";
const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const children = [];
async function ready(url, child) {
  for (let i = 0; i < 90; i++) {
    if (child.exitCode !== null)
      throw new Error("Service exited before readiness: " + url);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return res;
    } catch {
      /* Server is still starting. */
    }
    await delay(500);
  }
  throw new Error("Timed out waiting for " + url);
}
function run(args, cwd) {
  const child = spawn(process.execPath, args, {
    cwd: resolve(root, cwd),
    stdio: "inherit",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  children.push(child);
  return child;
}
try {
  const api = run(["--env-file-if-exists=.env", "dist/server.js"], "backend");
  const health = await (
    await ready("http://localhost:5000/api/health", api)
  ).json();
  if (health.data?.service !== "collabai-api")
    throw new Error("Unexpected health response");
  const web = run(
    [require.resolve("next/dist/bin/next"), "start", "-p", "3000"],
    "frontend",
  );
  const html = await (await ready("http://localhost:3000", web)).text();
  if (!html.includes("CollabAI")) throw new Error("Missing CollabAI branding");
  console.info("PASS Express :5000 health and Next :3000 homepage");
} finally {
  await Promise.all(
    children.map(async (child) => {
      if (child.exitCode !== null || child.signalCode) return;
      const stopped = once(child, "exit");
      child.kill();
      await stopped;
    }),
  );
}
