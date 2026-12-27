"""Build the labelled test: recordings, and subtitle files made to look like they came from other cuts.

Usage: python -I scripts/labelled/make.py LIBRISPEECH_DIR WORK_DIR     (needs ffmpeg with flite, and numpy)
Writes tests/labelled/pairs.json, and MP4 files in WORK_DIR for the speech service.

Real speech: LibriSpeech dev-clean-2 (openslr.org/31), volunteers reading public-domain books, CC BY 4.0.
Its text has no times inside an utterance, so captions are spread evenly by length, as a rough human would.
"""
import json, random, re, subprocess, sys, wave
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
import stories as st

libri, work = Path(sys.argv[1]), Path(sys.argv[2])
work.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[2]
RATE = 16000
rng = random.Random(20261224)

def ff(*args): subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True)
def load(path):
    out = work / "part.wav"
    ff("-i", path, "-ar", RATE, "-ac", 1, out)
    with wave.open(str(out)) as w: return np.frombuffer(w.readframes(w.getnframes()), np.int16)
def silence(seconds): return np.zeros(int(RATE * seconds), np.int16)
def line(text, start, end): return {"start": round(start * 1000), "end": round(end * 1000), "text": text}

def split(text, start, end):
    """Captions of at most 10 words."""
    words = text.split()
    n = -(-len(words) // 10)
    parts = [words[len(words) * i // n: len(words) * (i + 1) // n] for i in range(n)]
    total, at, out = len(text), start, []
    for p in parts:
        t = " ".join(p); d = (end - start) * (len(t) + 1) / (total + 1)
        out.append(line(t, at, at + d)); at += d
    return out

def human(chapter, seconds):
    """Consecutive utterances from one chapter; what follows them is kept as text that isn't in the video."""
    texts = dict(l.split(" ", 1) for l in next(chapter.glob("*.trans.txt")).read_text().splitlines())
    pcm, lines, spare = [silence(0.4)], [], []
    at = 0.4
    for f in sorted(chapter.glob("*.flac")):
        text = texts[f.stem].capitalize()
        if at < seconds:
            a = load(f); d = len(a) / RATE
            lines += split(text, at, at + d); pcm += [a, silence(0.3)]; at += d + 0.3
        elif len(spare) < 12: spare += [c["text"] for c in split(text, 0, 1)]
    return np.concatenate(pcm), lines, spare

def synthetic(script, voice, noise=0.0, lead=0.4):
    pcm, lines, at = [silence(lead)], [], lead
    for text, _ in script:
        out = work / "say.wav"
        ff("-f", "lavfi", "-i", "flite=text='" + text.replace("'", "\u2019") + f"':voice={voice}", "-ar", RATE, "-ac", 1, out)
        a = load(out); d = len(a) / RATE
        lines.append(line(text, at, at + d)); pcm += [a, silence(0.8)]; at += d + 0.8
    a = np.concatenate(pcm)
    if noise:
        hiss = np.random.default_rng(7).normal(0, noise * 32768, len(a))
        a = np.clip(a + hiss, -32768, 32767).astype(np.int16)
    return a, lines

def move(lines, ms): return [{**c, "start": c["start"] + ms, "end": c["end"] + ms} for c in lines if c["start"] + ms >= 0]
def timed(texts, at):
    out = []
    for t in texts:
        d = max(1500, 380 * len(t.split())); out.append({"start": at, "end": at + d, "text": t}); at += d + 250
    return out, at

recordings, pairs = {}, []
def record(name, kind, pcm, group, about):
    wav = work / f"{name}.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(pcm.tobytes())
    ff("-f", "lavfi", "-i", f"color=black:s=320x180:r=5:d={len(pcm) / RATE:.3f}", "-i", wav, "-c:v", "libx264", "-c:a", "aac", "-b:a", "96k", "-shortest", work / f"{name}.mp4")
    recordings[name] = {"speech": kind, "group": group, "about": about, "durationMs": round(len(pcm) / RATE * 1000)}
def pair(rec, what, truth, lines, **facts):
    """truth: match, or the cause Scorpio should name, or unknowable."""
    cues = [{"id": i + 1, **c} for i, c in enumerate(lines)]
    pairs.append({"id": f"{rec}/{what}", "group": recordings[rec]["group"], "recording": rec, "what": what, "truth": truth, **facts, "cues": cues})

# Subtitles from a cut that lacks lines a..b of this video: the video has a section added.
def added(rec, L, a, b):
    d = L[b]["start"] - L[a]["start"]
    pair(rec, "section added", "added", L[:a] + move(L[b:], -d), stops=L[a]["start"], resumes=L[b]["start"], offset=d)
def removed(rec, L, a, spare):
    extra, at = timed(spare, L[a]["start"]); d = at - L[a]["start"]
    pair(rec, "section removed", "removed", L[:a] + extra + move(L[a:], d), stops=L[a]["start"], resumes=L[a]["start"], offset=-d)
def replaced(rec, L, a, b, spare):
    swapped = [{**c, "text": spare[i % len(spare)]} for i, c in enumerate(L[a:b])]
    pair(rec, "section replaced", "replaced", L[:a] + swapped + L[b:], stops=L[a]["start"], resumes=L[b]["start"])
def shifted(rec, L, ms, truth="timing"):
    facts = {} if truth == "match" else {"stops": max(0, move(L, ms)[0]["start"]), "offset": -ms}
    pair(rec, f"captions {abs(ms) / 1000:g} s {'late' if ms > 0 else 'early'}", truth, move(L, ms), **facts)
def framerate(rec, L, factor):
    out = [{**c, "start": round(c["start"] * factor), "end": round(c["end"] * factor)} for c in L]
    pair(rec, f"wrong frame rate, x{factor:.4f}", "timing", out, offset=round(L[-1]["start"] * (1 - factor)))
def condensed(lines):
    out = []
    for c in lines:
        w = c["text"].split(); keep = [x for i, x in enumerate(w) if len(w) < 5 or rng.random() > 0.3]
        out.append({**c, "text": " ".join(keep)})
    return out

chapters = sorted({f.parent for f in libri.rglob("*.flac")})
long_enough = [c for c in chapters if len(list(c.glob("*.flac"))) >= 22]
speakers = sorted({c.parent.name for c in long_enough}, key=int); rng.shuffle(speakers)
picked = [next(c for c in long_enough if c.parent.name == s) for s in speakers[:6]]

GROUPS = [
    ("tuning", picked[:3], (st.KITE, "slt"), (st.CLOCK, "rms"), (st.MUSEUM, "awb"), st.SPARE_A, dict(late=3500, early=-6000, drift=1000, rate=25 / 23.976)),
    ("unseen", picked[3:], (st.HONEY, "rms"), (st.FERRY, "awb"), (st.BREAD, "slt"), st.SPARE_B, dict(late=9000, early=-3000, drift=-1000, rate=23.976 / 25)),
]
for group, (h1, h2, h3), s1, s2, s3, spare, p in GROUPS:
    g = group[0]
    def person(c): return f"LibriSpeech dev-clean-2, speaker {c.parent.name}, chapter {c.name}"
    a, L1, X1 = human(h1, 60); r = f"{g}-human-1"; record(r, "human", a, group, person(h1))
    pair(r, "own captions", "match", L1)
    i = rng.randint(len(L1) // 3, len(L1) // 2); added(r, L1, i, i + 4)
    shifted(r, L1, p["late"])
    a, L2, X2 = human(h2, 60); r = f"{g}-human-2"; record(r, "human", a, group, person(h2))
    pair(r, "own captions", "match", L2)
    removed(r, L2, rng.randint(len(L2) // 3, len(L2) // 2), X2[:4])
    i = rng.randint(len(L2) // 3, len(L2) // 2); replaced(r, L2, i, i + 4, X2[4:])
    a, L3, X3 = human(h3, 100); r = f"{g}-human-3"; record(r, "human", a, group, person(h3))
    pair(r, "shortened captions", "match", condensed(L3))
    pair(r, "captions of another recording", "different", L1, stops=0)
    framerate(r, L3, p["rate"])
    a, S1 = synthetic(*s1, lead=7);  # Room to move captions earlier without losing the first ones.
    r = f"{g}-synthetic-1"; record(r, "synthetic", a, group, "original script, FFmpeg flite voice " + s1[1])
    pair(r, "own captions", "match", S1)
    pair(r, "paraphrased captions", "match", [{**c, "text": t[1]} for c, t in zip(S1, s1[0])])
    shifted(r, S1, p["early"])
    a, S2 = synthetic(*s2); r = f"{g}-synthetic-2"; record(r, "synthetic", a, group, "original script, FFmpeg flite voice " + s2[1])
    shifted(r, S2, p["drift"], "match")
    n = 3; pair(r, "opening added", "added", move(S2[n:], -S2[n]["start"]), stops=0, resumes=S2[n]["start"], offset=S2[n]["start"])
    end, _ = timed(spare, recordings[r]["durationMs"] + 300); pair(r, "ending removed", "removed", S2 + end, stops=end[0]["start"])
    a, S3 = synthetic(*s3, noise=0.05); r = f"{g}-synthetic-noisy"; record(r, "synthetic", a, group, "original script with loud hiss, FFmpeg flite voice " + s3[1])
    pair(r, "own captions, noisy recording", "match", S3)
    t = np.arange(RATE * 20) / RATE; base = 196 if g == "t" else 233
    tune = sum(np.sin(2 * np.pi * base * m * t) for m in (1, 1.25, 1.5)) * 3500 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.5 * t))
    r = f"{g}-music"; record(r, "none", tune.astype(np.int16), group, "generated chord, no speech")
    pair(r, "captions over music, no speech", "unknowable", [c for c in S1 if c["end"] < 20000])

out = root / "tests" / "labelled"; out.mkdir(parents=True, exist_ok=True)
(out / "pairs.json").write_text(json.dumps({"recordings": recordings, "pairs": pairs}, ensure_ascii=False, indent=1) + "\n", encoding="utf8", newline="\n")
total = sum(r["durationMs"] for r in recordings.values()) / 60000
print(len(recordings), "recordings,", len(pairs), "pairs,", round(total, 2), "minutes")
for g in ("tuning", "unseen"): print(g, sum(p["group"] == g for p in pairs), "pairs", round(sum(r["durationMs"] for r in recordings.values() if r["group"] == g) / 60000, 2), "min")
