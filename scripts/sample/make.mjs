// node scripts/sample/make.mjs   Redraws the sample film and the share image. The front page draws its own copy (app/scene.tsx).
// Needs ffmpeg and Google Chrome. The voice is copied unchanged from the film it replaces.
import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DURATION, frame, gateBack, truck } from "./scenes.mjs";

const root = resolve(import.meta.dirname, "../..");
const film = resolve(root, "public/sample/Station.mp4");
const temp = mkdtempSync(join(tmpdir(), "scorpio-"));
const FPS = 24;
const font = readFileSync(resolve(root, "node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2")).toString("base64");
const wide = readFileSync(resolve(root, "node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2")).toString("base64");
const face = `@font-face{font-family:"Archivo Variable";font-weight:100 900;font-stretch:62% 125%;src:url(data:font/woff2;base64,${wide})}@font-face{font-family:"Atkinson Hyperlegible Next Variable";font-weight:200 800;src:url(data:font/woff2;base64,${font})}`;

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.setContent(`<style>${face}body{margin:0}svg{display:block}</style><svg viewBox="0 0 1280 720" width="1280" height="720">${frame(0)}</svg>`);
await page.evaluate(() => document.fonts.ready);

const out = join(temp, "film.mp4");
const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(FPS), "-i", "-", "-i", film,
  "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
const done = new Promise((ok, fail) => ffmpeg.on("exit", (code) => (code ? fail(new Error("ffmpeg failed")) : ok())));
for (let n = 0; n < Math.round(DURATION * FPS); n++) {
  await page.evaluate((s) => { document.querySelector("svg").innerHTML = s; }, frame(n / FPS));
  ffmpeg.stdin.write(await page.screenshot({ type: "jpeg", quality: 95 }));
}
ffmpeg.stdin.end();
await done;
const sound = (f) => execFileSync("ffmpeg", ["-v", "error", "-i", f, "-map", "0:a", "-c", "copy", "-f", "md5", "-"], { encoding: "utf8" }).trim();
if (sound(out) !== sound(film)) throw new Error("The voice changed, so the saved words would no longer be true.");
copyFileSync(out, film);
copyFileSync(out, resolve(root, "fixtures/Station.mp4"));

await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<style>${face}body{margin:0;position:relative;overflow:hidden;font-family:"Atkinson Hyperlegible Next Variable"}svg{display:block;margin-top:-22px}
  p{position:absolute;left:0;right:0;bottom:34px;margin:0;text-align:center}span{background:#0f0624;color:#ffe14a;font-size:46px;font-weight:650;padding:8px 20px 12px}
  h1{position:absolute;left:56px;top:36px;margin:0;color:#170a33;font:900 97px/.94 'Archivo Variable';font-stretch:125%;letter-spacing:-.035em;white-space:nowrap}</style>
  <svg viewBox="0 0 1280 720" width="1200">${gateBack(0, false)}<g transform="translate(700 616)">${truck()}</g></svg><h1>Do these subtitles<br>match your video?</h1><p><span>The ferry left the island before noon.</span></p>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: resolve(root, "app/opengraph-image.png") });
await browser.close();
rmSync(temp, { recursive: true });

const digest = createHash("sha256").update(readFileSync(film)).digest();
console.log(`Put these in convex/lib/sample.ts:\n["${digest.toString("hex")}", "${digest.toString("base64")}"]`);

