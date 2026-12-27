// npm run test:e2e   browser tests on an isolated local Convex with a SIMULATED speech service.
// npm run test:live  the same golden path on your development deployment with the REAL AssemblyAI.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { FakeProvider } from "../tests/fake-provider.mjs";

const live = process.argv.includes("--live");
const root = resolve(import.meta.dirname, "..");
const stage = resolve(root, ".e2e");
const dir = live ? root : resolve(stage, "app");
const convexBin = resolve(root, "node_modules/convex/bin/main.js");
const nextBin = resolve(root, "node_modules/next/dist/bin/next");
const running = [];
// Simulated tests never use a signed-in Convex account, so they cannot create or change anything online.
if (!live) process.env.CONVEX_AGENT_MODE = "anonymous";

function stopAll() {
  for (const child of running) {
    if (child.exitCode !== null) continue;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill();
  }
}
process.on("exit", stopAll);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

function start(args, options, ready, label) {
  const child = spawn(process.execPath, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  running.push(child);
  return new Promise((ok, fail) => {
    let log = "";
    const timer = setTimeout(() => fail(new Error(`${label} did not start:\n${log.slice(-3000)}`)), 180_000);
    const read = (chunk) => {
      log += chunk;
      if (ready.test(log)) { clearTimeout(timer); ok(child); }
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("exit", (code) => { clearTimeout(timer); fail(new Error(`${label} stopped (${code}):\n${log.slice(-3000)}`)); });
  });
}
const convex = (...args) => execFileSync(process.execPath, [convexBin, ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180_000 });

function makeMedia() {
  const out = resolve(stage, "media");
  mkdirSync(out, { recursive: true });
  const ff = (name, ...args) => {
    if (!existsSync(resolve(out, name))) execFileSync("ffmpeg", ["-v", "error", "-y", ...args, resolve(out, name)]);
  };
  const station = resolve(root, "fixtures/Station.mp4");
  ff("hevc.mp4", "-i", station, "-c:v", "libx265", "-x265-params", "log-level=error", "-c:a", "copy");
  ff("no-audio.mp4", "-i", station, "-an", "-c:v", "copy");
  ff("long.mp4", "-f", "lavfi", "-i", "color=black:s=64x64:r=1:d=660", "-f", "lavfi", "-i", "anullsrc=r=8000:cl=mono", "-shortest", "-c:v", "libx264", "-c:a", "aac");
  // Close to the size limit, so the real upload and memory path is exercised.
  ff("large.mp4", "-stream_loop", "3", "-i", station, "-vf", "scale=1280:720,noise=alls=60:allf=t", "-c:v", "libx264", "-b:v", "6M", "-minrate", "6M", "-maxrate", "6M", "-bufsize", "6M", "-c:a", "aac", "-t", "58");
  writeFileSync(resolve(out, "too-big.mp4"), Buffer.alloc(51 * 1024 * 1024));
}

try {
  let fake = null;
  if (!live) {
    makeMedia();
    fake = new FakeProvider();
    const server = createServer((req, res) => {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", async () => {
        const body = Buffer.concat(chunks);
        const json = (status, value, headers = {}) => { res.writeHead(status, { "content-type": "application/json", ...headers }); res.end(JSON.stringify(value)); };
        if (req.url === "/__state") {
          if (req.method === "POST") { fake.reset(); Object.assign(fake, JSON.parse(body.toString() || "{}")); }
          if (req.method === "PATCH") Object.assign(fake, JSON.parse(body.toString()));
          return json(200, { requests: fake.requests, submits: fake.submits, deleted: fake.deleted, fetchedBytes: fake.fetchedBytes });
        }
        if (req.method === "POST") {
          fake.lastBody = JSON.parse(body.toString());
          // Open the video from its address with no sign-in, as the real service has to.
          const file = await fetch(fake.lastBody.audio_url).catch(() => null);
          fake.fetchedBytes = file?.ok ? (await file.arrayBuffer()).byteLength : 0;
          fake.jobError = fake.fetchedBytes ? null : "Download error, unable to access file";
        }
        const answer = fake.handle(req.method, req.url);
        if (!answer) return req.socket.destroy();
        json(answer.status, answer.body, answer.headers);
      });
    });
    await new Promise((ok) => server.listen(4599, "127.0.0.1", ok));
    // Always a new database: rows from an earlier version may not fit the current schema.
    for (const old of ["convex", ".convex", ".env.local"]) rmSync(resolve(dir, old), { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    cpSync(resolve(root, "convex"), resolve(dir, "convex"), { recursive: true });
    writeFileSync(resolve(dir, "package.json"), JSON.stringify({ name: "scorpio-e2e", private: true, type: "module", dependencies: { convex: "*" } }));
  }

  const envFile = resolve(dir, ".env.local");
  const readUrl = () => existsSync(envFile) && /^NEXT_PUBLIC_CONVEX_URL=(\S+)/m.exec(readFileSync(envFile, "utf8"))?.[1];
  if (live) {
    // AssemblyAI has to open the video from its Convex address, so a deployment on this computer can't work.
    if (!readUrl() || /\/\/(127\.|localhost)/.test(readUrl())) {
      console.error("\nLIVE TEST NOT RUN: this project uses a Convex deployment on this computer, and AssemblyAI can't open a video there.\nMove to a free Convex cloud development deployment first. README.md, \"Run your own copy\", has the steps.\n");
      process.exit(2);
    }
    convex("dev", "--once", "--typecheck", "disable");
  } else {
    writeFileSync(envFile, existsSync(envFile) ? readFileSync(envFile) : "NEXT_PUBLIC_CONVEX_URL=\n");
    // Reuse the downloaded backend, so tests don't depend on reaching GitHub.
    const config = [dir, root].map((d) => resolve(d, ".convex/local/default/config.json")).find(existsSync);
    const version = config && JSON.parse(readFileSync(config, "utf8")).backendVersion;
    const local = [...(version ? ["--local-backend-version", version] : []), "--local-cloud-port", "3310", "--local-site-port", "3311"];
    // A new local database asks Convex's servers for a version number, which can fail on a poor connection.
    for (let tries = 1; ; tries++) {
      try {
        await start([convexBin, "dev", "--typecheck", "disable", "--tail-logs", "disable", ...local], { cwd: dir }, /functions ready/, "Convex");
        break;
      } catch (error) {
        if (tries === 4 || !/fetch/i.test(error.message)) throw error;
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }
  const url = readUrl();
  if (!url) throw new Error("No NEXT_PUBLIC_CONVEX_URL was written by Convex.");

  if (live) {
    if (!/^ASSEMBLYAI_API_KEY\b/m.test(convex("env", "list"))) {
      console.error("\nLIVE TEST NOT RUN: ASSEMBLYAI_API_KEY is not set on the Convex deployment.\nSet it yourself with:  npx convex env set ASSEMBLYAI_API_KEY   (paste the key at its prompt, not in chat)\n");
      process.exit(2);
    }
    if (/^ASSEMBLYAI_BASE_URL\b/m.test(convex("env", "list"))) {
      console.error("LIVE TEST NOT RUN: ASSEMBLYAI_BASE_URL is set, so this deployment does not use the real service.");
      process.exit(2);
    }
  } else {
    convex("env", "set", "--force", "ASSEMBLYAI_API_KEY", "simulated-not-a-real-key");
    convex("env", "set", "--force", "ASSEMBLYAI_BASE_URL", "http://127.0.0.1:4599");
    convex("env", "set", "--force", "SCORPIO_DELAY_SCALE", "0.2");
    convex("env", "set", "--force", "SCORPIO_DAILY_TRANSCRIPTIONS", "1000");
    convex("env", "set", "--force", "SCORPIO_DAILY_MEGABYTES", "5000");
    convex("env", "set", "--force", "SCORPIO_VISITOR_TRANSCRIPTIONS", "1000");
    convex("env", "set", "--force", "SCORPIO_MONTHLY_MEGABYTES", "5000");
  }

  const port = live ? 3401 : 3400;
  const env = { ...process.env, NEXT_PUBLIC_CONVEX_URL: url, NEXT_DIST_DIR: live ? ".e2e/next-live" : ".e2e/next", NEXT_TELEMETRY_DISABLED: "1" };
  const built = spawnSync(process.execPath, [nextBin, "build"], { cwd: root, env, encoding: "utf8", timeout: 300_000 });
  if (built.status !== 0) throw new Error(`next build failed:\n${built.stdout}${built.stderr}`);
  await start([nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: root, env }, /Ready|started/i, "Next");

  const extra = process.argv.slice(2).filter((a) => a !== "--live");
  // Not spawnSync: the simulated service answers from this process while the tests run.
  const run = spawn(
    process.execPath,
    [resolve(root, "node_modules/@playwright/test/cli.js"), "test", ...(live ? ["golden"] : []), ...extra],
    {
      cwd: root, stdio: "inherit",
      env: { ...process.env, BASE_URL: `http://127.0.0.1:${port}`, CONVEX_DIR: dir, CONVEX_BIN: convexBin, MODE: live ? "live" : "simulated" },
    },
  );
  process.exit(await new Promise((done) => run.on("exit", (code) => done(code ?? 1))));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
