"""Local calibration for the comparer. Not AssemblyAI and not part of the app.

Synthesises an original narration in two cuts, recognises it with a local Whisper model and saves the
recognised words, so tests can replay real recognition mistakes.
Usage: python scripts/calibrate/make.py WORK_DIR   (needs ffmpeg with flite, and faster_whisper)
"""
import json, subprocess, sys, wave
from pathlib import Path
import numpy as np
from faster_whisper import WhisperModel

work = Path(sys.argv[1]); work.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[2]
out = root / "tests" / "recorded"

OPENING = [
    ("Margaret Okonkwo opened the bakery in nineteen eighty four.", "Margaret Okonkwo opened the bakery in 1984."),
    ("It was a small shop on the corner of Fleet Street.", None),
    ("Every morning she baked two hundred loaves before six o'clock.", "Every morning she baked 200 loaves before 6 o'clock."),
    ("People queued in the rain.", None),
    ("Yes, even in the rain.", None),
]
MIDDLE = [
    ("Then the flood came and the river took the whole kitchen.", None),
    ("We lost the ovens, the flour, and every recipe book.", None),
    ("Insurance paid about thirty five percent of the damage.", "Insurance paid about 35% of the damage."),
    ("She didn't give up.", None),
]
ENDING = [
    ("Neighbours carried bricks from the old school, one wheelbarrow at a time.", "Neighbours carried bricks from the old school."),
    ("By spring the new ovens were glowing again.", None),
    ("Her grandson Tobias runs the counter today.", None),
    ("He still sells the same rye bread for three dollars.", "He still sells the same rye bread for $3."),
    ("Come early, because it always runs out.", None),
]
RATE = 16000

def say(text, voice, path):
    text = text.replace("'", "\u2019")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"flite=text='{text}':voice={voice}",
                    "-ar", str(RATE), "-ac", "1", str(path)], check=True)
    with wave.open(str(path)) as w: return w.readframes(w.getnframes())

def samples(path):
    with wave.open(str(path)) as w: return np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768

def build(name, lines, voice, noise=None, gap=0.7, hole=None):
    pcm, cues = b"", []
    for i, (spoken, caption) in enumerate(lines):
        if hole == i: pcm += b"\0\0" * int(RATE * 6)
        start = len(pcm) / 2 / RATE
        pcm += say(spoken, voice, work / "line.wav")
        cues.append({"id": i + 1, "start": round(start * 1000), "end": round(len(pcm) / 2 / RATE * 1000), "text": caption or spoken})
        pcm += b"\0\0" * int(RATE * gap)
    raw = work / f"{name}-dry.wav"
    with wave.open(str(raw), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(pcm)
    wav = raw
    if noise:
        wav = work / f"{name}.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-f", "lavfi", "-i", f"anoisesrc=color=pink:r={RATE}:a={noise}:seed=7",
                        "-filter_complex", "amix=inputs=2:duration=first:normalize=0", str(wav)], check=True)
    return {"name": name, "wav": wav, "cues": cues, "durationMs": round(len(pcm) / 2 / RATE * 1000)}

clips = [
    build("full-cut", OPENING + MIDDLE + ENDING, "rms"),
    build("short-cut", OPENING + ENDING, "rms"),
    build("full-cut-noisy", OPENING + MIDDLE + ENDING, "slt", noise=0.12),
    build("full-cut-very-noisy", OPENING + MIDDLE + ENDING, "slt", noise=0.5),
    build("full-cut-with-silence", OPENING + MIDDLE + ENDING, "awb", hole=5),
]
station = work / "station.wav"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(root / "fixtures/Station.mp4"), "-ar", str(RATE), "-ac", "1", str(station)], check=True)
clips.append({"name": "station", "wav": station, "cues": None, "durationMs": 15917})

model = WhisperModel("base.en", device="cpu", compute_type="int8", download_root=str(work / "models"))
for clip in clips:
    segments, _ = model.transcribe(samples(clip["wav"]), word_timestamps=True, language="en")
    words = [{"t": w.word.strip(), "s": round(w.start * 1000), "e": round(w.end * 1000), "c": round(w.probability, 2)} for s in segments for w in s.words]
    data = {"source": "local faster-whisper base.en on synthetic speech; not AssemblyAI", "durationMs": clip["durationMs"], "cues": clip["cues"], "words": words}
    (out / f"{clip['name']}.json").write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf8", newline="\n")
    print(f"{clip['name']} {clip['durationMs']/1000:.1f}s: {' '.join(w['t'] for w in words)}")
