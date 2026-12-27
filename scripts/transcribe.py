"""Writes down what is actually said in a finished video, using a speech-recognition model on this laptop.

    <voice python> scripts/transcribe.py out/<video>.mp4      prints {"text": "..."} as JSON
"""
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
os.environ.setdefault("HF_HOME", CFG["hf_home"])
os.environ.setdefault("HF_HUB_OFFLINE", "1")

import numpy as np
from faster_whisper import WhisperModel

raw = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", sys.argv[1], "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                     capture_output=True, check=True).stdout
audio = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
segs, _ = WhisperModel("small.en", device="cpu", compute_type="int8").transcribe(audio, language="en", beam_size=5)
print(json.dumps({"text": " ".join(s.text.strip() for s in segs)}))
