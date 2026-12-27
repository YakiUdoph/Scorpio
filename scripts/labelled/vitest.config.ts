import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["scripts/labelled/report.test.ts"], environment: "node" } });
