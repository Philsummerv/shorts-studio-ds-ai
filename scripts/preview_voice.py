"""Audio-only preview of scripts: one sound file per short, in the Chatterbox clone (free, runs on this laptop).

Started by `python tools\\pipeline.py listen [date] [numbers]`, which hands it a job file:
    <voice_python> scripts/preview_voice.py <job.json>
job: {"numbers": false, "shorts": [{"n": 1, "title": "...", "out": "path.mp3", "lines": [{"id": "l1", "text": "..."}]}]}

Each sentence is voiced once and kept in build/preview-audio/cache, so after an edit only the changed sentences are voiced again.
Between lines there is a soft tone; with "numbers" the line number is spoken instead (very short sentences sometimes get a filler
sound from the voice model, which is why the tone is the default). It is a preview: takes are not listened back to and checked, as they are for the real video.
"""
import json
import math
import os
import re
import subprocess
import sys
import time
from pathlib import Path

os.environ.setdefault("TQDM_DISABLE", "1")  # no progress bars in the output
sys.path.insert(0, str(Path(__file__).resolve().parent))
import voice as V  # the same settings, reference voice and spelling rules as the real voice

CACHE = V.ROOT / "build" / "preview-audio" / "cache"
NUMBER = "one two three four five six seven eight nine ten".split()


def sentences(text):
    return [x for x in re.split(r"(?<=[.!?])\s+", text.strip()) if x]


def main():
    job = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    CACHE.mkdir(parents=True, exist_ok=True)
    import torch
    import torchaudio as ta
    tts = None

    def say(sentence):
        nonlocal tts
        f = CACHE / (V.key(sentence) + ".wav")
        if not f.exists():
            if tts is None:
                print("loading the voice model...", flush=True)
                from chatterbox.tts import ChatterboxTTS
                tts = ChatterboxTTS.from_pretrained(device="cpu")
            wav = tts.generate(V.spoken(sentence), audio_prompt_path=str(V.REF), exaggeration=V.SETTINGS["exaggeration"], cfg_weight=V.SETTINGS["cfg_weight"])
            tmp = f.with_suffix(".part.wav")
            ta.save(str(tmp), wav, tts.sr)
            tmp.replace(f)
        wav, sr = ta.load(str(f))
        return wav, sr

    for s in job["shorts"]:
        t, parts, sr = time.time(), [], 24000
        gap = lambda sec: parts.append(torch.zeros(1, int(sr * sec)))
        script = [("", s["title"] + ".")] + [((f"Line {NUMBER[i] if i < 10 else i + 1}." if job.get("numbers") else ""), l["text"]) for i, l in enumerate(s["lines"])]
        tone = torch.tensor([[0.12 * math.sin(2 * math.pi * 660 * k / sr) * min(1, k / 600, (0.18 * sr - k) / 2400) for k in range(int(0.18 * sr))]])
        for n, (cue, text) in enumerate(script):
            if n and not cue:
                parts.append(tone)
                gap(0.4)
            for x in ([cue] if cue else []) + sentences(text):
                wav, sr = say(x)
                parts.append(wav)
                gap(0.45 if x == cue else 0.25)
            gap(0.7)
        out = Path(s["out"])
        out.parent.mkdir(parents=True, exist_ok=True)
        tmp = CACHE.parent / f"{out.stem}.wav"
        ta.save(str(tmp), torch.cat(parts, dim=-1), sr)
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(tmp), "-af", "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11",
                        "-codec:a", "libmp3lame", "-q:a", "4", str(out)], check=True)
        tmp.unlink()
        print(f"made {out}  ({sum(p.shape[-1] for p in parts) / sr:.0f} s of audio, took {time.time() - t:.0f} s)", flush=True)


if __name__ == "__main__":
    main()
