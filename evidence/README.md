# Results as recorded

Written by the tests, not by hand. [docs/EVIDENCE.md](../docs/EVIDENCE.md) explains what each one shows and what it doesn't.

| File | Speech service | From |
|---|---|---|
| `golden-live.json` | **Real AssemblyAI**, EU server | `npm run test:live`, 27 December 2026 |
| `golden-live-us.json` | **Real AssemblyAI**, US server | `npm run test:live`, 24 December 2026 |
| `labelled-assemblyai-all.json` | **Real AssemblyAI**, US server | The 34 labelled pairs, 27 December 2026 |
| `refused-key-live.json` | **Real AssemblyAI**, with an invalid key on purpose | 24 December 2026 |
| `labelled-local-whisper-tuning.json`, `labelled-local-whisper-unseen.json` | Whisper on our computer | The rehearsal of the labelled test, 24 December 2026 |
| `golden-simulated.json` | Simulated, so it proves nothing about AssemblyAI | `npm run test:e2e` |
