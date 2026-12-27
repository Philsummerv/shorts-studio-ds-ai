// Scenes built for the 2026-12-22 set (owner, 2026-12-23: no generic or reused pictures). Same rules as scenes2.tsx:
// computed, seeded, driven by the scene's own settings, one idea each.
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { clamp01, ease, easeOut, gauss, rand, useBeatPulse, useT } from "./ctx";
import { W, dot, fontOf, glow, mixHex, noGlow, rgba, rrect } from "./sims";
import { BAD, C, OK, Shell, box, codeText, cross, editor, line, part, robot, tick, tx } from "./scenes2";
import type { Theme } from "./themes";

type Turn = { who: number; text: string };
export type Scene3 =
  | { type: "feed"; posts: { user: string; text: string; bad?: boolean }[]; caption?: string }
  | { type: "wordlearn"; posts: { text: string; label: number }[]; fresh: string; labels: string[]; titles?: string[]; caption?: string }
  | { type: "gauge"; text: string; p: number; cutoffs: number[]; labels: string[]; caption?: string }
  | { type: "review"; items: { text: string; p: number; ok?: boolean }[]; sure: number; titles: string[]; caption?: string }
  | { type: "chatswap"; prompt: string; from: string; to: string; notice: string; caption?: string }
  | { type: "handoff"; before: string; now: string; to: string; request: string; caption?: string }
  | { type: "readmeter"; requests: string[]; cats: { label: string; route: string; words?: string[] }[]; caption?: string }
  | { type: "sessions"; panels: string[]; total: number; display: string; caption?: string }
  | { type: "reroute"; secret: string; titles: string[]; routes: string[]; notice: string; caption?: string }
  | { type: "commentbox"; typed: string; title: string; caption?: string }
  | { type: "transcript"; turns: Turn[]; names: string[]; caption?: string }
  | { type: "livecaption"; words: string; count: number; countLabel: string; delay: string; caption?: string }
  | { type: "namecards"; sizes: string[]; last: string; lastMeans: string; means: string[]; sample: string; caption?: string }
  | { type: "voiceprint"; stretches: number[]; names: string[]; note?: string; caption?: string }
  | { type: "taint"; page: string; hidden: string; file: string; notes: string[]; question: string; caption?: string }
  | { type: "choice"; question: string; options: string[]; caption?: string }
  | { type: "pywrite"; file: string; code: string[]; run: number[]; call: string; result: string; caption?: string }
  | { type: "pyscan"; file: string; head: string; facts: { key: string; value: number; label: string }[]; rules: { test: string; act: string; key: string; gt: number; set: { key: string; value: number; label: string } }[]; caption?: string }
  | { type: "labelcheck"; turns: Turn[]; names: string[]; wrong: number; caption?: string };
type P<K extends Scene3["type"]> = { s: Extract<Scene3, { type: K }>; dur: number };
const DARK = "#12233d", PAPER = "#eef4fb";
const pill = (c: C, t: Theme, str: string, cx: number, cy: number, w: number, h: number, col: string, on = 1) => {
  box(c, cx - w / 2, cy - h / 2, w, h, h / 2.6, mixHex(t.bg, col, 0.12 + 0.2 * on), col);
  tx(c, t, str, cx, cy + h * 0.17, h * 0.5, t.ink, { w: 800, al: "center", max: w - 28 });
};
const person = (c: C, x: number, y: number, r: number, col: string, nod = 0) => {
  dot(c, x, y - r * 0.55 + nod, r * 0.48, col);
  c.beginPath(); c.arc(x, y + r * 0.95, r * 0.9, Math.PI, 0); c.closePath(); c.fillStyle = col; c.fill();
};

// ================================================================ a phone feed scrolls under an automatic check; posts that may break the rules are flagged as they pass
const FeedScene: React.FC<P<"feed">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const x = 110, w = 720, beam = 470, step = 208, sc = -20 + clamp01(f / dur) * 0.9 * step * 3.4; // stops with the voice, so the opening pause holds still
  const draw = (c: C) => {
    box(c, x - 18, 4, w + 36, H - 8, 54, "#0a1526", rgba(t.accent, 0.7), 6);
    c.save(); rrect(c, x, 22, w, H - 44, 38); c.clip();
    for (let k = 0; k < 12; k++) {
      const p = s.posts[k % s.posts.length], y = 60 + k * step - sc;
      if (y > H || y < -step) continue;
      const seen = clamp01((beam - (y + 90)) / 40), bad = !!p.bad && seen > 0;
      if (bad) glow(c, BAD, 20 * seen);
      box(c, x + 24, y, w - 48, 180, 24, mixHex(PAPER, BAD, bad ? 0.28 * seen : 0), bad ? BAD : undefined, 5); noGlow(c);
      dot(c, x + 76, y + 54, 28, ["#6aa7ff", "#ffb35c", "#7bd6a5", "#c79bff", "#ff9aa8"][k % 5]);
      tx(c, t, p.user, x + 120, y + 66, 32, "#5b6f8c", { w: 700 });
      tx(c, t, p.text, x + 52, y + 138, 42, DARK, { w: 700, max: w - 110 });
      if (seen > 0) {
        c.globalAlpha = seen;
        if (p.bad) { box(c, x + w - 210, y + 24, 164, 56, 18, "#c2184f"); tx(c, t, "Flagged", x + w - 128, y + 63, 33, "#ffffff", { w: 800, al: "center" }); }
        else tick(c, x + w - 76, y + 52, 20, "#0a8a55");
        c.globalAlpha = 1;
      }
    }
    c.fillStyle = rgba(t.accent, 0.1); c.fillRect(x, beam, w, 70);
    c.restore();
    glow(c, t.accent, 26 + 14 * pulse); line(c, [[40, beam], [W - 40, beam]], t.accent, 8); noGlow(c);
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ================================================================ a word-by-word classifier really trained (logistic regression) on labelled posts, then used on a post it has never seen
const bag = (x: string) => x.toLowerCase().replace(/[^a-z' ]/g, "").split(" ").filter(Boolean);
const WordLearnScene: React.FC<P<"wordlearn">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860;
  const run = useMemo(() => {
    const hist: Record<string, number>[] = [{}]; let w: Record<string, number> = {}, b = 0;
    for (let e = 0; e < 60; e++) {
      const g: Record<string, number> = {}; let gb = 0;
      for (const p of s.posts) {
        const d = 1 / (1 + Math.exp(-(bag(p.text).reduce((a, k) => a + (w[k] ?? 0), 0) + b))) - p.label;
        for (const k of bag(p.text)) g[k] = (g[k] ?? 0) + d;
        gb += d;
      }
      w = { ...w }; for (const k in g) w[k] = (w[k] ?? 0) - 0.25 * g[k];
      b -= 0.25 * gb; hist.push(w);
    }
    const top = Math.max(...Object.values(w).map(Math.abs));
    return { hist, top, breaks: bag(s.fresh).reduce((a, k) => a + (w[k] ?? 0), 0) + b > 0 };
  }, [s]);
  const cut = dur * 0.62, e = Math.round(60 * ease((f - dur * 0.12) / (dur * 0.42))), T = s.titles ?? ["Learning from labelled posts", "In use: a post it has never seen"];
  const words = (c: C, str: string, x: number, y: number, z: number, wt: (k: string, i: number) => number, max: number) => {
    const ws = str.split(" "); let size = z; const width = () => { c.font = fontOf(t, size, 800); return ws.reduce((a, k) => a + c.measureText(k).width + size * 0.62, 0); };
    while (width() > max && size > 24) size--;
    let X = x + (max - width()) / 2;
    ws.forEach((k, i) => {
      c.font = fontOf(t, size, 800); const kw = c.measureText(k).width, v = wt(k, i), col = v > 0 ? BAD : OK, a = Math.min(1, Math.abs(v));
      box(c, X, y - size, kw + size * 0.42, size * 1.42, size * 0.3, a > 0.04 ? mixHex("#dbe6f3", col, a) : "#dbe6f3");
      tx(c, t, k, X + size * 0.21, y + size * 0.08, size, DARK, { w: 800 }); X += kw + size * 0.62;
    });
  };
  const val = (h: Record<string, number>, k: string) => (h[bag(k)[0] ?? ""] ?? 0) / run.top;
  const legend = (c: C, y: number) => { dot(c, 130, y - 11, 14, BAD); tx(c, t, `points to "${s.labels[1]}"`, 156, y, 29, t.ink); dot(c, 530, y - 11, 14, OK); tx(c, t, `points to "${s.labels[0]}"`, 556, y, 29, t.ink); };
  const draw = (c: C) => {
    const out = ease((f - cut) / 14);
    if (out < 1) {
      c.globalAlpha = 1 - out;
      tx(c, t, T[0], W / 2, 44, 44, t.accent2, { w: 800, al: "center", max: W - 40 });
      s.posts.forEach((p, i) => {
        const x = 10 + (i % 2) * 465, y = 78 + Math.floor(i / 2) * 226, q = easeOut((f + 6 - i * 4) / 10), st = easeOut((f - dur * 0.05 - i * 5) / 9), col = p.label ? "#c2184f" : "#0a7a4b";
        c.globalAlpha = q * (1 - out);
        box(c, x, y, 455, 200, 22, PAPER);
        words(c, p.text, x + 14, y + 82, 42, (k) => val(run.hist[e], k), 427);
        c.globalAlpha = st * (1 - out); box(c, x + 90, y + 126, 275, 56, 16, col); tx(c, t, s.labels[p.label], x + 227, y + 165, 34, "#ffffff", { w: 800, al: "center", max: 250 });
      });
      c.globalAlpha = (1 - out) * ease((f - dur * 0.14) / 12); legend(c, 806);
      c.globalAlpha = 1;
    }
    if (out > 0) {
      const n = s.fresh.split(" ").length, a = cut + 24, gap = (dur * 0.16) / n, last = run.hist[60], done = ease((f - a - gap * n - 8) / 12), col = run.breaks ? BAD : OK;
      c.globalAlpha = out;
      tx(c, t, T[1], W / 2, 70, 44, t.accent, { w: 800, al: "center", max: W - 40 });
      box(c, 40, 150, W - 80, 220, 28, PAPER, t.accent, 5);
      words(c, s.fresh, 70, 282, 66, (k, i) => (f > a + i * gap ? val(last, k) : 0), W - 140);
      const i = Math.floor((f - a) / gap), sx = 60 + (W - 120) * clamp01((f - a) / (gap * n));
      if (i >= 0 && i < n) { glow(c, t.accent, 20); line(c, [[sx, 140], [sx, 380]], t.accent, 7); noGlow(c); }
      c.globalAlpha = done;
      line(c, [[W / 2, 400], [W / 2, 400 + 90 * done]], col, 8); glow(c, col, 24); pill(c, t, s.labels[run.breaks ? 1 : 0], W / 2, 560, 560, 120, col); noGlow(c);
      c.globalAlpha = out; legend(c, 740); c.globalAlpha = 1;
    }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.3} H={H} draw={draw} />;
};

// ================================================================ one item's probability on a dial while the cutoff itself is moved: same probability, different decision
const GaugeScene: React.FC<P<"gauge">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, cx = W / 2, cy = 640, R = 330;
  const [a, b] = [s.cutoffs[0], s.cutoffs[1] ?? s.cutoffs[0]];
  const cutoff = a + (b - a) * (ease((f - dur * 0.46) / (dur * 0.12)) - ease((f - dur * 0.78) / (dur * 0.1)));
  const v = s.p * easeOut((f + 2) / (dur * 0.28)), hit = v > cutoff, ang = (q: number) => Math.PI * (1 + q), at = (q: number, r: number) => [cx + Math.cos(ang(q)) * r, cy + Math.sin(ang(q)) * r];
  const settled = ease((f - dur * 0.28) / 8), col = hit ? BAD : OK;
  const draw = (c: C) => {
    box(c, 120, 10, W - 240, 116, 26, PAPER); tx(c, t, s.text, cx, 86, 48, DARK, { w: 800, al: "center", max: W - 300 });
    const arc = (q0: number, q1: number, k: string, lw: number) => { c.beginPath(); c.arc(cx, cy, R, ang(q0), ang(q1)); c.strokeStyle = k; c.lineWidth = lw; c.lineCap = "butt"; c.stroke(); c.lineCap = "round"; };
    arc(0, cutoff, rgba(OK, 0.45), 74); arc(cutoff, 1, rgba(BAD, 0.55), 74);
    tx(c, t, "0", cx - R, cy + 52, 38, t.muted, { w: 800, al: "center" }); tx(c, t, "1", cx + R, cy + 52, 38, t.muted, { w: 800, al: "center" });
    glow(c, t.accent2, 18); line(c, [at(cutoff, R - 58), at(cutoff, R + 58)], t.accent2, 12); noGlow(c);
    const lb = at(cutoff, R + 92); tx(c, t, `Cutoff ${cutoff.toFixed(1)}`, lb[0], lb[1], 42, t.accent2, { w: 800, al: cutoff > 0.6 ? "left" : "center", max: 220 });
    glow(c, t.ink, 12); line(c, [[cx, cy], at(v, R - 70)], t.ink, 12); noGlow(c); dot(c, cx, cy, 24, t.ink);
    tx(c, t, v.toFixed(2), cx, cy + 92, 68, t.ink, { w: 800, mono: true, al: "center" });
    c.globalAlpha = settled; glow(c, col, 22); pill(c, t, s.labels[hit ? 1 : 0], cx, 800, 380, 92, col); noGlow(c); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.3} H={H} draw={draw} />;
};

// ================================================================ flagged posts split: a few very sure ones are decided by the system, the others wait for a person who decides each one
const ReviewScene: React.FC<P<"review">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 880, n = s.items.length, gap = (dur * 0.62) / n, xs = [235, 705];
  const draw = (c: C) => {
    pill(c, t, s.titles[0], W / 2, 42, 560, 72, BAD, 0.4);
    const k = [0, 0];
    robot(c, t, xs[0], 250, 48, t.accent, Math.sin(f / 9)); person(c, xs[1], 244, 58, t.accent2, Math.sin(f / 7) * 3);
    tx(c, t, s.titles[1], xs[0], 366, 36, t.accent, { w: 800, al: "center", max: 440 }); tx(c, t, s.titles[2], xs[1], 366, 36, t.accent2, { w: 800, al: "center", max: 440 });
    s.items.forEach((it, i) => {
      const side = it.p >= s.sure ? 0 : 1, row = k[side]++, a = i * gap - 6, q = clamp01((f - a) / (gap * 1.1)), tx0 = xs[side], ty = 432 + row * 108;
      if (q <= 0) return;
      const u = ease((q - 0.3) / 0.7), x = W / 2 + (tx0 - W / 2) * ease((q - 0.3) / 0.45), y = 128 + (ty - 128) * u;
      const dt = (f - a - gap * 1.1 - (side ? 14 : 2)) / 9, g = easeOut(dt), col = g > 0 ? (it.ok ? OK : BAD) : side ? t.accent2 : t.accent;
      if (side && dt > -1.5 && dt < 0) { glow(c, t.accent2, 16 + 10 * pulse); }
      box(c, x - 218, y - 42, 436, 88, 20, PAPER, col, 5); noGlow(c);
      tx(c, t, it.text, x - 200, y + 12, 34, DARK, { w: 700, max: 300 });
      if (g > 0) { c.globalAlpha = g; it.ok ? tick(c, x + 178, y, 20 * g, "#0a8a55") : cross(c, x + 178, y, 16 * g, "#c2184f"); c.globalAlpha = 1; }
      else tx(c, t, `${Math.round(it.p * 100)}%`, x + 206, y + 12, 34, "#5b6f8c", { w: 800, mono: true, al: "right" });
    });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.3} H={H} draw={draw} />;
};

// ================================================================ a chat where the model's name flips to another one after a request is checked
const ChatSwapScene: React.FC<P<"chatswap">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, x = 50, w = W - 100;
  const n = Math.floor(s.prompt.length * clamp01(0.35 + 0.65 * (f / (dur * 0.24)))), scan = clamp01((f - dur * 0.28) / (dur * 0.18)), flip = clamp01((f - dur * 0.5) / 16), note = ease((f - dur * 0.6) / 12), rep = clamp01((f - dur * 0.7) / (dur * 0.24));
  const draw = (c: C) => {
    box(c, x, 6, w, H - 12, 40, "#0a1526", rgba(t.accent, 0.6), 5);
    box(c, x, 6, w, 130, 40, mixHex(t.bg, t.accent, 0.14));
    const col = flip > 0.5 ? t.accent2 : t.accent, sy = Math.max(0.04, Math.abs(Math.cos(flip * Math.PI)));
    c.save(); c.translate(W / 2, 72); c.scale(1, sy); if (flip > 0) glow(c, col, 26); pill(c, t, flip > 0.5 ? s.to : s.from, 0, 0, 420, 88, col); noGlow(c); c.restore();
    const warn = scan >= 1; box(c, x + 90, 190, w - 130, 150, 30, mixHex(t.bg, warn ? t.accent2 : t.accent, 0.28), warn ? t.accent2 : rgba(t.accent, 0.6), 5);
    tx(c, t, s.prompt.slice(0, n) + (n < s.prompt.length && f % 16 < 9 ? "|" : ""), x + 126, 280, 44, t.ink, { w: 700, max: w - 200 });
    if (scan > 0 && scan < 1) { const sx = x + 90 + (w - 130) * scan; glow(c, t.accent2, 26); line(c, [[sx, 176], [sx, 354]], t.accent2, 8); noGlow(c); tx(c, t, "Checking the request", W / 2, 410, 38, t.accent2, { w: 800, al: "center" }); }
    if (note > 0) { c.globalAlpha = note; box(c, x + 40, 400 + 30 * (1 - note), w - 80, 96, 24, rgba(t.accent2, 0.16), t.accent2); tx(c, t, s.notice, W / 2, 462 + 30 * (1 - note), 40, t.ink, { w: 800, al: "center", max: w - 130 }); c.globalAlpha = 1; }
    if (rep > 0) { robot(c, t, x + 86, 600, 36, t.accent2); [0.92, 0.8, 0.95, 0.55].forEach((l, i) => { const q = clamp01(rep * 4 - i); if (q > 0) box(c, x + 160, 562 + i * 62, (w - 220) * l * q, 34, 14, rgba(t.ink, 0.42)); }); }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ================================================================ two lanes: models that check a request, then a newer one whose check can pass the request on to another model
const HandoffScene: React.FC<P<"handoff">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const gate = (c: C, y: number, busy: boolean) => { if (busy) glow(c, t.accent2, 20 + 12 * pulse); box(c, 388, y - 120, 24, 240, 10, t.accent2); noGlow(c); tx(c, t, "Safety check", 400, y + 164, 34, t.accent2, { w: 800, al: "center" }); };
  const card = (c: C, x: number, y: number, col: string, scan = -1) => { box(c, x - 125, y - 48, 250, 96, 20, PAPER, col, 6); tx(c, t, s.request, x, y + 13, 36, DARK, { w: 800, al: "center", max: 226 }); if (scan >= 0) { const sx = x - 120 + 240 * scan; line(c, [[sx, y - 60], [sx, y + 60]], t.accent2, 6); } };
  const draw = (c: C) => {
    const y1 = 210, y2 = 640, a = dur * 0.4, q1 = ease((f + 8) / (dur * 0.18)), on = ease((f - a) / 12);
    box(c, 10, 10, W - 20, 400, 30, rgba(t.accent, 0.05), rgba(t.accent, 0.35));
    tx(c, t, s.before, 40, 66, 42, t.accent, { w: 800 }); gate(c, y1, f < a);
    robot(c, t, 720, y1 + 6, 62, t.accent); card(c, -140 + 370 * q1, y1, t.muted, f < a && q1 > 0.95 ? (f % 40) / 40 : -1);
    if (on <= 0) return;
    c.globalAlpha = on; box(c, 10, 434, W - 20, 416, 30, rgba(t.accent2, 0.06), rgba(t.accent2, 0.5));
    tx(c, t, s.now, 40, 492, 42, t.accent2, { w: 800 }); gate(c, y2, f > a);
    const q = ease((f - a) / (dur * 0.12)), sc = clamp01((f - a - dur * 0.13) / (dur * 0.1)), h = ease((f - dur * 0.64) / (dur * 0.18)), got = ease((f - dur * 0.82) / 10);
    robot(c, t, 600, y2 + 26, 50, OK, 1); tx(c, t, s.now, 598, y2 + 130, 31, OK, { w: 800, al: "center" });
    if (got > 0.5) glow(c, t.accent, 30); robot(c, t, 820, y2 + 26, 50, t.accent, -1); noGlow(c); tx(c, t, s.to, 820, y2 + 130, 31, t.accent, { w: 800, al: "center", max: 210 });
    const arcP: number[][] = []; for (let i = 0; i <= 24; i++) { const u = i / 24; arcP.push([230 + 560 * u, y2 - Math.sin(u * Math.PI) * 40 - 112 * u]); }
    if (h > 0) line(c, part(arcP, h), rgba(t.accent2, 0.7), 6, [16, 14]);
    const hd = part(arcP, h).slice(-1)[0]; card(c, h > 0 ? hd[0] : -140 + 370 * q, h > 0 ? hd[1] : y2, sc >= 1 ? t.accent2 : t.muted, sc > 0 && sc < 1 ? sc : -1);
    c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.45} H={H} draw={draw} />;
};

// ================================================================ requests read word by word: category scores move with each word (softmax over matched words), and the winner's route lights
const ReadMeterScene: React.FC<P<"readmeter">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, n = s.requests.length, slot = (dur * 0.98) / n, i = Math.min(n - 1, Math.floor(f / slot)), g = f - i * slot, ws = s.requests[i].split(" ");
  const cols = [OK, t.accent2, "#b18cff"], per = (slot * 0.5) / ws.length, read = Math.max(0, (g + 4) / per);
  const cat = (w: string) => s.cats.findIndex((k) => (k.words ?? []).includes(bag(w)[0] ?? ""));
  const raw = s.cats.map((_, k) => 0.15 * (k === 0 ? 1 : 0) + ws.reduce((a, w, j) => a + clamp01(read - j) * (cat(w) === k ? 2.4 : cat(w) < 0 && k === 0 ? 0.35 : 0), 0));
  const ex = raw.map(Math.exp), sum = ex.reduce((a, b) => a + b, 0), p = ex.map((v) => v / sum), win = p.indexOf(Math.max(...p)), fin = ease((g - slot * 0.58) / 10);
  const draw = (c: C) => {
    box(c, 20, 20, W - 40, 170, 28, PAPER, fin > 0 ? cols[win] : t.accent, 6);
    let z = 52; const wd = () => { c.font = fontOf(t, z, 800); return ws.reduce((a, k) => a + c.measureText(k).width + z * 0.55, 0); }; while (wd() > W - 100) z--;
    let x = (W - wd()) / 2;
    ws.forEach((k, j) => { c.font = fontOf(t, z, 800); const kw = c.measureText(k).width, on = clamp01(read - j), m = cat(k); if (on > 0) box(c, x - 4, 104 - z, kw + z * 0.4, z * 1.5, 12, mixHex(PAPER, m >= 0 ? cols[m] : "#b9c8da", 0.75 * on)); tx(c, t, k, x + z * 0.1, 110, z, DARK, { w: 800 }); x += kw + z * 0.55; });
    s.cats.forEach((k, j) => {
      const y = 250 + j * 200, on = fin * (j === win ? 1 : 0), col = cols[j], bw = 560;
      tx(c, t, k.label, 20, y + 34, 40, on ? col : t.ink, { w: 800, max: 460 }); tx(c, t, `${Math.round(p[j] * 100)}%`, 20 + bw, y + 34, 40, t.ink, { w: 800, mono: true, al: "right" });
      box(c, 20, y + 58, bw, 62, 18, rgba(col, 0.1), rgba(col, 0.5)); if (on) glow(c, col, 18); box(c, 20, y + 58, Math.max(30, bw * p[j]), 62, 18, col); noGlow(c);
      line(c, [[20 + bw + 14, y + 89], [20 + bw + 14 + 60 * (0.3 + 0.7 * on), y + 89]], on ? col : rgba(t.muted, 0.4), 8);
      c.globalAlpha = 0.45 + 0.55 * on; if (on) glow(c, col, 26); pill(c, t, k.route, 796, y + 89, 260, 88, on ? col : t.muted, on); noGlow(c); c.globalAlpha = 1;
    });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.2} H={H} draw={draw} />;
};

// ================================================================ sessions pour in and are counted; one in the whole pile lights up
const SessionsScene: React.FC<P<"sessions">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860, N = s.total, col = 20, sp = 21;
  const pick = [Math.round(N * 0.62) + 3, Math.round(N * 0.48) + 6];
  const draw = (c: C) => s.panels.forEach((nm, k) => {
    const x0 = 10 + k * 475, w = 445, gx = x0 + (w - (col - 1) * sp) / 2, a = 2 + k * dur * 0.1, span = dur * 0.55, base = 610;
    box(c, x0, 90, w, 560, 26, rgba(t.accent, 0.05), rgba(t.accent, 0.4));
    tx(c, t, nm, x0 + w / 2, 58, 44, t.accent, { w: 800, al: "center", max: w });
    let landed = 0;
    for (let i = 0; i < N; i++) {
      const st = a + (i / N) * span, q = (f + 8 - st) / 12; if (q <= 0) continue;
      const x = gx + (i % col) * sp, yt = base - Math.floor(i / col) * sp, y = q >= 1 ? yt : 190 + (yt - 190) * q * q; if (q >= 1) landed++;
      const hot = i === pick[k % 2], lit = hot ? ease((q - 1) * 1.2) : 0;
      if (hot && lit > 0) glow(c, t.accent2, 30 + 16 * pulse);
      dot(c, x, y, hot ? 8 + 7 * lit : 8, hot && lit > 0 ? t.accent2 : rgba(t.accent, 0.62)); noGlow(c);
      if (hot && lit > 0) { c.strokeStyle = rgba(t.accent2, 0.9); c.lineWidth = 4; c.beginPath(); c.arc(x, y, 24 + 10 * pulse, 0, 7); c.stroke(); }
    }
    tx(c, t, `${landed} sessions`, x0 + w / 2, 152, 42, t.ink, { w: 800, mono: true, al: "center" });
    const e = ease((f - a - span - 8) / 12); if (e > 0) { c.globalAlpha = e; pill(c, t, s.display, x0 + w / 2, 730, 330, 100, t.accent2); c.globalAlpha = 1; }
  });
  return <Shell caption={s.caption} f={f} at={dur * 0.35} H={H} draw={draw} />;
};

// ================================================================ two kinds of request and where each one goes: a message is really enciphered (letters shifted by three), a DNA strand turns; then the notice arrives
const RerouteScene: React.FC<P<"reroute">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, VIO = "#b18cff";
  const shift = (ch: string, k: number) => (/[A-Z]/.test(ch) ? String.fromCharCode(((ch.charCodeAt(0) - 65 + k) % 26) + 65) : ch);
  const draw = (c: C) => {
    const b = ease((f - dur * 0.48) / 14), g1 = ease((f - dur * 0.32) / 12), g2 = ease((f - dur * 0.66) / 12), nt = ease((f - dur * 0.8) / 12);
    const row = (y: number, title: string, route: string, col: string, a: number, go: number, art: () => void) => {
      if (a <= 0) return; c.globalAlpha = a; box(c, 10, y, W - 20, 300, 30, rgba(col, 0.07), rgba(col, 0.6)); tx(c, t, title, 40, y + 56, 40, col, { w: 800, max: 560 }); art();
      line(c, [[610, y + 180], [610 + 50 * go, y + 180]], go > 0.1 ? col : rgba(t.muted, 0.4), 8); c.globalAlpha = a * (0.4 + 0.6 * go); if (go > 0.5) glow(c, col, 24); pill(c, t, route, 790, y + 180, 240, 100, go > 0.5 ? col : t.muted, go); noGlow(c); c.globalAlpha = 1;
    };
    row(10, s.titles[0], s.routes[0], t.accent2, 1, g1, () => {
      const L = s.secret.split(""), cw = Math.min(64, 540 / L.length), x0 = 40 + (550 - cw * L.length) / 2 + cw / 2;
      L.forEach((ch, i) => { const q = clamp01((f - 8 - i * (dur * 0.2) / L.length) / 9), sy = Math.abs(Math.cos(q * Math.PI)); if (ch === " ") return; c.save(); c.translate(x0 + i * cw, 190); c.scale(1, Math.max(0.05, sy)); box(c, -cw * 0.44, -46, cw * 0.88, 92, 10, q > 0.5 ? mixHex(t.bg, t.accent2, 0.4) : PAPER); tx(c, t, q > 0.5 ? shift(ch, 3) : ch, 0, 17, cw * 0.72, q > 0.5 ? t.ink : DARK, { w: 800, mono: true, al: "center" }); c.restore(); });
    });
    row(330, s.titles[1], s.routes[1], VIO, b, g2, () => {
      const P1: number[][] = [], P2: number[][] = [], y = 510;
      for (let i = 0; i <= 60; i++) { const x = 50 + i * 8.8, ph = i * 0.21 + f * 0.09; P1.push([x, y + Math.sin(ph) * 62]); P2.push([x, y - Math.sin(ph) * 62]); if (i % 4 === 0) line(c, [[x, y + Math.sin(ph) * 62], [x, y - Math.sin(ph) * 62]], rgba(t.ink, 0.25 + 0.3 * Math.abs(Math.cos(ph))), 5); }
      glow(c, VIO, 12); line(c, P1, VIO, 9); line(c, P2, t.accent, 9); noGlow(c);
    });
    if (nt > 0) { const y = 670 + 60 * (1 - nt); c.globalAlpha = nt; glow(c, OK, 20); box(c, 60, y, W - 120, 140, 30, mixHex(t.bg, OK, 0.22), OK, 5); noGlow(c); const sw = Math.sin(f / 2.4) * 0.25 * clamp01(1 - (f - dur * 0.8) / 50); c.save(); c.translate(136, y + 36); c.rotate(sw); c.beginPath(); c.moveTo(-34, 58); c.quadraticCurveTo(-26, 44, -24, 20); c.arc(0, 20, 24, Math.PI, 0); c.quadraticCurveTo(26, 44, 34, 58); c.closePath(); c.fillStyle = t.accent2; c.fill(); dot(c, 0, 66, 9, t.accent2); c.restore(); tx(c, t, s.notice, 200, y + 86, 44, t.ink, { w: 800, max: W - 290 }); c.globalAlpha = 1; }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.3} H={H} draw={draw} />;
};

// ================================================================ the viewer's turn: a comment being typed under a video
const CommentBoxScene: React.FC<P<"commentbox">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 760, n = Math.floor(s.typed.length * clamp01((f - 6) / (dur * 0.6))), done = n >= s.typed.length;
  const draw = (c: C) => {
    tx(c, t, s.title, W / 2, 60, 54, t.ink, { w: 800, al: "center", max: W - 40 });
    box(c, 20, 110, W - 40, 600, 40, "#0a1526", rgba(t.accent, 0.6), 5); tx(c, t, "Comments", 70, 190, 44, t.ink, { w: 800 });
    [0, 1].forEach((i) => { const y = 260 + i * 120; c.globalAlpha = 0.45; dot(c, 104, y + 14, 34, ["#6aa7ff", "#ffb35c"][i]); box(c, 160, y - 12, 180, 22, 10, t.muted); box(c, 160, y + 24, [560, 420][i], 26, 12, t.muted); c.globalAlpha = 1; });
    glow(c, t.accent2, 14 + 12 * pulse); box(c, 60, 510, W - 120, 150, 34, mixHex(t.bg, t.accent2, 0.14), t.accent2, 6); noGlow(c);
    const w = tx(c, t, s.typed.slice(0, n), 100, 602, 42, t.ink, { w: 700, max: W - 320 }); if (f % 18 < 10) line(c, [[108 + w, 566], [108 + w, 612]], t.accent2, 5);
    const sx = W - 128; dot(c, sx, 585, 42 + (done ? 6 * pulse : 0), done ? t.accent2 : rgba(t.muted, 0.4)); c.beginPath(); c.moveTo(sx - 14, 565); c.lineTo(sx + 22, 585); c.lineTo(sx - 14, 605); c.closePath(); c.fillStyle = done ? DARK : t.ink; c.fill();
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ---------- a made-up voice: speaker 0 is lower and slower, speaker 1 higher and quicker ----------
const voice = (who: number, u: number, seed: number) => { const k = who ? 1.75 : 1; return (Math.abs(Math.sin(u * 23 * k + seed)) * 0.55 + Math.abs(Math.sin(u * 61 * k + seed * 2.3)) * 0.45) * (0.35 + 0.65 * Math.abs(Math.sin(u * 7 + seed))); };
const who2 = (t: Theme, k: number) => (k ? t.accent2 : t.accent);

// ================================================================ a recording plays: each stretch takes its speaker's colour and becomes a labelled line of text
const TranscriptScene: React.FC<P<"transcript">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, n = s.turns.length, tot = s.turns.reduce((a, x) => a + x.text.length + 6, 0), q = clamp01((f + 3) / (dur * 0.84));
  let acc = 0; const seg = s.turns.map((x) => { const a = acc / tot; acc += x.text.length + 6; return { ...x, a, b: acc / tot }; });
  const draw = (c: C) => {
    box(c, 0, 10, W, 250, 28, rgba(t.accent, 0.05), rgba(t.accent, 0.35));
    const M = 92, L = 26, Rr = W - 26;
    for (let i = 0; i < M; i++) { const u = i / M, g = seg.findIndex((x) => u >= x.a && u < x.b), h = 12 + 92 * voice(seg[g].who, u, g * 1.7) * Math.sin(Math.PI * clamp01((u - seg[g].a) / (seg[g].b - seg[g].a)) * 0.94 + 0.09), x = L + u * (Rr - L), on = u < q; if (on) glow(c, who2(t, seg[g].who), 6); line(c, [[x, 135 - h], [x, 135 + h]], on ? who2(t, seg[g].who) : rgba(t.muted, 0.6), 6); noGlow(c); }
    const px = L + q * (Rr - L); glow(c, t.ink, 14); line(c, [[px, 22], [px, 248]], t.ink, 5); noGlow(c);
    seg.forEach((x, i) => {
      const p = clamp01((q - x.a) / (x.b - x.a)), y = 300 + i * (540 / n); if (p <= 0) { box(c, 0, y, W, 540 / n - 22, 22, rgba(t.muted, 0.05)); return; }
      const col = who2(t, x.who); box(c, 0, y, W, 540 / n - 22, 22, rgba(col, 0.1), rgba(col, 0.7)); pill(c, t, s.names[x.who], 132, y + (540 / n - 22) / 2, 228, 70, col);
      tx(c, t, x.text.slice(0, Math.ceil(x.text.length * Math.min(1, p * 1.25))), 272, y + (540 / n - 22) / 2 + 15, 44, t.ink, { w: 700, max: W - 300 });
    });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ================================================================ live captions: each word is said, then shown a moment later; the lag between the two tracks is drawn to scale
const LiveCaptionScene: React.FC<P<"livecaption">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860, ws = s.words.split(" "), gap = (dur * 0.62) / ws.length, lag = 12, at = (i: number) => 2 + i * gap;
  const talking = f < at(ws.length), cnt = Math.round(s.count * ease((f - dur * 0.66) / (dur * 0.2)));
  const draw = (c: C) => {
    box(c, 90, 6, W - 180, 440, 30, mixHex(t.bg, t.accent, 0.12), rgba(t.accent, 0.7), 5);
    const cx = W / 2, m = talking ? Math.abs(Math.sin(f * 0.75)) * 17 + 3 : 3;
    c.save(); rrect(c, 90, 6, W - 180, 440, 30); c.clip(); c.beginPath(); c.arc(cx, 440, 160, Math.PI, 0); c.fillStyle = mixHex(t.bg, t.accent, 0.55); c.fill(); dot(c, cx, 170, 96, "#f0c7a4"); c.beginPath(); c.arc(cx, 150, 100, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fillStyle = "#3b2a25"; c.fill(); dot(c, cx - 34, 172, 9, DARK); dot(c, cx + 34, 172, 9, DARK); c.beginPath(); c.ellipse(cx, 222, 26, m, 0, 0, 7); c.fillStyle = "#8d2b3a"; c.fill();
    if (talking) [0, 1, 2].forEach((k) => { const r = 40 + ((f * 3 + k * 40) % 120); c.strokeStyle = rgba(t.accent, 1 - r / 165); c.lineWidth = 6; [0, Math.PI].forEach((o) => { c.beginPath(); c.arc(cx + (o ? -70 : 70), 215, r, o - 0.5, o + 0.5); c.stroke(); }); });
    c.restore();
    const vis = ws.filter((_, i) => f >= at(i) + lag); box(c, 130, 356, W - 260, 74, 16, "rgba(0,0,0,0.82)"); tx(c, t, vis.join(" "), cx, 406, 38, "#ffffff", { w: 700, al: "center", max: W - 300 });
    const L = 170, S = (W - L - 30) / (at(ws.length - 1) + lag + 10), row = (y: number, nm: string, col: string, off: number) => { tx(c, t, nm, 10, y + 13, 38, col, { w: 800 }); line(c, [[L, y], [W - 20, y]], rgba(col, 0.25), 6); ws.forEach((_, i) => { if (f >= at(i) + off) { glow(c, col, 10); dot(c, L + 10 + (at(i) + off) * S, y, 15, col); noGlow(c); } }); };
    ws.forEach((_, i) => { if (f >= at(i) + lag) line(c, [[L + 10 + at(i) * S, 520], [L + 10 + (at(i) + lag) * S, 610]], rgba(t.ink, 0.4), 4); });
    row(520, "Said", t.accent, 0); row(610, "Shown", OK, lag); tx(c, t, s.delay, W - 20, 676, 36, OK, { w: 800, al: "right" });
    const e = ease((f - dur * 0.62) / 12); if (e > 0) { c.globalAlpha = e; glow(c, t.accent2, 12 * pulse); box(c, 90, 710, W - 180, 130, 28, rgba(t.accent2, 0.12), t.accent2); noGlow(c); tx(c, t, String(cnt), 210, 806, 88, t.accent2, { w: 800, mono: true, al: "center" }); tx(c, t, s.countLabel, 300, 790, 42, t.ink, { w: 800, max: 520 }); c.globalAlpha = 1; }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.3} H={H} draw={draw} />;
};

// ================================================================ stretches of speech become voice fingerprints (vectors drawn as rings); similar ones are grouped by cosine similarity
const VoicePrintScene: React.FC<P<"voiceprint">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, n = s.stretches.length;
  const run = useMemo(() => {
    const r = rand(17), D = 28, base = [0, 1].map(() => Array.from({ length: D }, () => r())), v = s.stretches.map((k) => base[k].map((b) => clamp01(b + gauss(r) * 0.07)));
    const cen = (x: number[]) => { const m = x.reduce((a, b) => a + b, 0) / D; return x.map((q) => q - m); }, cos = (a: number[], b: number[]) => { const A = cen(a), B = cen(b), d = (x: number[], y: number[]) => x.reduce((o, q, i) => o + q * y[i], 0); return d(A, B) / Math.sqrt(d(A, A) * d(B, B)); };
    const lead: number[] = [], grp = v.map((x, i) => { const g = lead.findIndex((l) => cos(v[l], x) > 0.6); if (g >= 0) return g; lead.push(i); return lead.length - 1; });
    return { v, grp };
  }, [s]);
  const print = (c: C, v: number[], x: number, y: number, R: number, q: number, col: string) => { v.forEach((k, i) => { const a = (i / v.length) * Math.PI * 2 - Math.PI / 2, r0 = R * 0.32, r1 = r0 + R * 0.72 * k * q; line(c, [[x + Math.cos(a) * r0, y + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + Math.sin(a) * r1]], col, 6); }); dot(c, x, y, R * 0.16, col); };
  const cutq = ease((f - dur * 0.3) / (dur * 0.1)), pr = (i: number) => ease((f - dur * 0.42 - i * dur * 0.035) / (dur * 0.08)), g0 = dur * 0.74, sw = (W - 40) / n;
  const draw = (c: C) => {
    const play = clamp01((f + 4) / (dur * 0.26)), size = run.grp.reduce((a: number[], g) => { a[g] = (a[g] ?? 0) + 1; return a; }, []), seen: number[] = [];
    if (s.note && cutq < 1) { c.globalAlpha = (1 - cutq) * ease((f - 8) / 12); pill(c, t, s.note, W / 2, 330, 560, 96, OK); c.globalAlpha = 1; }
    tx(c, t, pr(0) <= 0 ? "One recording" : f < g0 ? "Each stretch: a voice fingerprint" : "Matching fingerprints, grouped", W / 2, 44, 42, t.ink, { w: 800, al: "center" });
    s.stretches.forEach((k, i) => {
      const x = 20 + i * sw + 7 * cutq, w = sw - 14 * cutq, M = 15; box(c, x, 80, w, 170, 16 * cutq, rgba(t.accent, 0.08), rgba(t.accent, 0.5 * cutq + 0.05));
      const gd = ease((f - g0 - dur * 0.12) / 12), col = gd > 0.5 ? who2(t, run.grp[i]) : t.muted;
      for (let j = 0; j < M; j++) { const u = (j + 0.5) / M, h = 6 + 62 * voice(k, u * 0.3 + i, i * 1.3), X = x + 6 + u * (w - 12); line(c, [[X, 165 - h], [X, 165 + h]], (i + u) / n < play || cutq > 0 ? (gd > 0.5 ? col : t.accent) : rgba(t.muted, 0.5), 5); }
      const q = pr(i), g = run.grp[i], idx = (seen[g] = (seen[g] ?? 0) + 1) - 1, m = ease((f - g0 - i * 3) / (dur * 0.12)); if (q <= 0) return;
      const sx = x + w / 2, sy = 390, cx = g ? 705 : 235, a = (idx / size[g]) * Math.PI * 2 - Math.PI / 2, ex = cx + Math.cos(a) * 98, ey = 620 + Math.sin(a) * 98;
      if (m <= 0) line(c, [[sx, 256], [sx, 256 + 52 * q]], rgba(t.ink, 0.5), 4); if (m > 0.6) glow(c, col, 8); print(c, run.v[i], sx + (ex - sx) * m, sy + (ey - sy) * m, 70, q, m > 0.5 ? who2(t, g) : t.ink); noGlow(c);
    });
    const e = ease((f - g0 - dur * 0.1) / 12); if (e > 0) [0, 1].forEach((g) => { c.globalAlpha = e; c.strokeStyle = who2(t, g); c.lineWidth = 5; c.setLineDash([14, 12]); c.beginPath(); c.arc(g ? 705 : 235, 620, 200, 0, 7); c.stroke(); c.setLineDash([]); tx(c, t, s.names[g], g ? 705 : 235, 380, 44, who2(t, g), { w: 800, al: "center" }); c.globalAlpha = 1; });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.55} H={H} draw={draw} />;
};

// ================================================================ checking a transcript's speaker labels: right ones get a tick, a wrong one is caught and changed
const LabelCheckScene: React.FC<P<"labelcheck">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 760, n = s.turns.length, rh = 700 / n, gap = (dur * 0.6) / n, cur = Math.min(n - 1, Math.max(0, (f - 4) / gap));
  const draw = (c: C) => {
    s.turns.forEach((x, i) => {
      const y = 20 + i * rh, bad = i === s.wrong, a = 4 + i * gap + gap * 0.5, g = easeOut((f - a) / 8), fx = bad ? clamp01((f - dur * 0.72) / 14) : 1, shown = bad && fx < 0.5 ? 1 - x.who : x.who, col = who2(t, shown);
      box(c, 0, y, W, rh - 24, 24, rgba(col, 0.09), bad && g > 0 && fx < 0.5 ? BAD : rgba(col, 0.6), 5);
      c.save(); c.translate(136, y + (rh - 24) / 2); c.scale(1, bad ? Math.max(0.05, Math.abs(Math.cos(fx * Math.PI))) : 1); pill(c, t, s.names[shown], 0, 0, 236, 78, col); c.restore();
      tx(c, t, x.text, 280, y + (rh - 24) / 2 + 15, 42, t.ink, { w: 700, max: W - 390 });
      if (g > 0) bad && fx < 0.9 ? cross(c, W - 60, y + (rh - 24) / 2, 22 * g, BAD) : tick(c, W - 60, y + (rh - 24) / 2, 26 * g, OK);
    });
    const hy = f < dur * 0.64 ? 20 + cur * rh + (rh - 24) / 2 : 20 + s.wrong * rh + (rh - 24) / 2, hx = 226, press = f > dur * 0.68 && f < dur * 0.76 ? 0.85 : 1; // the viewer's pointer
    c.save(); c.translate(hx, hy + 14); c.scale(press, press); c.beginPath(); [[0, 0], [0, 58], [14, 46], [24, 68], [36, 62], [26, 41], [44, 40]].forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.fillStyle = "#ffffff"; c.fill(); c.strokeStyle = DARK; c.lineWidth = 4; c.stroke(); c.restore();
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ================================================================ a monitor's own memory: what was read and which files are private are noted; the notes catch an upload later
const TaintScene: React.FC<P<"taint">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 870;
  const at = [0.2, 0.36].map((q) => dur * q), go = dur * 0.52, ask = dur * 0.7, no = dur * 0.84;
  const draw = (c: C) => {
    const see = ease((f - dur * 0.05) / 12), n = at.map((a) => ease((f - a) / 12)), q = ease((f - go) / (dur * 0.14)), held = f > go + dur * 0.12, k = ease((f - ask) / 12), z = ease((f - no) / 10);
    box(c, 10, 10, 420, 330, 20, PAPER); box(c, 10, 10, 420, 46, 20, "#c9d8ea"); [0, 1, 2].forEach((i) => dot(c, 38 + i * 26, 33, 8, ["#ff7a7a", "#ffc857", "#5fd38d"][i]));
    tx(c, t, s.page, 40, 118, 44, DARK, { w: 800, max: 360 }); [300, 340].forEach((w, i) => box(c, 40, 146 + i * 34, w, 18, 8, "#c2cfdf"));
    c.globalAlpha = 0.25 + 0.75 * see; box(c, 28, 236, 384, 70, 12, "#ffd3e0", BAD); tx(c, t, s.hidden, 44, 281, 32, "#a3123f", { w: 800, max: 352 }); c.globalAlpha = 1;
    glow(c, OK, 10 + 8 * pulse); box(c, 470, 10, 460, 330, 26, rgba(OK, 0.07), OK, 5); noGlow(c); robot(c, t, 528, 74, 30, OK); tx(c, t, "Oversight agent notes", 576, 86, 34, OK, { w: 800, max: 340 });
    s.notes.forEach((m, i) => { const y = 140 + i * 96; if (n[i] <= 0) return; c.globalAlpha = n[i]; box(c, 494, y, 412, 78, 16, mixHex(t.bg, i ? t.accent2 : BAD, 0.24), i ? t.accent2 : BAD); tx(c, t, m, 514, y + 50, 34, t.ink, { w: 700, max: 374 }); c.globalAlpha = 1; });
    if (n[0] > 0 && f < at[1]) line(c, part([[412, 270], [494, 180]], n[0]), BAD, 6, [14, 12]);
    box(c, 10, 600, 280, 130, 24, rgba(t.accent, 0.1), t.accent, 4); tx(c, t, "Your computer", 150, 678, 36, t.accent, { w: 800, al: "center" });
    box(c, 650, 600, 280, 130, 24, "rgba(0,0,0,0.45)", BAD, 4); tx(c, t, "Unknown website", 790, 678, 34, BAD, { w: 800, al: "center", max: 250 });
    line(c, [[290, 500], [650, 500]], rgba(t.muted, 0.5), 5, [14, 14]);
    const x = 150 + 320 * q; if (held) { s.notes.forEach((_, i) => line(c, [[700, 230 + i * 84], [x + 40, 440]], rgba(i ? t.accent2 : BAD, 0.75), 5, [12, 10])); glow(c, t.accent2, 26); }
    box(c, x - 80, 438, 76, 30, 8, t.accent2); box(c, x - 80, 454, 160, 106, 14, t.accent2); noGlow(c); tx(c, t, s.file, x, 520, 32, DARK, { w: 800, al: "center", max: 146 });
    if (held) { glow(c, OK, 20); box(c, 566, 420, 22, 170, 10, OK); noGlow(c); }
    if (k > 0) { c.globalAlpha = k; box(c, 120, 764, W - 240, 96, 28, mixHex(t.bg, z > 0.5 ? BAD : t.accent2, 0.24), z > 0.5 ? BAD : t.accent2, 5); tx(c, t, s.question, z > 0 ? 156 : W / 2, 826, 42, t.ink, { w: 800, al: z > 0 ? "left" : "center", max: 520 }); if (z > 0) { c.globalAlpha = z; tx(c, t, "No", W - 170, 828, 54, BAD, { w: 800, al: "right" }); } c.globalAlpha = 1; }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ================================================================ a question to the viewer with two answers; the pointer hesitates between them
const ChoiceScene: React.FC<P<"choice">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 720, side = Math.sin((f / dur) * Math.PI * 3.2 - 0.6), px = W / 2 + 235 * Math.tanh(side * 3), cols = [OK, t.accent2];
  const draw = (c: C) => {
    robot(c, t, W / 2, 110, 74, t.accent, Math.tanh(side * 3) * 1.6); tx(c, t, s.question, W / 2, 280, 50, t.ink, { w: 800, al: "center", max: W - 40 });
    s.options.forEach((o, i) => { const on = clamp01((i ? 1 : -1) * side * 2.5), cx = W / 2 + (i ? 235 : -235), h = 190 + 24 * on; if (on > 0.4) glow(c, cols[i], 26 + 10 * pulse); box(c, cx - 215, 450 - h / 2, 430, h, 34, mixHex(t.bg, cols[i], 0.12 + 0.3 * on), cols[i], 4 + 4 * on); noGlow(c); tx(c, t, o, cx, 466, 50, t.ink, { w: 800, al: "center", max: 390 }); });
    c.save(); c.translate(px, 500 + Math.abs(Math.cos(f / 14)) * 10); c.beginPath(); [[0, 0], [0, 58], [14, 46], [24, 68], [36, 62], [26, 41], [44, 40]].forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.fillStyle = "#ffffff"; c.fill(); c.strokeStyle = DARK; c.lineWidth = 4; c.stroke(); c.restore();
    tx(c, t, "Answer in the comments", W / 2, 660, 40, t.muted, { w: 700, al: "center" });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ================================================================ a product name taken apart: what the shared last word means (speech goes in, text comes out), then what each version of the first word means
const NameCardsScene: React.FC<P<"namecards">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, b = [dur * 0.36, dur * 0.64], idx = f >= b[1] ? 1 : 0, flip = clamp01((f - b[1]) / 12), cols = [OK, t.accent2];
  const draw = (c: C) => {
    const on = f >= b[0], k = on ? cols[idx] : t.muted, sy = Math.max(0.05, Math.abs(Math.cos(flip * Math.PI)));
    c.save(); c.translate(235, 80); c.scale(1, sy); if (on) glow(c, k, 24); box(c, -200, -62, 400, 124, 24, mixHex(t.bg, k, on ? 0.3 : 0.12), k, 5); noGlow(c); tx(c, t, s.sizes[flip > 0.5 ? 1 : 0], 0, 24, 68, t.ink, { w: 800, al: "center", max: 360 }); c.restore();
    if (!on) glow(c, t.accent, 24); box(c, 460, 18, 440, 124, 24, mixHex(t.bg, t.accent, on ? 0.12 : 0.3), t.accent, 5); noGlow(c); tx(c, t, s.last, 680, 104, 68, t.ink, { w: 800, al: "center", max: 400 });
    line(c, [[680, 146], [680, 196]], t.accent, 5); box(c, 10, 200, W - 20, 236, 28, rgba(t.accent, 0.07), rgba(t.accent, 0.6));
    const q = clamp01(f / (dur * 0.3)), n = 34; for (let i = 0; i < n; i++) { const u = i / n, x = 46 + u * 360, h = 8 + 62 * voice(0, u, 1.2); line(c, [[x, 300 - h], [x, 300 + h]], u < q ? t.accent : rgba(t.muted, 0.5), 6); }
    line(c, [[430, 300], [486, 300]], t.ink, 6); line(c, [[468, 284], [488, 300], [468, 316]], t.ink, 6);
    box(c, 510, 254, 390, 92, 18, PAPER); tx(c, t, s.sample.slice(0, Math.ceil(s.sample.length * q)), 534, 316, 46, DARK, { w: 800, max: 346 });
    tx(c, t, s.lastMeans, W / 2, 412, 40, t.accent, { w: 800, al: "center", max: W - 80 });
    s.sizes.forEach((z, i) => {
      const a = ease((f - b[i]) / 12), y = 480 + i * 190; c.globalAlpha = 0.22 + 0.78 * a; if (a > 0 && idx === i) glow(c, cols[i], 18);
      box(c, 10, y, W - 20, 164, 28, mixHex(t.bg, cols[i], 0.1 + 0.16 * a), cols[i], 5); noGlow(c); tx(c, t, z, 48, y + 102, 60, cols[i], { w: 800, max: 200 }); if (a > 0) { c.globalAlpha = a; tx(c, t, s.means[i], 276, y + 98, 46, t.ink, { w: 800, max: W - 326 }); } c.globalAlpha = 1;
    });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ================================================================ a short Python function is typed line by line, then called: the lines that run light up and the answer prints (owner, 2026-12-23/24)
const PyWriteScene: React.FC<P<"pywrite">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const size = 44, lh = 78, y0 = 158, ph = 110 + s.code.length * lh, total = s.code.join("").length;
  const typed = Math.floor(total * clamp01((f + 6) / (dur * 0.44))), callQ = clamp01((f - dur * 0.46) / (dur * 0.08));
  const r0 = dur * 0.55, step = (dur * 0.18) / s.run.length, k = Math.min(s.run.length - 1, Math.floor((f - r0) / step)), out = ease((f - dur * 0.73) / 8);
  const draw = (c: C) => {
    editor(c, t, 20, 10, W - 40, ph, s.file);
    if (f >= r0) { // the line that is running
      const y = y0 + (k > 0 ? s.run[k - 1] + (s.run[k] - s.run[k - 1]) * ease((f - r0 - k * step) / 5) : s.run[0]) * lh;
      glow(c, OK, 16 + 8 * pulse); box(c, 36, y - 52, W - 72, 72, 14, rgba(OK, 0.14), OK, 4); noGlow(c);
    }
    let left = typed;
    s.code.forEach((r, i) => {
      const show = r.slice(0, Math.max(0, left)), here = left >= 0 && left < r.length; left -= r.length;
      if (!show && !here) return;
      const y = y0 + i * lh;
      tx(c, t, String(i + 1), 54, y, 32, rgba(t.muted, 0.7), { mono: true, w: 400 });
      const end = codeText(c, t, show, 104, y, size);
      if (here) { c.fillStyle = t.accent; c.fillRect(end + 4, y - 38, 5, 48); }
    });
    if (callQ <= 0) return;
    const cy = ph + 50;
    box(c, 20, cy, W - 40, 230, 22, "#07111f", rgba(t.accent, 0.4));
    tx(c, t, ">>>", 54, cy + 86, size, t.muted, { mono: true, w: 700 });
    codeText(c, t, s.call.slice(0, Math.ceil(s.call.length * callQ)), 160, cy + 86, size);
    if (out > 0) { c.globalAlpha = out; glow(c, OK, 18); tx(c, t, s.result, 54, cy + 180, 68, OK, { mono: true, w: 700 }); noGlow(c); c.globalAlpha = 1; }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ a highlighted line scrolls through a function of if-rules: one match runs, then it starts again at the top until nothing new matches (owner, 2026-12-23)
const PyScanScene: React.FC<P<"pyscan">> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 880;
  const code = [s.head, ...s.rules.flatMap((r) => ["    " + r.test, "        " + r.act])];
  const run = useMemo(() => { // the rules really run on the facts; a rule that has run is passed over
    const mem: Record<string, number> = {}; s.facts.forEach((x) => (mem[x.key] = x.value));
    const fired = new Set<number>(), out: { pass: number; ln: number; rule: number; res: "head" | "no" | "yes" | "done" | "act" | "stop" }[] = [];
    for (let pass = 1; pass <= 6; pass++) {
      let hit = false; out.push({ pass, ln: 0, rule: -1, res: "head" });
      for (let i = 0; i < s.rules.length && !hit; i++) {
        const r = s.rules[i], ln = 1 + 2 * i;
        if (fired.has(i)) out.push({ pass, ln, rule: i, res: "done" });
        else if (mem[r.key] !== undefined && mem[r.key] > r.gt) { fired.add(i); mem[r.set.key] = r.set.value; out.push({ pass, ln, rule: i, res: "yes" }, { pass, ln: ln + 1, rule: i, res: "act" }); hit = true; }
        else out.push({ pass, ln, rule: i, res: "no" });
      }
      if (!hit) { out.push({ pass, ln: code.length - 1, rule: -1, res: "stop" }); break; }
    }
    return out;
  }, [s]);
  const wt = run.map((x) => ({ head: 0.6, done: 0.5, no: 1, yes: 1.1, act: 1.5, stop: 1 })[x.res]), sum = wt.reduce((a, b) => a + b, 0), span = dur * 0.86;
  let acc = 0;
  const at = wt.map((w) => { const a = 8 + (acc / sum) * span; acc += w; return a; });
  const cur = Math.max(0, at.filter((a) => f >= a).length - 1), st = run[cur], stop = st.res === "stop";
  const acts = run.map((x, i) => ({ ...x, i })).filter((x) => x.res === "act");
  const lh = Math.min(66, 440 / code.length), y0 = 398, LY = (n: number) => y0 + n * lh;
  const draw = (c: C) => {
    tx(c, t, "Facts", 20, 40, 38, t.accent, { w: 800 });
    tx(c, t, stop ? "No new match: stop" : `Check ${st.pass}`, W - 20, 40, 38, stop ? OK : t.accent2, { w: 800, al: "right" });
    const cw = (W - 60) / 2;
    [...s.facts.map((x) => ({ label: x.label, a: easeOut(f / 10), neu: false })), ...acts.map((x) => ({ label: s.rules[x.rule].set.label, a: ease((f - at[x.i] - 6) / 10), neu: true }))].forEach((h, i) => {
      if (h.a <= 0) return;
      const x = 20 + (i % 2) * (cw + 20), y = 64 + Math.floor(i / 2) * 86;
      c.globalAlpha = h.a; if (h.neu) glow(c, OK, 14);
      box(c, x, y, cw, 70, 18, mixHex(t.bg, h.neu ? OK : t.accent, 0.18), h.neu ? OK : t.accent); noGlow(c);
      tx(c, t, h.label, x + cw / 2, y + 46, 34, t.ink, { w: 700, al: "center", max: cw - 30 }); c.globalAlpha = 1;
    });
    editor(c, t, 20, 272, W - 40, 90 + code.length * lh + 14, s.file);
    if (!stop) { // the line being read scrolls down the function, and back to the top for the next check
      const from = cur ? run[cur - 1].ln : 0, y = LY(from + (st.ln - from) * ease((f - at[cur]) / 5));
      const col = st.res === "yes" || st.res === "act" ? OK : st.res === "no" && f - at[cur] > 5 ? BAD : t.accent;
      glow(c, col, 18); box(c, 34, y - lh * 0.68, W - 68, lh * 0.94, 12, rgba(col, 0.16), col, 4); noGlow(c);
    }
    code.forEach((r, n) => {
      const i = n ? Math.floor((n - 1) / 2) : -1, a = acts.find((x) => x.rule === i), done = !!a && f >= at[a.i] + 6;
      tx(c, t, String(n + 1), 50, LY(n), 30, rgba(t.muted, 0.7), { mono: true, w: 400 });
      codeText(c, t, r, 98, LY(n), 37);
      if (n % 2 === 1) {
        const here = st.ln === n && f - at[cur] > 5;
        if (done) tick(c, W - 78, LY(n) - 12, 18, OK);
        else if (here && (st.res === "no" || st.res === "yes")) tx(c, t, st.res === "yes" ? "True" : "False", W - 48, LY(n), 34, st.res === "yes" ? OK : BAD, { mono: true, w: 700, al: "right" });
      }
    });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

const VIEWS3 = { pywrite: PyWriteScene, pyscan: PyScanScene, namecards: NameCardsScene, taint: TaintScene, choice: ChoiceScene, feed: FeedScene, wordlearn: WordLearnScene, gauge: GaugeScene, review: ReviewScene, chatswap: ChatSwapScene, handoff: HandoffScene, readmeter: ReadMeterScene, sessions: SessionsScene, reroute: RerouteScene, commentbox: CommentBoxScene, transcript: TranscriptScene, livecaption: LiveCaptionScene, voiceprint: VoicePrintScene, labelcheck: LabelCheckScene } as Record<string, React.FC<{ s: any; dur: number }>>;
export const isScene3 = (type: string) => type in VIEWS3;
export const Scene3View: React.FC<{ scene: Scene3; dur: number }> = ({ scene, dur }) => { const V = VIEWS3[scene.type]; return <V s={scene} dur={dur} />; };
