"""Original background music, made from code for each short (owner, 2026-12-19).

Every track is synthesised here from oscillators and noise, so it is royalty free by construction and
cannot match anyone's recording (no Content ID claims). Styles are deep tropical house (the default),
deep house and dub techno. The same seed always gives the same track.

    python scripts/soundbed.py --out public/music/<id>.wav --seconds 48 --seed <id> [--style auto|tropical|deephouse|dubtechno]

Prints one JSON line: {"style", "bpm", "key", "seconds"}. The track is mixed quietly under the voice by the video
(volume and ducking are in src/Short.tsx and config.json "music").
"""
import argparse
import hashlib
import json
import math
import pathlib
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def lp(x, cut, order=2):
    return sosfilt(butter(order, min(cut, SR * 0.45), "low", fs=SR, output="sos"), x)


def hp(x, cut, order=2):
    return sosfilt(butter(order, cut, "high", fs=SR, output="sos"), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)


def peaking(x, f0, gain_db, q=0.9):
    """RBJ peaking EQ, used to leave room for the voice around 2-4 kHz."""
    a = 10 ** (gain_db / 40)
    w0 = 2 * math.pi * f0 / SR
    alpha = math.sin(w0) / (2 * q)
    b0, b1, b2 = 1 + alpha * a, -2 * math.cos(w0), 1 - alpha * a
    a0, a1, a2 = 1 + alpha / a, -2 * math.cos(w0), 1 - alpha / a
    sos = np.array([[b0 / a0, b1 / a0, b2 / a0, 1.0, a1 / a0, a2 / a0]])
    return sosfilt(sos, x)


class Track:
    def __init__(self, seconds):
        self.n = int(seconds * SR)
        self.buses = {}

    def bus(self, name):
        if name not in self.buses:
            self.buses[name] = np.zeros((2, self.n + SR * 4))
        return self.buses[name]

    def add(self, name, start_s, sig, pan=0.0, gain=1.0):
        i = int(start_s * SR)
        if i >= self.n or sig.size == 0:
            return
        b = self.bus(name)
        sig = sig[: b.shape[1] - i]
        l, r = math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)
        b[0, i:i + sig.size] += sig * gain * l * 1.414
        b[1, i:i + sig.size] += sig * gain * r * 1.414


# ---------------------------------------------------------------- instruments
def env_t(dur):
    return np.arange(int(dur * SR)) / SR


def kick(depth=1.0):
    t = env_t(0.55)
    f = 44 + 78 * np.exp(-t * 32)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6.5)
    click = lp(np.random.default_rng(1).standard_normal(t.size) * np.exp(-t * 300), 3000) * 0.25
    return np.tanh((body + click) * 1.6 * depth) * 0.62


def snap(rng):
    t = env_t(0.35)
    n = rng.standard_normal(t.size)
    e = np.zeros(t.size)
    for k, d in enumerate((0.0, 0.009, 0.018)):  # three quick bursts, like hands clapping
        i = int(d * SR)
        e[i:] += np.exp(-(t[: t.size - i]) * (90 if k < 2 else 16)) * (0.7 if k < 2 else 1.0)
    return bp(n * e, 900, 4200) * 0.55


def hat(rng, open_=False):
    t = env_t(0.28 if open_ else 0.07)
    s = hp(rng.standard_normal(t.size), 7500, 3) * np.exp(-t * (13 if open_ else 55))
    return s * 0.6


def shaker(rng):
    t = env_t(0.09)
    e = np.minimum(t / 0.012, 1) * np.exp(-t * 38)
    return bp(rng.standard_normal(t.size), 4500, 11000) * e * 0.36


def sub(freq, dur):
    t = env_t(dur)
    e = np.minimum(t / 0.006, 1) * np.minimum(np.maximum(dur - t, 0) / 0.05, 1)
    s = np.sin(2 * np.pi * freq * t) + 0.18 * np.sin(4 * np.pi * freq * t)
    return np.tanh(s * 1.3) * e * 0.42


def housekick():
    """Rounder and harder than kick(): the knock around 100 to 200 Hz is what a phone speaker can play."""
    t = env_t(0.42)
    f = 50 + 170 * np.exp(-t * 34)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
    click = lp(np.random.default_rng(1).standard_normal(t.size) * np.exp(-t * 220), 4500) * 0.5
    return np.tanh((body + click) * 2.2) * 0.8


def housebass(freq, dur):
    """Organ-like house bass: overtones make the notes audible on a phone, where a pure sub is not."""
    t = env_t(dur)
    e = np.minimum(t / 0.014, 1) * np.exp(-t * 3.2) * np.minimum(np.maximum(dur - t, 0) / 0.03, 1)
    s = sum(a * np.sin(2 * np.pi * freq * k * t) for k, a in ((1, 0.6), (2, 0.6), (3, 0.35), (4, 0.15)))
    return np.tanh(s * 1.2) * e * 0.5


def marimba(freq, dur=0.9):
    t = env_t(dur)
    s = (np.sin(2 * np.pi * freq * t) * np.exp(-t * 5.5)
         + 0.32 * np.sin(2 * np.pi * freq * 3.93 * t) * np.exp(-t * 16)
         + 0.08 * np.sin(2 * np.pi * freq * 9.2 * t) * np.exp(-t * 40))
    return s * np.minimum(t / 0.002, 1) * 0.55


def pluck(freq, dur=0.6, bright=2600):
    """Short soft pluck (two detuned saws through a closing low-pass)."""
    t = env_t(dur)
    saw = sum(2 * ((t * freq * d) % 1) - 1 for d in (0.996, 1.004)) / 2
    s = lp(saw * np.exp(-t * 7), bright)
    return s * np.minimum(t / 0.003, 1) * 0.28


def rhodes(freq, dur=0.7):
    """FM electric piano stab."""
    t = env_t(dur)
    idx = 1.8 * np.exp(-t * 6) + 0.25
    s = np.sin(2 * np.pi * freq * t + idx * np.sin(2 * np.pi * freq * t))
    tine = 0.12 * np.sin(2 * np.pi * freq * 14 * t) * np.exp(-t * 60)
    return (s + tine) * np.exp(-t * 2.6) * np.minimum(t / 0.004, 1) * 0.36


def pad(freqs, dur, cut):
    t = env_t(dur)
    e = np.minimum(t / 0.35, 1) * np.minimum(np.maximum(dur - t, 0) / 0.5, 1)
    out = np.zeros(t.size)
    for f in freqs:
        for d in (0.993, 1.0, 1.007):
            out += 2 * ((t * f * d + d) % 1) - 1
    return lp(out / (len(freqs) * 3), cut) * e * 0.7


def dubchord(freqs, dur=0.5):
    t = env_t(dur)
    out = sum(2 * ((t * f) % 1) - 1 for f in freqs) / len(freqs)
    return lp(out * np.exp(-t * 9), 1600) * 0.6


def reverb_ir(seconds=2.4, seed=7):
    r = np.random.default_rng(seed)
    t = env_t(seconds)
    ir = r.standard_normal((2, t.size)) * np.exp(-t / 0.55)
    ir = np.stack([lp(ir[0], 5000), lp(ir[1], 5000)])
    ir[:, : int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
    return ir / np.sqrt((ir ** 2).sum(axis=1, keepdims=True)) * 0.5


def delay(bus, beat, feedback=0.38, mix=0.5):
    """Ping-pong dotted-eighth echo."""
    d = int(beat * 0.75 * SR)
    out = np.zeros_like(bus)
    src = bus.copy()
    for k in range(1, 6):
        g = mix * feedback ** (k - 1)
        ch = k % 2
        out[ch, d * k:] += lp(src.sum(axis=0)[: bus.shape[1] - d * k] * 0.5, 3500) * g
    return out


# ---------------------------------------------------------------- harmony
PROGRESSIONS = {
    # semitone offsets from the key root, chord tones as intervals
    "tropical": [[(0, [0, 3, 7, 10, 14]), (8, [0, 4, 7, 11, 14]), (3, [0, 4, 7, 11, 14]), (10, [0, 4, 7, 9])],
                 [(5, [0, 4, 7, 11, 14]), (7, [0, 4, 7, 10]), (0, [0, 3, 7, 10, 14]), (0, [0, 3, 7, 10, 14])],
                 [(0, [0, 3, 7, 10, 14]), (5, [0, 3, 7, 10]), (8, [0, 4, 7, 11]), (7, [0, 3, 7, 10])]],
    "deephouse": [[(0, [0, 3, 7, 10, 14]), (0, [0, 3, 7, 10, 14]), (5, [0, 3, 7, 10, 14]), (5, [0, 3, 7, 10, 14])],
                  [(0, [0, 3, 7, 10, 14]), (10, [0, 4, 7, 9, 14]), (8, [0, 4, 7, 11, 14]), (7, [0, 3, 7, 10])]],
    "dubtechno": [[(0, [0, 3, 7, 10]), (0, [0, 3, 7, 10]), (0, [0, 3, 7, 10]), (5, [0, 3, 7, 10])]],
}
PENTA = [0, 3, 5, 7, 10]


def build(seconds, seed, style):
    rng = np.random.default_rng(int(hashlib.sha1(seed.encode()).hexdigest()[:8], 16))
    if style == "auto":
        style = rng.choice(["tropical", "deephouse", "dubtechno"], p=[0.7, 0.2, 0.1])  # deep tropical house first (owner)
    bpm = {"tropical": rng.choice([102, 104, 106, 108]), "deephouse": rng.choice([120, 122, 124]),
           "dubtechno": rng.choice([122, 124])}[style]
    key = int(rng.choice([45, 46, 47, 48, 49, 50, 52]))  # A2..E3 as the bass root
    prog = PROGRESSIONS[style][int(rng.integers(len(PROGRESSIONS[style])))]
    beat = 60 / bpm
    bar = beat * 4
    tr = Track(seconds + 0.5)
    bars = int(math.ceil(seconds / bar)) + 1
    k = housekick() if style == "deephouse" else kick()
    # a melody motif: 16th positions and scale steps, repeated with a small variation every other bar
    motif_pos = sorted(rng.choice(16, size=int(rng.integers(4, 7)), replace=False).tolist())
    motif_deg = rng.integers(0, 7, size=len(motif_pos)).tolist()
    stab_pos = rng.choice([[2, 6, 10, 14], [3, 6, 11, 14], [2, 7, 10, 15]])
    bass_pat = {"tropical": [(0, 3), (3, 1), (6, 2), (10, 2), (14, 2)],
                "deephouse": [(2, 2), (6, 2), (10, 2), (14, 2)],  # between the kicks, the classic house bass line
                "dubtechno": [(i, 1) for i in range(16) if i % 4 != 0]}[style]
    s16 = beat / 4
    house = style == "deephouse"  # owner 2026-12-24: the old one "is not house music" (quiet drums, a wandering random melody)
    stabs = [[0, 3, 6, 10, 13], [0, 3, 8, 11, 14], [2, 5, 8, 11, 14]][int(rng.integers(3)) if house else 0]
    swing = s16 * (0.12 if style == "tropical" else 0.06)
    for b in range(bars):
        t0 = b * bar
        root_off, chord = prog[b % len(prog)]
        root = key + root_off
        intro = b == 0
        # drums
        for q in range(4):
            fill_gap = (b % 8 == 7 and q >= 2)  # small breath at the end of every 8 bars
            if not fill_gap:
                tr.add("drums", t0 + q * beat, k, gain=(1.15 if house else 0.85) if not intro else 0.8 if house else 0.55)
            if q in (1, 3) and not intro:
                tr.add("snap", t0 + q * beat, snap(rng), gain=0.5 if style == "tropical" else 1.3 if house else 0.42)
            tr.add("hats", t0 + q * beat + beat / 2, hat(rng, open_=style != "dubtechno"), pan=0.15, gain=(1.3 if house else 0.55) if not intro else 0.8 if house else 0.3)
        for i in range(16):
            off = swing if i % 2 else 0
            if style == "tropical":
                tr.add("hats", t0 + i * s16 + off, shaker(rng), pan=-0.3, gain=(0.7 if i % 4 == 2 else 0.4))
            elif house and i % 4 != 2:
                tr.add("hats", t0 + i * s16 + off, shaker(rng), pan=-0.25, gain=0.55 if i % 2 else 0.35)
            elif style == "dubtechno" and i % 2:
                tr.add("hats", t0 + i * s16 + off, hat(rng), pan=-0.2, gain=0.35)
        # bass
        for pos, ln in bass_pat:
            note = root - 12 if root > 52 else root
            if style == "tropical" and pos == 10:
                note += 7  # up to the fifth for a bounce
            if house:
                tr.add("bass", t0 + pos * s16, housebass(hz(note + (12 if pos == 14 else 0)), ln * s16 * 0.95), gain=0.5)
            else:
                tr.add("bass", t0 + pos * s16, sub(hz(note), ln * s16 * 0.95))
        # chords
        freqs = [hz(root + 12 + iv) for iv in chord]
        cut = 900 + 700 * (0.5 + 0.5 * math.sin(b / 4 * math.pi))  # slow filter breathing
        tr.add("pad", t0, pad(freqs, bar + 0.4, cut), gain=0.45 if style == "dubtechno" or house else 0.75)
        if style == "deephouse":
            for p in stabs:  # the same short minor-seventh chord stabs in every bar: the hook, instead of a random melody
                for f in freqs[1:5]:
                    tr.add("keys", t0 + p * s16 + (swing if p % 2 else 0), rhodes(f * 2, 0.32), pan=-0.1, gain=0.55)
        if style == "dubtechno":
            for p in (3, 10):
                tr.add("dub", t0 + p * s16, dubchord([f * 2 for f in freqs[:4]]), gain=0.9)
        # melody: marimba (tropical), soft pluck otherwise
        if (not intro or style == "tropical") and not house:
            variant = 2 if b % 4 == 3 else 0
            for p, d in zip(motif_pos, motif_deg):
                deg = d + (variant if p > 8 else 0)
                oct_, step = divmod(deg, 5)
                note = key + 24 + 12 * oct_ + PENTA[step] + (root_off if style == "deephouse" else 0) % 12
                while note > 86:
                    note -= 12
                if style == "tropical":
                    tr.add("lead", t0 + p * s16 + (swing if p % 2 else 0), marimba(hz(note)), pan=rng.uniform(-0.35, 0.35))
    # sidechain: pad, keys and bass dip under each kick (the "pump" of house)
    t = np.arange(tr.bus("pad").shape[1]) / SR
    ph = (t % beat) / beat
    pump = 1 - 0.55 * np.exp(-ph * 9) * (1 - np.exp(-ph * 400))
    for name in ("pad", "bass", "keys", "dub"):
        if name in tr.buses:
            tr.buses[name] *= pump
    # effects
    ir = reverb_ir(2.6 if style == "dubtechno" else 2.2)
    send = sum(tr.buses[n] * g for n, g in (("pad", 0.35), ("lead", 0.5), ("snap", 0.35), ("keys", 0.4), ("dub", 0.8)) if n in tr.buses)
    if isinstance(send, np.ndarray):
        wet = np.stack([fftconvolve(send[0], ir[0])[: send.shape[1]], fftconvolve(send[1], ir[1])[: send.shape[1]]])
    else:
        wet = 0
    echo = delay(tr.buses["lead"], beat, 0.35, 0.35) if "lead" in tr.buses else 0
    if "dub" in tr.buses:
        echo = echo + delay(tr.buses["dub"], beat, 0.55, 0.6)
    mix = sum(tr.buses.values()) + wet + echo
    mix = mix[:, : tr.n]
    # master: low cut, a dip where the voice sits, gentle top roll-off so it stays "deep", soft clip
    for ch in range(2):
        x = hp(mix[ch], 32)
        x = peaking(x, 2800, -5.0, 0.8)
        x = lp(x, 9000, 2)
        mix[ch] = x
    rms = np.sqrt(np.mean(mix ** 2)) + 1e-9
    mix = mix * (10 ** (-20 / 20) / rms)  # about -20 dBFS RMS; the video sets the final level
    mix = np.tanh(mix * 1.2) / 1.2
    peak = np.abs(mix).max()
    if peak > 0.89:
        mix *= 0.89 / peak
    fade_in, fade_out = int(0.6 * SR), int(1.8 * SR)
    mix[:, :fade_in] *= np.linspace(0, 1, fade_in) ** 2
    mix[:, -fade_out:] *= np.linspace(1, 0, fade_out) ** 1.5
    names = {0: "C", 1: "C#", 2: "D", 3: "D#", 4: "E", 5: "F", 6: "F#", 7: "G", 8: "G#", 9: "A", 10: "A#", 11: "B"}
    return mix, {"style": str(style), "bpm": int(bpm), "key": names[key % 12] + " minor", "seconds": round(seconds, 2)}


def write_wav(path, mix):
    path = pathlib.Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    data = (np.clip(mix.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--seconds", type=float, required=True)
    ap.add_argument("--seed", default="short")
    ap.add_argument("--style", default="auto", choices=["auto", "tropical", "deephouse", "dubtechno"])
    a = ap.parse_args()
    mix, info = build(a.seconds, a.seed, a.style)
    write_wav(a.out, mix)
    print(json.dumps(info))
    sys.stdout.flush()
