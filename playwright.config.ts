import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e", workers: 1, retries: 0, timeout: 240_000, reporter: [["list"]],
  use: {
    baseURL: process.env.BASE_URL, viewport: { width: 1280, height: 800 },
    // Real Chrome, because Playwright's own Chromium cannot decode H.264.
    channel: "chrome", launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] },
  },
});
