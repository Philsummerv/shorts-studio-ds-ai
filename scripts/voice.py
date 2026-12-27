"""Narrate one short in the cloned voice (Chatterbox, plain clone, no accent change).

Run with the sibling project's voice environment's Python (config.json "voice_python"):
    <voice_python> scripts/voice.py <short.json> [--force]

Reads the short's lines and writes public/audio/<id>/<line-id>.wav. A line is only redone when
its text or the voice settings change (tracked in public/audio/<id>/.voiced.json).
Settings are the ones picked on 2026-12-16: reference voice-ref/voice-ref.wav
(founder-ref5-best.wav), exaggeration 0.5, cfg 0.5.
"""
import difflib
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
os.environ.setdefault("HF_HOME", CFG["hf_home"])
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("HF_HUB_OFFLINE", "1")  # the model is already downloaded; no network needed
warnings.filterwarnings("ignore")

REF = ROOT / "voice-ref" / "voice-ref.wav"
SETTINGS = dict(method="clone", ref="founder-ref5-best", exaggeration=0.5, cfg_weight=0.5, polish="hp70+loudnorm-16")


def key(text):
    return hashlib.sha1((text + json.dumps(SETTINGS, sort_keys=True)).encode()).hexdigest()[:12]


def polish(path):
    tmp = path.with_suffix(".tmp.wav")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(path),
                    "-af", "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "24000", str(tmp)], check=True)
    tmp.replace(path)


ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "x x twenty thirty forty fifty sixty seventy eighty ninety".split()


def number_words(m):
    n = int(m.group())
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (ONES[n % 10] if n % 10 else "")
    if n < 1000:
        return ONES[n // 100] + "hundred" + (number_words(re.match(r"\d+", str(n % 100))) if n % 100 else "")
    return m.group()


def letters(text):
    """Only the letters, so that "A I" and "AI", or "20" and "twenty", compare as equal."""
    t = text.lower().replace("%", " percent")
    t = re.sub(r"\b(1[1-9]|20)(\d\d)\b", lambda m: number_words(re.match(r"\d+", m.group(1))) + number_words(re.match(r"\d+", m.group(2))), t)  # years
    t = re.sub(r"(\d+)\.(\d+)", lambda m: number_words(re.match(r"\d+", m.group(1))) + "point" + "".join(ONES[int(c)] for c in m.group(2)), t)
    return re.sub(r"[^a-z]", "", re.sub(r"\d+", number_words, t))


def spoken(sentence):
    """A word in capitals (GROUP BY) is read letter by letter by the voice model; say it as a word.
    Initialisms meant to be spelled are written with spaces (S Q L) and are left alone."""
    return re.sub(r"\b[A-Z]{2,}\b", lambda m: m.group().lower(), sentence)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 1:
        sys.exit(__doc__)
    short = json.loads(Path(args[0]).read_text(encoding="utf-8"))
    force = "--force" in sys.argv
    out_dir = ROOT / "public" / "audio" / short["id"]
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / ".voiced.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    todo = [l for l in short["lines"]
            if force or manifest.get(l["id"]) != key(l["text"]) or not (out_dir / f"{l['id']}.wav").exists()]
    if not todo:
        print("voice: nothing to do")
        return
    print("loading voice model...", flush=True)
    import torch
    import torchaudio as ta
    from chatterbox.tts import ChatterboxTTS
    tts = ChatterboxTTS.from_pretrained(device="cpu")
    from faster_whisper import WhisperModel
    ear = WhisperModel("small.en", device="cpu", compute_type="int8")
    checks_path = out_dir / ".voicecheck.json"
    checks = json.loads(checks_path.read_text()) if checks_path.exists() else {}

    def say(sentence):
        """Voices one sentence, listens back, and tries again (3 takes at most) if what was said is not what was written:
        the voice model sometimes repeats or drops a phrase. Returns the best take, its score and what was heard."""
        best = None
        for _ in range(3):
            wav = tts.generate(spoken(sentence), audio_prompt_path=str(REF),
                               exaggeration=SETTINGS["exaggeration"], cfg_weight=SETTINGS["cfg_weight"])
            segs, _info = ear.transcribe(ta.functional.resample(wav, tts.sr, 16000)[0].numpy(), language="en", beam_size=3)
            heard = " ".join(x.text.strip() for x in segs)
            score = difflib.SequenceMatcher(None, letters(sentence), letters(heard)).ratio()
            if best is None or score > best[1]:
                best = (wav, score, heard)
            if score >= 0.9:
                break
            print(f"  heard {heard!r} for {sentence!r} ({score:.2f}); taking it again", flush=True)
        return best
    for line in todo:
        t = time.time()
        parts, doubts = [], []
        # One sentence at a time (long passages drift), joined with a short pause.
        for sentence in [x for x in re.split(r"(?<=[.!?])\s+", line["text"].strip()) if x]:
            wav, score, heard = say(sentence)
            if score < 0.9:
                doubts.append({"wrote": sentence, "heard": heard, "score": round(score, 2)})
            parts.append(wav)
            parts.append(torch.zeros(1, int(tts.sr * 0.25)))
        wav = torch.cat(parts[:-1], dim=-1)
        path = out_dir / f"{line['id']}.wav"
        ta.save(str(path), wav, tts.sr)
        polish(path)
        manifest[line["id"]] = key(line["text"])
        checks[line["id"]] = doubts
        checks_path.write_text(json.dumps(checks, indent=2))
        manifest_path.write_text(json.dumps(manifest, indent=2))
        print(f"voiced {short['id']}/{line['id']}  {wav.shape[-1] / tts.sr:.1f}s ({time.time() - t:.0f}s)", flush=True)
    print("voice: done")


if __name__ == "__main__":
    main()
