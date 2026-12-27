"""Rehearsal only: recognise the recordings with a local Whisper model. This is not AssemblyAI.
Usage: python -I scripts/labelled/listen_locally.py WORK_DIR     (needs faster_whisper)"""
import json, sys, wave
from pathlib import Path
import numpy as np
from faster_whisper import WhisperModel
work = Path(sys.argv[1]); out = Path(__file__).resolve().parents[2] / "tests" / "labelled"
model = WhisperModel("base.en", device="cpu", compute_type="int8", download_root=str(work / "models"), local_files_only=(work / "models").exists())
words = {}
for name in json.loads((out / "pairs.json").read_text(encoding="utf8"))["recordings"]:
    with wave.open(str(work / f"{name}.wav")) as w: a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    segments, _ = model.transcribe(a, word_timestamps=True, language="en")
    words[name] = [{"t": w.word.strip(), "s": round(w.start * 1000), "e": round(w.end * 1000), "c": round(w.probability, 2)} for s in segments for w in s.words]
    print(name, len(words[name]), "words", flush=True)
(out / "words-local-whisper.json").write_text(json.dumps({"source": "local faster-whisper base.en, not AssemblyAI", "words": words}, ensure_ascii=False) + "\n", encoding="utf8", newline="\n")
