# Test files

| File | What it is |
|---|---|
| `Station.mp4` | 16 seconds of original narration in a synthetic voice (FFmpeg, flite voice slt), over scenes drawn by `scripts/sample/` |
| `Matching.srt` | The four lines as spoken |
| `Other-cut.srt` | The same times, but the last two lines are different. A check of length or timing alone can't tell the two files apart |

The sample on the page is a different film: `public/sample/Short-film.mp4`, with `Earlier-cut.srt` (subtitles from a longer cut whose middle section is no longer in the film) and `Matching.srt`. Automated tests use the words in `tests/recorded/short-film.json`, heard by a local speech model, not AssemblyAI.
