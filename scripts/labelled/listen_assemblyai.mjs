// Runs the labelled recordings through Scorpio on the Convex cloud development deployment, with REAL AssemblyAI.
// USES PAID CREDIT. Without --yes it only prints the minutes and the estimated cost.
// Usage: node scripts/labelled/listen_assemblyai.mjs WORK_DIR [--yes]
// First allow 14 videos from one visitor:  npx convex env set SCORPIO_VISITOR_TRANSCRIPTIONS 20
// Each recording is saved as soon as it is heard, so a second run only sends the ones still missing.
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

const PRICE_PER_HOUR = 0.21; // assemblyai-stt-3-7, assemblyai.com/pricing, read 24 December 2026.
const [work] = process.argv.slice(2);
const { recordings } = JSON.parse(readFileSync("tests/labelled/pairs.json", "utf8"));
const out = "tests/labelled/words-assemblyai.json";
const saved = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { source: "", requests: 0, words: {} };
const missing = Object.keys(recordings).filter((name) => !saved.words[name]);
const minutes = missing.reduce((sum, name) => sum + recordings[name].durationMs, 0) / 60_000;
const cost = (minutes / 60) * PRICE_PER_HOUR;
console.log(`${missing.length} recordings to send, ${minutes.toFixed(2)} minutes, about ${cost.toFixed(3)} US dollars of credit.`);
if (!process.argv.includes("--yes")) {
  console.log("Nothing sent. Add --yes to send them.");
  process.exit(0);
}

const url = /^NEXT_PUBLIC_CONVEX_URL=(\S+)/m.exec(readFileSync(".env.local", "utf8"))?.[1];
if (!url || /\/\/(127\.|localhost)/.test(url)) throw new Error("This needs a Convex cloud development deployment.");
const convex = (...args) =>
  execFileSync(process.execPath, ["node_modules/convex/bin/main.js", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const settings = convex("env", "list");
if (!/^ASSEMBLYAI_API_KEY\b/m.test(settings) || /^ASSEMBLYAI_BASE_URL\b/m.test(settings)) {
  throw new Error("This deployment does not use the real AssemblyAI service.");
}

const client = new ConvexHttpClient(url);
async function call(name, args) {
  const answer = await client.mutation(makeFunctionReference(`reviews:${name}`), args);
  if (!answer.ok) throw new Error(answer.error);
  return answer;
}
// The subtitles don't matter here. Every pair is scored later from the saved words.
const subtitles = { name: "placeholder.srt", text: "1\n00:00:01,000 --> 00:00:03,000\nplaceholder caption\n" };

for (const name of missing) {
  const secret = randomBytes(32).toString("base64url");
  await call("create", { secret });
  try {
    const { url: address } = await call("createUploadUrl", { secret });
    const res = await fetch(address, { method: "POST", headers: { "content-type": "video/mp4" }, body: readFileSync(`${work}/${name}.mp4`) });
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
    const { storageId } = await res.json();
    await call("check", { secret, requestId: randomUUID(), subtitles, video: { storageId, name: `${name}.mp4` } });
    const stop = Date.now() + 10 * 60_000;
    let pair;
    do {
      await new Promise((done) => setTimeout(done, 2000));
      pair = (await client.query(makeFunctionReference("reviews:get"), { secret })).pair;
    } while (pair.step !== "done" && pair.step !== "failed" && Date.now() < stop);
    const heard = JSON.parse(convex("run", "jobs:heard", JSON.stringify({ secret })));
    // A recording without speech may end in a plain message, and has no words.
    const silent = recordings[name].speech === "none" && pair.step === "failed" && !heard.words;
    if (pair.step !== "done" && !silent) throw new Error(`${name}: ${pair.problem?.message ?? "It took too long."}`);
    if (heard.model) saved.source = `AssemblyAI ${heard.model}`;
    saved.requests += heard.requests;
    saved.words[name] = heard.words ?? [];
    writeFileSync(out, `${JSON.stringify(saved)}\n`);
    console.log(name, saved.words[name].length, "words", silent ? `(${pair.problem.message})` : "");
  } finally {
    // Clears the check this script made, with its video.
    await call("remove", { secret }).catch(() => console.error(`${name}: still stored; it expires within 24 hours.`));
  }
}
console.log(`Done. ${saved.requests} transcription requests in all.`);
