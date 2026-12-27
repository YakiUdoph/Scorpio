# Evidence

What has been shown to work, how, and what hasn't been tested. **Real** means AssemblyAI's own service answered. **Simulated** means a stand-in answered, which tests Scorpio's own behaviour and proves nothing about AssemblyAI.

Contents: [summary](#summary) · [live test](#the-live-test) · [labelled test](#the-labelled-test) · [speed and cost](#speed-and-cost) · [automated tests](#automated-tests) · [what failed](#what-failed-and-what-changed) · [not tested](#not-tested)

## Summary

| Claim | How it was checked | Speech | Result file or test |
|---|---|---|---|
| The whole path works: wrong subtitles, playback, right subtitles, two views, deletion | Chrome against a Convex cloud deployment, on 24 and 27 December 2026 | **Real** | [`golden-live-us.json`](../evidence/golden-live-us.json), [`golden-live.json`](../evidence/golden-live.json) |
| 18 of 18 wrong files caught, 0 false alarms on 14 right ones, 1 unsure | 34 labelled pairs, 27 December | **Real** | [`labelled-assemblyai-all.json`](../evidence/labelled-assemblyai-all.json) |
| One transcription serves two checks | Scorpio's own count in the live test | **Real** | `transcriptionRequests: 1` in both live files |
| A bad key gives a plain message and no verdict | The real endpoint with an invalid key | **Real** | [`refused-key-live.json`](../evidence/refused-key-live.json) |
| A late result can't replace a newer one | The first comparison was run again after the second had finished | **Forced**, see below | `finishedAt` in the live files, `tests/backend.test.ts` |
| Outages, rate limits, lost answers and slow jobs | Automated tests | Simulated | `tests/backend.test.ts`, `e2e/failures.spec.ts` |
| Another visitor can't read, change or delete a check | Automated tests | Simulated | `tests/backend.test.ts` |
| The public site works | By hand in Chrome on 27 December, at desktop and phone size | **Real** for the first sample and one 62-second upload, saved words after that. The sample film was replaced later the same day | [`hackathon.md`](../hackathon.md) |

## The live test

`npm run test:live` drives Chrome through the main path ([`e2e/golden.spec.ts`](../e2e/golden.spec.ts)). It passed on AssemblyAI's US server on 24 December and on its EU server, which Scorpio uses now, on 27 December.

What it checks:

- The model `assemblyai-stt-3-7` hears "The green truck arrived at the north gate" where the caption mentions a ferry, and the page says "Check 00:07".
- **Play this part** moves the video to just before the caption and stops after it.
- Replacing the subtitles in one tab changes both tabs, and both keep the new answer after a refresh.
- A wrong private link shows nothing.
- Deleting closes both views, the video's address stops working, and AssemblyAI accepts the request to delete its copy.

What it doesn't show:

- **Accuracy.** It is one 16-second clip with a synthetic voice.
- **A natural race.** The late result was forced with an operator command. AssemblyAI itself didn't answer late.
- **AssemblyAI's own count.** Requests are counted by Scorpio. We didn't compare them with AssemblyAI's usage page.

## The labelled test

**Question:** given subtitles with a known answer, how often is Scorpio right?

**Recordings.** 14, lasting 12.84 minutes. Six are real people reading books aloud ([LibriSpeech](https://www.openslr.org/31/) dev-clean-2), six are our own scripts read by synthetic voices, two of them noisy, and two have no speech.

**Pairs.** 34. Some keep the right subtitles, including shortened, paraphrased and slightly mistimed ones. In the others we added, removed or replaced a section, moved the captions, changed the frame rate, or used another recording's captions.

**Rules.**

1. The scoring rules were written before any result was seen ([`score.ts`](../scripts/labelled/score.ts)).
2. The recordings were split in two. Tuning used one half only.
3. The matching code was frozen on 24 December, before the other half was first scored. Its SHA-256 starts `dabfad83` and is in every labelled result file. One rule was added on 27 December, after the scoring ([why](#what-failed-and-what-changed)). The new code, `b7eb4998`, compared the same saved words again and gave the same 34 answers, causes and places. That rule was found and checked on eight right files, four of them from the half kept aside, so for the new code that half is no longer unseen. The table below is the frozen code's result.
4. AssemblyAI heard each recording once, on 27 December. The result was scored once.

| Speech heard by | Half | Wrong files caught | Missed | Right files passed | False alarms | Unsure |
|---|---|---|---|---|---|---|
| **AssemblyAI** | Tuning | 9 of 9 | 0 | 6 of 7 | 0 | 1 |
| **AssemblyAI** | Kept aside | 9 of 9 | 0 | 7 of 7 | 0 | 0 |
| Whisper on our computer, as a rehearsal | Tuning | 9 of 9 | 0 | 6 of 7 | 0 | 1 |
| Whisper on our computer, as a rehearsal | Kept aside | 9 of 9 | 0 | 6 of 7 | 0 | 1 |

Each half also has one pair with no speech. Both got "Needs a listen", which is the right answer.

With AssemblyAI, by kind of mistake:

| Subtitles | Pairs | Result |
|---|---|---|
| Section added to the video | 4 | 4 caught |
| Section removed from the video | 4 | 4 caught |
| Section replaced | 2 | 2 caught |
| Captions early, late or slipping | 6 | 6 caught |
| Another recording's captions | 2 | 2 caught |
| Right subtitles | 14 | 13 passed, 1 unsure (a paraphrase) |
| No speech to compare with | 2 | 2 "Needs a listen" |

All 18 caught files got the right cause and no extra findings. The place, the time it matches again and the size of the shift were within the tolerances in `score.ts`: one caption, 5 seconds and 1 second.

**Why these numbers don't predict real use**

- We made the edits, and both halves have the same kinds of edit.
- Reading aloud is clean speech. Nobody talks over anybody, and there is no music under speech.
- The numbers are small. 9 of 9 still leaves room for a real miss rate of up to about 28% (95% confidence).
- The tuning used Whisper's words, so AssemblyAI's words were new to the code, but the recordings in the tuning half were not.
- This run used AssemblyAI's US server. We haven't repeated it on the EU server.

**Recompute it:** `npm run labelled -- assemblyai all` compares the 34 pairs again with the words AssemblyAI heard. It needs no key and sends nothing. `tests/labelled.test.ts` fails if any answer, cause or place differs from the published file.

## Speed and cost

| Step | Time | Where |
|---|---|---|
| First check of a 16-second clip | 9.5 s, 10.8 s and 11.9 s | US development, public site, EU development |
| First check of a 62-second upload | 11.6 s | Public site |
| New subtitles for the same video | 0.5 s and 1.8 s | US and EU development |
| The sample, from saved words | 2 to 3 s | Public site |

Each is a single measurement, not an average.

| Run | Requests | Audio | At list price |
|---|---|---|---|
| Live tests, 24 and 27 December | 2 | 32 seconds | about $0.002 |
| Labelled test | 14 | 12.84 minutes | about $0.045 |
| Checks on the public site at release | 2 | 78 seconds | about $0.005 |

## Automated tests

101 tests run with `npm test`. 13 more run in Chrome with `npm run test:e2e`. All of them use a simulated speech service or recorded words.

| File | Covers |
|---|---|
| `tests/lib.test.ts` | Reading SRT and MP4 files, evening out text, every named cause, silence and unclear speech, speed at the largest input |
| `tests/backend.test.ts` | One transcription for two checks, late and duplicate results, every kind of outage, limits, privacy, deletion and expiry |
| `tests/recorded.test.ts` | Matching on real recognition mistakes, made by Whisper |
| `tests/labelled.test.ts` | The published accuracy table |
| `tests/ties.test.ts` | The lines that join captions to speech |
| `e2e/golden.spec.ts` | The main path, in two tabs |
| `e2e/failures.spec.ts` | Bad files, outages, refresh during a check, double clicks, a file near the size limit, phone and tablet width, keyboard only |

## What failed, and what changed

- **Captions 3 seconds late were called matching.** The comparison now measures when each caption's words are spoken, and about two seconds either way is tolerated on purpose.
- **A whole file about 3 seconds early could still be called fine.** Moving captions earlier leaves the first one held at 00:00, where it can still fit, and the step after it was too small to be named. Found on 27 December, after the scoring, by moving every right file in small steps. Scorpio now also counts captions: a third of them out of time, or three in a row by 2.5 seconds, is a mismatch. With AssemblyAI's words, the eight right files moved by 2.2 to 6 seconds either way are now all caught, and the new rule added no false alarm in 8,000 loosely timed variations of them (each caption up to 0.8 seconds off, the file up to 1 second off). 19 of those were already flagged by the older rules.
- **A paraphrase raised a false alarm, and a slow frame-rate slip was missed,** in the first run on the tuning half. Both rules were changed before the other half was opened.
- **A section replaced in the middle was called fine,** and very repetitive speech took 7 seconds to compare. Both are fixed and tested.
- **A failed job could be mistaken for a new one,** because a stored video keeps its address between tries. Failed jobs are now ignored.
- **Trying again could have paid twice** when AssemblyAI couldn't be asked about an earlier lost request. Scorpio now stops and says it isn't sure.
- **A quick click could send the earlier files again** while the sample was loading. Found on the public site, fixed, and covered by a test.
- **Two test assertions passed no matter what.** They now check the text they were meant to.
- **A first new sample failed on the public site.** The daily limit refused its video, so the page was put back within minutes. The redesign after it kept a film AssemblyAI had already heard.

## Not tested

- An independent editor with their own files. This is the biggest gap.
- A real phone, Safari, Firefox or a screen reader. Phone and tablet widths were checked in desktop Chrome.
- Music under speech, people talking over each other, strong accents, and languages other than English.
- Accuracy side by side with [similar tools](SIMILAR-TOOLS.md).
- Many people using it at once.
