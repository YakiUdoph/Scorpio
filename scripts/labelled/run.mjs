// npm run labelled -- local-whisper tuning      add "save" to write evidence/
import { spawnSync } from "node:child_process";
const [by = "local-whisper", group = "tuning", save = ""] = process.argv.slice(2);
const run = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "--config", "scripts/labelled/vitest.config.ts", "--reporter", "verbose"], {
  stdio: "inherit", env: { ...process.env, LABELLED_BY: by, LABELLED_GROUP: group, LABELLED_SAVE: save },
});
process.exit(run.status ?? 1);
