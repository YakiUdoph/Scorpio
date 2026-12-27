// npm run dev: starts the Convex backend, then the web page. Ctrl+C stops both.
import { spawn, spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const bin = (path) => resolve(root, "node_modules", path);
const children = [];
const stop = () => {
  for (const c of children) {
    if (c.exitCode !== null) continue;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill();
  }
};
process.on("exit", stop);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
const launch = (args, stdio) => {
  const child = spawn(process.execPath, args, { cwd: root, stdio });
  children.push(child);
  child.on("exit", (code) => process.exit(code ?? 1));
  return child;
};

const convex = launch([bin("convex/bin/main.js"), "dev"], ["inherit", "pipe", "pipe"]);
let web = false;
const relay = (out) => (chunk) => {
  out.write(chunk);
  if (!web && /functions ready/.test(String(chunk))) {
    web = true;
    launch([bin("next/dist/bin/next"), "dev"], ["ignore", "inherit", "inherit"]);
  }
};
convex.stdout.on("data", relay(process.stdout));
convex.stderr.on("data", relay(process.stderr));
