# Scorpio

Do these subtitles belong to this cut? Scorpio compares a subtitle file with the words spoken in a video and plays the first place they part.

**Try it: [scorpio-subtitles.vercel.app](https://scorpio-subtitles.vercel.app)**. Press **See it catch a mistake**. No account needed.

## Run your own copy

You need Node 22 or later, Google Chrome, a free [Convex](https://www.convex.dev/) account and an [AssemblyAI](https://www.assemblyai.com/) API key.

AssemblyAI opens your video from its Convex address, so Convex has to run in the cloud. A Convex deployment on your own computer can't be reached, and Scorpio will say so without sending anything.

```
npm ci
npx convex login
npx convex dev --once --configure new --dev-deployment cloud
npx convex env set ASSEMBLYAI_API_KEY
npm run dev
```

Paste the key at the prompt, so it stays out of your shell history.

Open http://localhost:3000. Choose `fixtures/Station.mp4` and `fixtures/Other-cut.srt`, then press **Check subtitles**. Scorpio should point to 00:07, where the caption mentions a ferry and the recording describes a green truck. Press **Play this part** to hear it. **Use our sample** on the page loads the same video with subtitles from an earlier cut, and shows “A section was removed from the video”. **Try the matching subtitles** then clears it in one click. The first time, AssemblyAI listens to the sample. After that Scorpio uses the words it saved, says so on screen, and still compares your subtitles there and then. Then press **Replace subtitles** and choose `fixtures/Matching.srt`. Open the same address in a second tab to watch both change.

| Command | What it proves |
|---|---|
| `npm test` | Parsing, comparison and backend rules, with a simulated speech service |
| `npm run test:e2e` | The whole screen in Chrome, with a simulated speech service (needs `ffmpeg`) |
| `npm run test:live` | The main path in Chrome with **real AssemblyAI**. Uses one 16-second transcription |
| `npm run labelled -- assemblyai all` | How many wrong subtitle files are caught, on 34 labelled pairs, from the words **AssemblyAI** heard on 27 December 2026. Sends nothing. `local-whisper` works too |

**Status:** the main path passed with real AssemblyAI on one 16-second clip: on its US server on 24 December 2026 ([evidence](evidence/golden-live-us.json)), and on its EU server, which Scorpio uses now, on 27 December ([evidence](evidence/golden-live.json)). A labelled test with 14 more recordings ran on the US server on 27 December ([evidence](evidence/labelled-assemblyai-all.json)). [FOUNDATION.md](FOUNDATION.md) lists what is and isn't proven.

## What it tells you

One cause, with the time the subtitles stop matching and the time they match again:

- A section was added to the video, or removed from it.
- The video says something else here.
- The captions are early or late, by a fixed or growing amount.
- This looks like a different video.
- Needs a listen: there isn't enough evidence to say.

## How well it works

We made 34 pairs with a known answer from 14 short recordings (12.8 minutes). Half were kept aside while the matching was tuned, then scored once.

| Speech heard by | Pairs | Wrong subtitles caught | Missed | Right subtitles passed | False alarms | Unsure |
|---|---|---|---|---|---|---|
| **AssemblyAI** | Tuning (17) | 9 of 9 | 0 | 6 of 7 | 0 | 1 |
| **AssemblyAI** | Kept aside (17) | 9 of 9 | 0 | 7 of 7 | 0 | 0 |
| Local Whisper | Tuning (17) | 9 of 9 | 0 | 6 of 7 | 0 | 1 |
| Local Whisper | Kept aside (17) | 9 of 9 | 0 | 6 of 7 | 0 | 1 |

This run used AssemblyAI's US server. Scorpio has used the EU server since later that day, and we have not repeated the test there.

"Unsure" means a right file got "Needs a listen". Each group also has one pair with no speech, which should get "Needs a listen" and did. The AssemblyAI rows are its first and only run, with code that was frozen beforehand.

**Read this with care.**

- We made the edits ourselves, and both halves have the same kinds of edit. Real files will be messier.
- 6 recordings are real people reading books aloud, 6 are synthetic voices and 2 have no speech. There is no music under speech and nobody talks over anybody.
- 34 pairs is a small number. It can't show how often Scorpio is wrong in normal use.

Results for each pair are in `evidence/`. The scoring rules are in `scripts/labelled/score.ts`.

## How it works

1. The browser uploads the video to private Convex storage. The server reads only the file's header, to check its length and format before anything is paid for.
2. A Convex action gives AssemblyAI the video's address once and stores the timed words. The video never passes through the action (`convex/provider.ts`).
3. Each subtitle file becomes a numbered check, compared with those words (`convex/lib/compare.ts`). Changing subtitles never transcribes the video again.
4. A result is written only to its own check, and the page shows only the active one, so a late result cannot replace a newer one (`finishCheck` in `convex/jobs.ts`).

Before every paid request, Scorpio asks AssemblyAI whether it already has a job for that video, so a dropped connection doesn't mean paying twice.

## Similar tools

Checking whether subtitles fit a video is not a new idea. These came first, and several do things Scorpio doesn't.

| Tool | What it does | What differs here |
|---|---|---|
| [m314ss](https://github.com/m314dev/m314ss) | Asks the same question. Compares when captions start with when speech starts, rejects wrong subtitles and fixes timing, including subtitles from another cut | It doesn't look at the words, so it can't tell you what was said instead. Scorpio shows the caption beside the speech. m314ss works offline, fixes what it finds, and publishes a far larger test than ours, on [893 titles](https://github.com/m314dev/m314ss/blob/818601ff4956cf8b34e52ef8b291a0bc125524ce/README.md?plain=1#L216) |
| [submatch](https://github.com/vitormf/submatch) | The closest. Compares subtitle words with Whisper speech recognition, reports pass, drift, fail or unsure, and can score many subtitle files against one video | It samples 30-second windows and gives a score. Scorpio compares every caption with all the recognised speech, and plays the first place they part. submatch works offline, in dozens of languages and on long films |
| [alass](https://github.com/kaegi/alass) | Re-times subtitles to a video in any language, including across ad breaks and director's cuts | It fixes timing and assumes the file is the right one. Scorpio fixes nothing; it tells you whether to use the file |
| Nexidia QC | A commercial broadcast product. Its maker said it [checks that caption words match the audio](https://www.tvtechnology.com/the-wire-blog/thewireaspxentryid1394addview) (2013) and [shows caption errors in a review player](https://www.tvtechnology.com/news/nexidia-qc-v23-now-shipping) (2015) | It was built into broadcasters' systems. Scorpio is one web page for one editor. We couldn't tell whether Nexidia QC is still sold |

[Verifyarr](https://github.com/KlausHammer/Verifyarr) and [subtitle-checker](https://github.com/jonathanclase/subtitle-checker) also compare subtitles with recognised speech.

This table comes from each tool's own documentation, read on 24 December 2026. We have not run them against Scorpio, so it says nothing about which is more accurate.

## Limits

- English speech. MP4 with H.264 video, up to 50 MB and 10 minutes. SRT saved as UTF-8.
- Each visitor can check 8 new videos a day, and everyone together 40 videos or 400 MB a day, and 300 MB in 31 days. The owner of a copy can change these numbers. The public site has lower ones: 4 new videos a day for each visitor, and 20 videos or 100 MB for everyone. The sample keeps working when the limits are reached. New subtitles for the same video don't count.
- It checks timing and wording, not spelling. One wrong word in a matching caption, or drift under about two seconds, is not reported.
- "No mismatch found" covers only the speech it recognised. Unclear places say "Needs a listen".

## Privacy

AssemblyAI gets a private address for your video and downloads the whole file from it. The address can't be guessed, but it works for anyone who has it until the file is deleted. Scorpio asks AssemblyAI to delete its copy once the words are stored, and deletes everything of its own after 24 hours or when you press **Delete this check**. Scorpio uses AssemblyAI's [EU server](https://www.assemblyai.com/docs/deployment/data-residency). AssemblyAI says it doesn't [train its models](https://www.assemblyai.com/docs/data-retention-and-model-training) on files sent there. It keeps account and usage records in the United States. Anyone with a check's private link can see, change or delete it.

To limit use, Scorpio counts uploads per visitor. It never stores your network address, only a scrambled form of it that can't be linked from one day to the next.

The video in `fixtures/` is original, with a synthetic voice. Its pictures and the share image are drawn by `scripts/sample/`, and the front page by `app/scene.tsx`. Redrawing the pictures didn't change the voice, so results recorded with the earlier picture still apply.

## Credits

Type: [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type and [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), made by the Braille Institute to be easy to read (both [SIL Open Font License 1.1](https://openfontlicense.org/)).

The labelled test uses the words of [LibriSpeech](https://www.openslr.org/31/) recordings (dev-clean-2, by Vassil Panayotov and others, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). We joined the recordings end to end and spread the caption times evenly. The audio itself isn't in this repository; `scripts/labelled/make.py` rebuilds it.
