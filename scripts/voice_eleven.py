"""Narrate one short with the owner's ElevenLabs voice (the alternative to scripts/voice.py, which uses Chatterbox here).

Run with the sibling project's voice environment's Python (config.json "voice_python"; it has the listen-back model):
    <voice_python> scripts/voice_eleven.py <short.json> [--force]         writes public/audio/<id>/<line-id>.wav
    <voice_python> scripts/voice_eleven.py --sample <short.json>          writes out/voice-test/<id>-elevenlabs.wav only
                                                                          (for comparing voices; touches nothing else)
    python scripts/voice_eleven.py --check                                says whether the key and voice work, and the credits left

Needs two files the owner creates:  .secrets/elevenlabs_key.txt  (API key)  and  .secrets/elevenlabs_voice_id.txt  (the voice's ID).
Model and settings come from config.json "elevenlabs". The key is never printed.
Each sentence is listened back to (as in voice.py) and taken again, at most twice, if what was said is not what was written.
"""
import difflib
import hashlib
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
EL = {"model": "eleven_multilingual_v2", "stability": 0.5, "similarity_boost": 0.8, "style": 0.0, "speed": 1.0, **CFG.get("elevenlabs", {})}
API = "https://api.elevenlabs.io/v1"
sys.path.insert(0, str(Path(__file__).resolve().parent))


def secret(name):
    p = ROOT / ".secrets" / name
    if not p.exists() or not p.read_text(encoding="utf-8").strip():
        sys.exit(f"missing .secrets/{name}")
    return p.read_text(encoding="utf-8").strip()


def call(path, body=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"xi-api-key": secret("elevenlabs_key.txt"), "Content-Type": "application/json"})
    try:
        return urllib.request.urlopen(req, timeout=120).read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"ElevenLabs answered {e.code}: {e.read().decode('utf-8', 'replace')[:300]}") from None


def key(text):
    return hashlib.sha1((text + json.dumps({"engine": "elevenlabs", "voice": secret("elevenlabs_voice_id.txt"), **EL}, sort_keys=True)).encode()).hexdigest()[:12]


def tts(text, wav, before="", after=""):
    """One request; the reply is MP3 (available on every plan), converted to the 24 kHz WAV the renderer expects.
    With "context" on (owner, 2026-12-22), the sentences around this one are sent too, so it is read as part of the
    script rather than as a flat sentence on its own."""
    body = {"text": text, "model_id": EL["model"], "voice_settings": {k: EL[k] for k in ("stability", "similarity_boost", "style", "speed")}}
    if EL.get("context"):
        if before.strip():
            body["previous_text"] = before.strip()[-600:]
        if after.strip():
            body["next_text"] = after.strip()[:600]
    mp3 = call(f"/text-to-speech/{secret('elevenlabs_voice_id.txt')}?output_format=mp3_44100_128", body)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", "pipe:0", "-ac", "1", "-ar", "24000", str(wav)],
                   input=mp3, check=True)


def check():
    sub = json.loads(call("/user/subscription"))
    left = sub.get("character_limit", 0) - sub.get("character_count", 0)
    voice = json.loads(call(f"/voices/{secret('elevenlabs_voice_id.txt')}"))
    print(f"ElevenLabs: plan {sub.get('tier')}, {left} of {sub.get('character_limit')} credits left; voice \"{voice.get('name')}\" ({voice.get('category')})")


def main():
    if "--check" in sys.argv:
        return check()
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 1:
        sys.exit(__doc__)
    from voice import letters, polish  # the same text comparison and loudness treatment as the Chatterbox voice
    short = json.loads(Path(args[0]).read_text(encoding="utf-8"))
    sample, force = "--sample" in sys.argv, "--force" in sys.argv
    out_dir = (ROOT / "build" / "voice-test" / short["id"]) if sample else (ROOT / "public" / "audio" / short["id"])
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / ".voiced.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    todo = [l for l in short["lines"] if force or manifest.get(l["id"]) != key(l["text"]) or not (out_dir / f"{l['id']}.wav").exists()]
    if todo:
        import numpy as np
        from faster_whisper import WhisperModel
        import os
        os.environ.setdefault("HF_HOME", CFG["hf_home"])
        os.environ.setdefault("HF_HUB_OFFLINE", "1")
        ear = WhisperModel("small.en", device="cpu", compute_type="int8")
        checks_path = out_dir / ".voicecheck.json"
        checks = json.loads(checks_path.read_text()) if checks_path.exists() else {}
        used = 0
        split = lambda s: [x for x in re.split(r"(?<=[.!?])\s+", s.strip()) if x]
        every = [(l["id"], x) for l in short["lines"] for x in split(l["text"])]
        for line in todo:
            t, parts, doubts = time.time(), [], []
            for i, sentence in enumerate(split(line["text"])):
                at = every.index((line["id"], sentence))
                before = " ".join(x for _, x in every[:at])
                after = " ".join(x for _, x in every[at + 1:])
                best = None
                for take in range(2):
                    part = out_dir / f".{line['id']}-{i}-{take}.wav"
                    tts(sentence, part, before, after)
                    used += len(sentence)
                    raw = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(part), "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                                         capture_output=True, check=True).stdout
                    segs, _ = ear.transcribe(np.frombuffer(raw, np.int16).astype(np.float32) / 32768, language="en", beam_size=3)
                    heard = " ".join(s.text.strip() for s in segs)
                    score = difflib.SequenceMatcher(None, letters(sentence), letters(heard)).ratio()
                    if best is None or score > best[1]:
                        best = (part, score, heard)
                    if score >= 0.9:
                        break
                    print(f"  heard {heard!r} for {sentence!r} ({score:.2f}); taking it again", flush=True)
                if best[1] < 0.9:
                    doubts.append({"wrote": sentence, "heard": best[2], "score": round(best[1], 2)})
                parts.append(best[0])
            path = out_dir / f"{line['id']}.wav"
            inputs = [x for p in parts for x in ("-i", str(p))]
            chain = "".join(f"[{n}:a]apad=pad_dur=0.25[a{n}];" for n in range(len(parts) - 1)) + "".join(f"[a{n}]" for n in range(len(parts) - 1)) + f"[{len(parts) - 1}:a]concat=n={len(parts)}:v=0:a=1[o]"
            subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs, "-filter_complex", chain, "-map", "[o]", "-ar", "24000", str(path)], check=True)
            for p in out_dir.glob(f".{line['id']}-*.wav"):
                p.unlink()
            polish(path)
            manifest[line["id"]] = key(line["text"])
            checks[line["id"]] = doubts
            checks_path.write_text(json.dumps(checks, indent=2))
            manifest_path.write_text(json.dumps(manifest, indent=2))
            print(f"voiced {short['id']}/{line['id']} with ElevenLabs ({time.time() - t:.0f}s)", flush=True)
        print(f"voice: done, about {used} characters sent")
    else:
        print("voice: nothing to do")
    if sample:  # one file to listen to
        dest = ROOT / "out" / "voice-test"
        dest.mkdir(parents=True, exist_ok=True)
        files = [out_dir / f"{l['id']}.wav" for l in short["lines"]]
        inputs = [x for p in files for x in ("-i", str(p))]
        chain = "".join(f"[{n}:a]apad=pad_dur=0.35[a{n}];" for n in range(len(files) - 1)) + "".join(f"[a{n}]" for n in range(len(files) - 1)) + f"[{len(files) - 1}:a]concat=n={len(files)}:v=0:a=1[o]"
        out = dest / f"{short['id']}-elevenlabs.wav"
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs, "-filter_complex", chain, "-map", "[o]", str(out)], check=True)
        print(f"sample: {out}")


if __name__ == "__main__":
    main()
