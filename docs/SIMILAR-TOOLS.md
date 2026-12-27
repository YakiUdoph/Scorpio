# Similar tools

Checking whether subtitles fit a video is not a new idea. These came first, and several do things Scorpio doesn't.

| Tool | What it does | What differs here |
|---|---|---|
| [m314ss](https://github.com/m314dev/m314ss) | Asks the same question. Compares when captions start with when speech starts, rejects wrong subtitles and fixes timing, including subtitles from another cut | It doesn't look at the words, so it can't tell you what was said instead. Scorpio shows the caption beside the speech. m314ss works offline, fixes what it finds, and publishes a far larger test than ours, on [893 titles](https://github.com/m314dev/m314ss/blob/818601ff4956cf8b34e52ef8b291a0bc125524ce/README.md?plain=1#L216) |
| [submatch](https://github.com/vitormf/submatch) | The closest. Compares subtitle words with Whisper speech recognition, reports pass, drift, fail or unsure, and can score many subtitle files against one video | It samples 30-second windows and gives a score. Scorpio compares every caption with all the recognised speech, and plays the first place they part. submatch works offline, in dozens of languages and on long films |
| [alass](https://github.com/kaegi/alass) | Re-times subtitles to a video in any language, including across ad breaks and director's cuts | It fixes timing and assumes the file is the right one. Scorpio fixes nothing; it tells you whether to use the file |
| Nexidia QC | A commercial broadcast product. Its maker said it [checks that caption words match the audio](https://www.tvtechnology.com/the-wire-blog/thewireaspxentryid1394addview) (2013) and [shows caption errors in a review player](https://www.tvtechnology.com/news/nexidia-qc-v23-now-shipping) (2015) | It was built into broadcasters' systems. Scorpio is one web page for one editor. We couldn't tell whether Nexidia QC is still sold |

[Verifyarr](https://github.com/KlausHammer/Verifyarr) and [subtitle-checker](https://github.com/jonathanclase/subtitle-checker) also compare subtitles with recognised speech.

This comes from each tool's own documentation, read on 24 December 2026. We have not run them against Scorpio, so it says nothing about which is more accurate.
