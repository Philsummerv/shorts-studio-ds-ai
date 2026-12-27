// Scenes built for the 2026-12-25 set: `augment` (changed copies of training examples), `ocr` (lines of a page sent to specialist
// readers), `hardneg` (a camera's false alarms collected) and `detect` (an A I detector's training pairs and wrongly flagged texts).
// Same rules as scenes3.tsx: seeded, and every text comes from the settings (the defaults are the made-up examples of that set).
import React from "react";
import { useCurrentFrame } from "remotion";
import { ease, easeOut, rand, useBeatPulse, useT } from "./ctx";
import { W, dot, glow, noGlow, rgba } from "./sims";
import { BAD, C, OK, Shell, box, line, tx } from "./scenes2";
import { lab, mixHex, seg } from "./scenes4";
import type { Theme } from "./themes";

type Base = { labels?: string[]; texts?: string[]; caption?: string };
export type Scene6 =
  | ({ type: "augment"; mode: "open" | "photo" | "learned" | "gap" | "copies" | "flip" | "fit" | "scan" } & Base)
  | ({ type: "ocr"; mode: "open" | "speed" | "damage" | "route" } & Base)
  | ({ type: "hardneg"; mode: "open" | "alerts" | "mine" | "review" | "boundary" | "rounds" } & Base)
  | ({ type: "detect"; mode: "open" | "mirror" | "mine" } & Base)
  | ({ type: "merge"; mode: "deltas" } & Base)
  | ({ type: "quant"; mode: "marks" | "ternary" } & Base);
type P = { s: Scene6; dur: number };
const DARK = "#12233d", PAPER = "#eef4fb", SANS = '"Segoe UI", Arial, sans-serif';
const txs = (s: Scene6, d: string[]) => d.map((x, i) => s.texts?.[i] || x);
const tag = (c: C, t: Theme, str: string, cx: number, cy: number, w: number, col: string, size = 30) => { box(c, cx - w / 2, cy - 25, w, 50, 25, mixHex(t.bg, col, 0.28), col, 3); tx(c, t, str, cx, cy + size * 0.36, size, t.ink, { w: 800, al: "center", max: w - 24 }); };
const card = (c: C, t: Theme, str: string, x: number, y: number, w: number, h: number, edge = "#ffffff", size = 34) => { box(c, x, y, w, h, 16, PAPER, edge, 4); tx(c, t, str, x + w / 2, y + h / 2 + size * 0.36, size, DARK, { w: 700, al: "center", max: w - 26 }); };
const tick = (c: C, x: number, y: number, r: number, col = OK) => line(c, [[x - r, y], [x - r / 3, y + r * 0.7], [x + r, y - r * 0.7]], col, Math.max(4, r / 2.6));
const cross = (c: C, x: number, y: number, r: number, col = BAD) => { line(c, [[x - r, y - r], [x + r, y + r]], col, Math.max(4, r / 2.6)); line(c, [[x + r, y - r], [x - r, y + r]], col, Math.max(4, r / 2.6)); };
const arrow = (c: C, x0: number, y0: number, x1: number, y1: number, col: string, lw = 5) => {
  const a = Math.atan2(y1 - y0, x1 - x0); line(c, [[x0, y0], [x1, y1]], col, lw);
  line(c, [[x1 - 16 * Math.cos(a - 0.5), y1 - 16 * Math.sin(a - 0.5)], [x1, y1], [x1 - 16 * Math.cos(a + 0.5), y1 - 16 * Math.sin(a + 0.5)]], col, lw);
};

// ================================================================ three training reviews, the words the model has seen, and a new review with two words it never saw
const AugGap: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const L = lab(s, ["Training reviews", "Words the model has seen", "New review", "Praise or complaint?", "Praise", "Complaint", "never seen"]);
  const T = txs(s, ["The food was great", "The food was cold", "The service was slow", "food great cold service slow", "The meal was superb", "meal superb"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), seen = T[3].split(" "), nw = T[4].split(" "), unk = T[5].split(" ");
    tx(c, t, L[0], W / 2, 46, 38, t.accent, { w: 800, al: "center" });
    [0, 1, 2].forEach((i) => { c.globalAlpha = a(0.03 + i * 0.05); card(c, t, T[i], 20 + i * 305, 70, 290, 90, "#ffffff", 30); tag(c, t, i ? L[5] : L[4], 165 + i * 305, 196, 220, i ? BAD : OK, 28); });
    c.globalAlpha = a(0.22); tx(c, t, L[1], W / 2, 290, 36, t.ink, { w: 800, al: "center" });
    const cw = Math.min(170, (W - 40) / seen.length - 12);
    seen.forEach((w, i) => { c.globalAlpha = a(0.25 + i * 0.03); tag(c, t, w, W / 2 + (i - (seen.length - 1) / 2) * (cw + 12), 346, cw, t.accent, 30); });
    c.globalAlpha = a(0.44); tx(c, t, L[2], W / 2, 462, 38, t.accent2, { w: 800, al: "center" }); box(c, 30, 484, W - 60, 130, 20, PAPER, "#ffffff", 4);
    nw.forEach((w, i) => {
      const x = W / 2 + (i - (nw.length - 1) / 2) * 215, bad = unk.includes(w), g = bad ? seg(f, dur, 0.56 + unk.indexOf(w) * 0.07, 0.6 + unk.indexOf(w) * 0.07) : 0;
      c.globalAlpha = a(0.44); tx(c, t, w, x, 566, 50, DARK, { w: 800, al: "center", max: 200 });
      if (g > 0) { c.globalAlpha = g; glow(c, BAD, 8 + 10 * pulse); box(c, x - 100, 502, 200, 94, 16, "rgba(0,0,0,0)", BAD, 6); noGlow(c); tx(c, t, L[6], x, 660, 32, BAD, { w: 800, al: "center", max: 210 }); }
    });
    c.globalAlpha = a(0.78); tx(c, t, L[3], W / 2 - 60, 790, 46, t.ink, { w: 800, al: "center", max: W - 240 }); glow(c, BAD, 10 + 12 * pulse); tx(c, t, "?", W - 110, 806, 110, BAD, { w: 800, al: "center" }); noGlow(c); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.55} H={H} draw={draw} />;
};

// ================================================================ one review becomes changed copies: a synonym swapped, and translated out and back; each keeps the label
const AugCopies: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const L = lab(s, ["Swap a word for a synonym", "Translate it and translate it back", "Every copy keeps the original label", "Data augmentation", "Praise", "Original", "Copy"]);
  const T = txs(s, ["The food was great", "The food was superb", "La comida estuvo genial", "The food was excellent"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06));
    c.globalAlpha = a(0.02); tx(c, t, L[0], 30, 52, 38, t.accent, { w: 800, max: W - 60 }); card(c, t, T[0], 30, 78, 390, 96); tx(c, t, L[5], 225, 212, 28, t.muted, { w: 700, al: "center" });
    c.globalAlpha = a(0.14); arrow(c, 436, 126, 504, 126, t.ink); card(c, t, T[1], 520, 78, 390, 96, t.accent); tx(c, t, L[6], 715, 212, 28, t.accent, { w: 700, al: "center" });
    c.globalAlpha = a(0.24); tag(c, t, L[4], 225, 262, 200, OK); tag(c, t, L[4], 715, 262, 200, OK);
    c.globalAlpha = a(0.38); tx(c, t, L[1], 30, 372, 38, t.accent2, { w: 800, max: W - 60 }); card(c, t, T[0], 20, 398, 280, 96, "#ffffff", 28);
    c.globalAlpha = a(0.46); arrow(c, 304, 446, 326, 446, t.ink, 4); card(c, t, T[2], 330, 398, 280, 96, t.muted, 26);
    c.globalAlpha = a(0.54); arrow(c, 614, 446, 636, 446, t.ink, 4); card(c, t, T[3], 640, 398, 280, 96, t.accent2, 28);
    c.globalAlpha = a(0.62); tag(c, t, L[4], 160, 546, 200, OK); tag(c, t, L[4], 780, 546, 200, OK);
    c.globalAlpha = a(0.72); tx(c, t, L[2], W / 2, 676, 40, t.ink, { w: 800, al: "center", max: W - 60 });
    c.globalAlpha = a(0.84); glow(c, t.accent2, 10 + 12 * pulse); tx(c, t, L[3], W / 2, 790, 68, t.accent2, { w: 800, al: "center", max: W - 60 }); noGlow(c); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ deleting one word flips the meaning while the label stays, so the label is now wrong; a synonym swap keeps it right
const AugFlip: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 830;
  const L = lab(s, ["Delete one word", "Label: Complaint", "It now reads as praise: wrong label", "Swap a synonym instead", "Still a complaint: label is right"]);
  const T = txs(s, ["The food was not good", "not", "The meal was not good"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), ws = T[0].split(" "), k = ws.indexOf(T[1]), cut = seg(f, dur, 0.22, 0.3), m = ease(seg(f, dur, 0.3, 0.4)), sp = 150;
    tx(c, t, L[0], W / 2, 50, 40, t.accent, { w: 800, al: "center" }); box(c, 40, 76, W - 80, 130, 20, PAPER, m >= 1 ? BAD : "#ffffff", 5);
    ws.forEach((w, i) => {
      const x5 = W / 2 + (i - (ws.length - 1) / 2) * sp, j = i > k ? i - 1 : i, x4 = W / 2 + (j - (ws.length - 2) / 2) * sp, x = i === k ? x5 : x5 + (x4 - x5) * m;
      c.globalAlpha = i === k ? 1 - m : 1; tx(c, t, w, x, 158, 50, i === k ? BAD : DARK, { w: 800, al: "center", max: sp - 10 });
      if (i === k && cut > 0) line(c, [[x - 50, 142], [x - 50 + 100 * cut, 142]], BAD, 7);
    });
    c.globalAlpha = 1; tag(c, t, L[1], W / 2 - 40, 262, 360, m >= 1 ? BAD : OK, 32); if (m >= 1) cross(c, W / 2 + 190, 262, 18); else tick(c, W / 2 + 190, 262, 18);
    c.globalAlpha = a(0.44); glow(c, BAD, 6 + 8 * pulse); tx(c, t, L[2], W / 2, 360, 40, BAD, { w: 800, al: "center", max: W - 50 }); noGlow(c);
    c.globalAlpha = a(0.62); line(c, [[60, 430], [W - 60, 430]], rgba(t.muted, 0.5), 3); tx(c, t, L[3], W / 2, 500, 40, t.accent2, { w: 800, al: "center" }); card(c, t, T[2], 40, 526, W - 80, 130, "#ffffff", 50);
    c.globalAlpha = a(0.74); tag(c, t, L[1], W / 2 - 40, 712, 360, OK, 32); tick(c, W / 2 + 190, 712, 18);
    c.globalAlpha = a(0.84); tx(c, t, L[4], W / 2, 796, 38, OK, { w: 800, al: "center", max: W - 50 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ one label tied to many wordings; below, a model trained on the originals only against one trained with the copies
const AugFit: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 870;
  const L = lab(s, ["Praise", "Same label, many wordings", "Originals only", "With the copies", "", "Overfitting", "", "", "Training time", "Error", "on training reviews", "on new reviews"]);
  const T = txs(s, ["The food was great", "The meal was great", "The food was superb", "The food was so great", "The food was excellent", "The meal was superb"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), pos = [[20, 150], [325, 150], [630, 150], [172, 250], [478, 250]];
    pos.forEach(([x, y], i) => { const g = a(0.08 + i * 0.07); if (g <= 0) return; c.globalAlpha = g * 0.7; line(c, [[W / 2, 78], [x + 145, y]], OK, 3); c.globalAlpha = g; card(c, t, T[i], x, y, 290, 76, i ? t.accent : "#ffffff", 28); });
    c.globalAlpha = 1; glow(c, OK, 8 + 8 * pulse); tag(c, t, L[0], W / 2, 54, 240, OK, 36); noGlow(c);
    c.globalAlpha = a(0.46); tx(c, t, L[1], W / 2, 384, 38, t.ink, { w: 800, al: "center", max: W - 60 });
    [0, 1].forEach((k) => {
      const x = 20 + k * 460, col = k ? OK : BAD, g = a(0.54 + k * 0.04); if (g <= 0) return;
      const u = ease(seg(f, dur, 0.6 + k * 0.14, 0.74 + k * 0.14)), px = x + 50, py = 500, pw = 360, ph = 230, n = 40;
      c.globalAlpha = g; box(c, x, 420, 440, 430, 24, mixHex(t.bg, col, 0.1), col, 4); tx(c, t, L[2 + k], x + 220, 470, 38, col, { w: 800, al: "center", max: 410 });
      line(c, [[px, py], [px, py + ph], [px + pw, py + ph]], rgba(t.ink, 0.7), 4); tx(c, t, L[8], px + pw / 2, py + ph + 36, 24, t.muted, { w: 700, al: "center", max: pw });
      c.save(); c.translate(x + 26, py + ph / 2); c.rotate(-Math.PI / 2); tx(c, t, L[9], 0, 0, 24, t.muted, { w: 700, al: "center", max: ph }); c.restore();
      // error on the training reviews keeps falling; on new reviews it turns up again without the copies (the usual overfitting curve), and keeps falling with them
      const tr = (v: number) => 0.9 * Math.exp(-3.2 * v) + 0.05, nw = (v: number) => (k ? 0.9 * Math.exp(-2.6 * v) + 0.14 : 0.62 * Math.exp(-5 * v) + 0.3 + 0.5 * v * v);
      [tr, nw].forEach((fn, q) => { const pts: number[][] = []; for (let i = 0; i <= n * u; i++) pts.push([px + (i / n) * pw, py + ph - Math.min(1, fn(i / n)) * ph]); if (pts.length > 1) line(c, pts, q ? t.accent2 : t.accent, 6); });
      tx(c, t, L[10], x + 30, 806, 24, t.accent, { w: 800, max: 190 }); tx(c, t, L[11], x + 410, 806, 24, t.accent2, { w: 800, al: "right", max: 190 });
      if (!k && u >= 1) { c.globalAlpha = a(0.76); glow(c, BAD, 6 + 8 * pulse); tx(c, t, L[5], px + pw - 6, py + 40, 38, BAD, { w: 800, al: "right", max: 300 }); noGlow(c); }
      if (k && u >= 1) { c.globalAlpha = a(0.9); tick(c, px + pw - 30, py + 40, 20); }
    });
    c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

/** a small scan of two text lines, clean or with ruled lines, noise, or blur and tilt */
const scan = (c: C, x: number, y: number, w: number, h: number, lines: string[], fx: number, seed: number) => {
  c.save(); c.translate(x + w / 2, y + h / 2); if (fx === 3) c.rotate(-0.05); c.translate(-w / 2, -h / 2);
  box(c, 0, 0, w, h, 10, fx ? "#e4e6dc" : "#ffffff", "#c9d3df", 3);
  if (fx === 3) c.filter = "blur(1.7px)";
  c.fillStyle = "#101820"; c.textAlign = "left"; c.font = `700 ${Math.round(h * 0.17)}px Consolas, "Courier New", monospace`;
  lines.forEach((s, i) => c.fillText(s, w * 0.08, h * (0.4 + i * 0.32), w * 0.84)); c.filter = "none";
  if (fx === 1) for (let i = 1; i < 6; i++) line(c, [[4, (h * i) / 6 + 6], [w - 4, (h * i) / 6 + 6]], "rgba(40,60,120,0.55)", 3);
  if (fx === 2) { const r = rand(seed); for (let i = 0; i < 520; i++) { c.fillStyle = `rgba(20,20,20,${0.25 + r() * 0.5})`; c.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3); } }
  if (fx === 3) { c.fillStyle = "rgba(90,80,60,0.22)"; c.beginPath(); c.ellipse(w * 0.62, h * 0.45, w * 0.3, h * 0.3, 0.4, 0, Math.PI * 2); c.fill(); }
  c.restore();
};
// ================================================================ software draws text whose answer is known, then scan damage is added to copies of it on purpose
const AugScan: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const L = lab(s, ["Text drawn by software", "The right answer is known", "Damage added on purpose", "+ ruled lines", "+ noise", "+ blur and tilt", "Same answer, harder to read", "Data augmentation"]);
  const T = txs(s, ["Total due 3786.85", "Date 14 March"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06));
    c.globalAlpha = a(0.02); tx(c, t, L[0], 250, 48, 36, t.accent, { w: 800, al: "center", max: 460 }); scan(c, 40, 70, 420, 220, T, 0, 1);
    c.globalAlpha = a(0.14); tick(c, 520, 150, 20); tx(c, t, L[1], 560, 164, 34, OK, { w: 800, max: 360 });
    c.globalAlpha = a(0.28); tx(c, t, L[2], W / 2, 372, 40, t.accent2, { w: 800, al: "center", max: W - 60 }); [0, 1, 2].forEach((i) => arrow(c, 250, 300, 165 + i * 305, 400, rgba(t.ink, 0.6), 4));
    [0, 1, 2].forEach((i) => { c.globalAlpha = a(0.36 + i * 0.12); scan(c, 25 + i * 305, 415, 280, 170, T, i + 1, 40 + i); tx(c, t, L[3 + i], 165 + i * 305, 632, 32, t.ink, { w: 800, al: "center", max: 290 }); });
    c.globalAlpha = a(0.74); tx(c, t, L[6], W / 2, 716, 38, t.ink, { w: 800, al: "center", max: W - 60 });
    c.globalAlpha = a(0.85); glow(c, t.accent2, 10 + 12 * pulse); tx(c, t, L[7], W / 2, 810, 66, t.accent2, { w: 800, al: "center", max: W - 60 }); noGlow(c); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ a page: each line of text is found, then a router sends each line to one of four specialist readers
const OcrRoute: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 800;
  const L = lab(s, ["1. Find each line of text", "2. Send each line to a reader", "Router", "Printed Latin letters", "Handwriting", "Chinese, Japanese, Korean", "Other languages"]);
  const T = txs(s, ["Total due 3786.85", "call ana back monday", "合計金額", "Спасибо за покупку"]);
  const FONT = [`700 27px Consolas, monospace`, `italic 600 25px "Segoe Script", "Brush Script MT", cursive`, `700 32px "Yu Gothic", "Microsoft YaHei", sans-serif`, `700 26px ${SANS}`];
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), ly = (i: number) => 150 + i * 130, ry = (i: number) => 120 + i * 150, R = [485, 372];
    tx(c, t, L[0], 30, 50, 34, t.accent, { w: 800, max: 430 }); box(c, 30, 76, 340, 590, 14, PAPER, "#ffffff", 4);
    T.forEach((str, i) => { c.fillStyle = DARK; c.textAlign = "left"; c.font = FONT[i]; c.fillText(str, 52, ly(i) + 10, 296); const g = a(0.07 + i * 0.06); if (g > 0) { c.globalAlpha = g; box(c, 42, ly(i) - 32, 316, 62, 8, "rgba(0,0,0,0)", t.accent, 4); c.globalAlpha = 1; } });
    c.globalAlpha = a(0.32); tx(c, t, L[1], W - 30, 50, 34, t.accent2, { w: 800, al: "right", max: 460 });
    T.forEach((_, i) => { line(c, [[370, ly(i)], R], rgba(t.muted, 0.45), 3); line(c, [R, [640, ry(i)]], rgba(t.muted, 0.45), 3); });
    glow(c, t.accent2, 8 + 8 * pulse); dot(c, R[0], R[1], 62, mixHex(t.bg, t.accent2, 0.4)); noGlow(c); tx(c, t, L[2], R[0], R[1] + 11, 30, t.ink, { w: 800, al: "center", max: 110 });
    T.forEach((_, i) => {
      const u = seg(f, dur, 0.42 + i * 0.12, 0.53 + i * 0.12), done = u >= 1;
      if (done) glow(c, OK, 8 + 6 * pulse); box(c, 640, ry(i) - 52, 280, 104, 18, mixHex(t.bg, done ? OK : t.accent, 0.16), done ? OK : t.accent, 4); noGlow(c);
      tx(c, t, L[3 + i], 780, ry(i) + 11, 30, t.ink, { w: 800, al: "center", max: 256 });
      if (u > 0 && u < 1) { const h = u < 0.5 ? u * 2 : (u - 0.5) * 2, A = u < 0.5 ? [370, ly(i)] : R, B = u < 0.5 ? R : [640, ry(i)]; box(c, A[0] + (B[0] - A[0]) * h - 34, A[1] + (B[1] - A[1]) * h - 11, 68, 22, 5, PAPER, t.accent, 3); }
    });
    c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

/** a small camera photo; the shapes are person-free scenes, two of which look a little like a person */
const mini = (c: C, shape: string, x: number, y: number, w: number, h: number) => {
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, 12); c.clip(); const R = (px: number, py: number, pw: number, ph: number, col: string) => { c.fillStyle = col; c.fillRect(x + px * w, y + py * h, pw * w, ph * h); };
  const E = (px: number, py: number, rx: number, ry: number, col: string) => { c.fillStyle = col; c.beginPath(); c.ellipse(x + px * w, y + py * h, rx * w, ry * h, 0, 0, Math.PI * 2); c.fill(); };
  if (shape === "drive") { R(0, 0, 1, 0.5, "#9cc3ea"); R(0, 0.5, 1, 0.5, "#8b9099"); R(0.3, 0.16, 0.4, 0.34, "#e8e2d2"); R(0.36, 0.26, 0.28, 0.24, "#b9b2a0"); c.fillStyle = "#70757e"; c.beginPath(); c.moveTo(x + w * 0.36, y + h * 0.5); c.lineTo(x + w * 0.64, y + h * 0.5); c.lineTo(x + w * 0.9, y + h); c.lineTo(x + w * 0.1, y + h); c.fill(); }
  else if (shape === "garden") { R(0, 0, 1, 0.55, "#9cc3ea"); R(0, 0.55, 1, 0.45, "#5fa35c"); for (let i = 0; i < 8; i++) R(0.03 + i * 0.125, 0.36, 0.07, 0.3, "#c9a46c"); R(0, 0.44, 1, 0.04, "#b08a55"); E(0.2, 0.74, 0.13, 0.14, "#3d7f3f"); E(0.8, 0.8, 0.16, 0.16, "#3d7f3f"); }
  else { R(0, 0, 1, 0.78, "#e9dcc4"); R(0, 0.78, 1, 0.22, "#a57f5a"); R(0, 0.76, 1, 0.03, "#fff8ea");
    if (shape === "wall") { R(0.36, 0.2, 0.28, 0.3, "#fff8ea"); R(0.39, 0.24, 0.22, 0.22, "#8fb6d9"); }
    if (shape === "coat") { R(0.06, 0.1, 0.3, 0.68, "#7a5a3c"); dot(c, x + w * 0.31, y + h * 0.46, 4, "#e9c46a"); R(0.56, 0.14, 0.22, 0.03, "#5a4632"); E(0.67, 0.24, 0.06, 0.07, "#2f3b55"); c.fillStyle = "#2f3b55"; c.beginPath(); c.moveTo(x + w * 0.56, y + h * 0.3); c.lineTo(x + w * 0.78, y + h * 0.3); c.lineTo(x + w * 0.82, y + h * 0.76); c.lineTo(x + w * 0.52, y + h * 0.76); c.fill(); }
    if (shape === "shadow") { E(0.56, 0.24, 0.08, 0.11, "rgba(40,36,30,0.5)"); c.fillStyle = "rgba(40,36,30,0.5)"; c.beginPath(); c.moveTo(x + w * 0.46, y + h * 0.38); c.lineTo(x + w * 0.66, y + h * 0.38); c.lineTo(x + w * 0.78, y + h * 0.9); c.lineTo(x + w * 0.4, y + h * 0.9); c.fill(); }
    if (shape === "person") { E(0.6, 0.36, 0.07, 0.1, "#d9a57c"); R(0.52, 0.46, 0.17, 0.3, "#b0413e"); R(0.3, 0.4, 0.3, 0.38, "#3f6b4f"); R(0.28, 0.36, 0.34, 0.05, "#2f523c"); } }
  c.restore();
};
/** a sheet of writing with a title and a few lines */
const sheet = (c: C, t: Theme, title: string, x: number, y: number, w: number, h: number, seed: number) => {
  box(c, x, y, w, h, 10, PAPER, "#ffffff", 3); tx(c, t, title, x + w / 2, y + 34, 23, DARK, { w: 800, al: "center", max: w - 14 }); const r = rand(seed);
  for (let i = 0; i < 4; i++) box(c, x + 16, y + 52 + i * 22, (w - 32) * (0.55 + r() * 0.45), 9, 4, "rgba(18,35,61,0.3)");
};

// ================================================================ opener: the camera's model scans a photo of a coat, sends a person alert, and the alert turns out to be a false alarm
const HnOpen: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 800;
  const L = lab(s, ["Alert: person at the door!", "False alarm: no one is there", "Can the model learn from this?", "Camera photo"]), T = txs(s, ["Coat by the front door"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), sweep = seg(f, dur, 0.08, 0.3), x = 230, y = 64, w = 480, h = 330;
    tx(c, t, L[3], W / 2, 44, 32, t.accent, { w: 800, al: "center" });
    mini(c, "coat", x, y, w, h); box(c, x, y, w, h, 12, "rgba(0,0,0,0)", "#ffffff", 5); tx(c, t, T[0], W / 2, y + h + 40, 30, t.muted, { w: 700, al: "center", max: W - 60 });
    if (sweep > 0 && sweep < 1) { glow(c, t.accent2, 18); line(c, [[x - 20, y + sweep * h], [x + w + 20, y + sweep * h]], t.accent2, 7); noGlow(c); }
    const al = a(0.33); if (al > 0) { c.globalAlpha = al; glow(c, BAD, 10 + 12 * pulse); box(c, 110, 462, W - 220, 92, 46, mixHex(t.bg, BAD, 0.3), BAD, 5); noGlow(c); dot(c, 166, 508, 16, BAD); tx(c, t, L[0], W / 2 + 20, 524, 44, t.ink, { w: 800, al: "center", max: W - 340 }); }
    const fa = a(0.58); if (fa > 0) { c.globalAlpha = fa; cross(c, 170, 610, 18, t.accent2); tx(c, t, L[1], 210, 624, 40, t.accent2, { w: 800, max: W - 240 }); }
    c.globalAlpha = a(0.8); tx(c, t, L[2], W / 2, 740, 50, t.ink, { w: 800, al: "center", max: W - 40 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ camera photos with no person in them: most raise no alert, two that look a little like a person raise a false alert
const HnAlerts: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 850;
  const L = lab(s, ["What the camera's model saw", "No alert", "False alert", "No person in any of these photos"]);
  const T = txs(s, ["Empty driveway", "Bare hallway wall", "Coat by the front door", "Empty garden", "Shadow on the wall"]), SH = ["drive", "wall", "coat", "garden", "shadow"], BADS = [2, 4];
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), pos = [[30, 76], [335, 76], [640, 76], [182, 420], [487, 420]];
    tx(c, t, L[0], W / 2, 48, 38, t.accent, { w: 800, al: "center", max: W - 60 });
    pos.forEach(([x, y], i) => {
      const bad = BADS.includes(i), g = a(0.04 + i * 0.07), st = a(0.44 + i * 0.07); if (g <= 0) return;
      c.globalAlpha = g; if (bad && st > 0) glow(c, BAD, 8 + 10 * pulse); box(c, x - 5, y - 5, 280, 210, 16, "rgba(0,0,0,0)", st > 0 ? (bad ? BAD : rgba(OK, 0.7)) : "#ffffff", 5); noGlow(c); mini(c, SH[i], x, y, 270, 200);
      tx(c, t, T[i], x + 135, y + 240, 28, t.ink, { w: 700, al: "center", max: 290 }); c.globalAlpha = st; tag(c, t, bad ? L[2] : L[1], x + 135, y + 286, 220, bad ? BAD : OK, 28);
    });
    c.globalAlpha = a(0.86); tx(c, t, L[3], W / 2, 800, 40, t.ink, { w: 800, al: "center", max: W - 40 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ the trained model sweeps over examples that are all negatives; the few it wrongly flags are pulled out as hard negatives
const Mine: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860, doc = s.type === "detect";
  const L = lab(s, doc ? ["A large pool of human writing", "The trained detector checks every piece", "Hard negatives", "Wrongly flagged as A I", "Hard negative mining", "Flagged as A I", "Training set", "added, then retrained"]
    : ["Photos labelled: no person", "The trained model checks every photo", "Kept: scored as a person", "Scored as a person", "Hard negative mining", "Person?", "", ""]);
  const T = txs(s, doc ? ["Team won the final", "Lecture notes", "Grandma's recipe", "Cover letter", "Letter to my sister", "Trip diary", "Science report", "Thank-you note"] : ["drive", "wall", "coat", "garden", "shadow", "garden", "person", "drive"]);
  const HARD = doc ? [1, 3, 6] : [2, 4, 6];
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), tw = 205, th = 150, gx = (i: number) => 25 + (i % 4) * 228, gy = (i: number) => 72 + Math.floor(i / 4) * 172;
    const sweep = seg(f, dur, 0.14, 0.5), sx = -20 + sweep * (W + 40), fly = ease(seg(f, dur, 0.58, 0.72)), trayW = doc ? 560 : 720, trayX = doc ? 20 : 110, sc = doc ? 0.8 : 1;
    tx(c, t, L[0], W / 2, 46, 38, t.accent, { w: 800, al: "center", max: W - 60 });
    c.globalAlpha = a(0.5); box(c, trayX, 512, trayW, 250, 22, mixHex(t.bg, BAD, 0.1), BAD, 4); tx(c, t, L[2], trayX + trayW / 2, 560, 40, BAD, { w: 800, al: "center", max: trayW - 30 });
    if (doc) { c.globalAlpha = a(0.76); arrow(c, 590, 640, 640, 640, t.ink); box(c, 650, 512, 270, 250, 22, mixHex(t.bg, t.accent2, 0.14), t.accent2, 4); tx(c, t, L[6], 785, 560, 36, t.accent2, { w: 800, al: "center", max: 250 }); for (let i = 0; i < 9; i++) box(c, 676 + (i % 3) * 76, 590 + Math.floor(i / 3) * 46, 62, 34, 6, i > 5 ? rgba(BAD, 0.75) : rgba(t.accent2, 0.5)); tx(c, t, L[7], 785, 746, 24, t.ink, { w: 700, al: "center", max: 256 }); }
    c.globalAlpha = 1;
    T.forEach((str, i) => {
      const hard = HARD.indexOf(i), seen = sx > gx(i) + tw / 2, k = hard >= 0 ? fly : 0, slot = trayX + trayW / 2 + (hard - 1) * (tw * sc + 16) - (tw * sc) / 2;
      const x = gx(i) + (slot - gx(i)) * k, y = gy(i) + (586 - gy(i)) * k, z = 1 + (sc - 1) * k;
      if (hard >= 0 && k > 0) box(c, gx(i), gy(i), tw, th, 12, "rgba(0,0,0,0)", rgba(t.muted, 0.4), 3);
      c.save(); c.translate(x, y); c.scale(z, z); c.globalAlpha = seen && hard < 0 ? 0.4 : 1;
      if (doc) sheet(c, t, str, 0, 0, tw, th, 7 + i); else mini(c, str, 0, 0, tw, th);
      if (seen && hard >= 0) { glow(c, BAD, 8 + 8 * pulse); box(c, -4, -4, tw + 8, th + 8, 14, "rgba(0,0,0,0)", BAD, 6); noGlow(c); tag(c, t, L[5], tw / 2, th - 30, tw - 16, BAD, 24); }
      c.restore(); c.globalAlpha = 1; if (seen && hard < 0) tick(c, gx(i) + tw - 30, gy(i) + 30, 13);
    });
    if (sweep > 0 && sweep < 1) { glow(c, t.accent2, 16); line(c, [[sx, 62], [sx, 420]], t.accent2, 6); noGlow(c); }
    c.globalAlpha = a(0.12) * (1 - seg(f, dur, 0.5, 0.56)); tx(c, t, L[1], W / 2, 470, 34, t.ink, { w: 700, al: "center", max: W - 60 });
    c.globalAlpha = a(0.74) * (doc ? 0 : 1); tx(c, t, `${L[3]}: ${HARD.length}`, W / 2, 470, 38, BAD, { w: 800, al: "center", max: W - 60 });
    if (doc) { c.globalAlpha = a(0.7); tx(c, t, L[3], W / 2, 470, 36, BAD, { w: 800, al: "center", max: W - 60 }); }
    c.globalAlpha = a(0.88); glow(c, t.accent2, 10 + 12 * pulse); tx(c, t, L[4], W / 2, 830, 58, t.accent2, { w: 800, al: "center", max: W - 60 }); noGlow(c); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ a human document and its synthetic mirror: an A I model writes on the same topic at the same length, so only the way of writing differs
const DetMirror: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const L = lab(s, ["Human writing", "Synthetic mirror", "Topic: my bakery job", "A I model", "Same topic, same length", "Left to learn: how a text is written", "Label: human", "Label: A I"]);
  const T = txs(s, ["I worked at a bakery", "My bakery job fostered"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), same = seg(f, dur, 0.6, 0.66), typed = seg(f, dur, 0.34, 0.56);
    [0, 1].forEach((k) => {
      const x = k ? 560 : 20, col = k ? t.accent2 : t.accent, r = rand(31 + k); c.globalAlpha = k ? a(0.3) : 1; if (c.globalAlpha <= 0) return;
      tx(c, t, L[k], x + 180, 50, 38, col, { w: 800, al: "center", max: 360 }); box(c, x, 74, 360, 430, 16, PAPER, col, 5);
      if (same > 0) glow(c, OK, 6 + 10 * pulse); box(c, x + 20, 94, 320, 52, 26, same > 0 ? "#bff3d6" : "#d5e2f2", same > 0 ? OK : "#9fb4cc", 3); noGlow(c); tx(c, t, L[2], x + 180, 130, 26, DARK, { w: 800, al: "center", max: 296 });
      tx(c, t, T[k], x + 24, 196, 28, DARK, { w: 700, max: 316 });
      for (let i = 0; i < 9; i++) { const full = k ? 0.9 : 0.5 + r() * 0.5, g = k ? Math.max(0, Math.min(1, typed * 9 - i)) : 1; box(c, x + 24, 224 + i * 29, 312 * full * g, 12, 5, "rgba(18,35,61,0.34)"); }
    });
    c.globalAlpha = a(0.16); arrow(c, 388, 290, 552, 290, t.ink); glow(c, t.accent2, 8 + 8 * pulse); dot(c, 470, 290, 56, mixHex(t.bg, t.accent2, 0.45)); noGlow(c); tx(c, t, L[3], 470, 300, 26, t.ink, { w: 800, al: "center", max: 104 });
    c.globalAlpha = a(0.5); tag(c, t, L[6], 200, 552, 280, t.accent, 30); tag(c, t, L[7], 740, 552, 280, t.accent2, 30);
    c.globalAlpha = same; tx(c, t, L[4], W / 2, 668, 46, OK, { w: 800, al: "center", max: W - 60 });
    c.globalAlpha = a(0.8); tx(c, t, L[5], W / 2, 780, 42, t.ink, { w: 800, al: "center", max: W - 40 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

/** a review card with no readable words: grey lines and a label chip */
const blank = (c: C, t: Theme, x: number, y: number, w: number, h: number, rot: number, str: string, seed: number, edge = "#ffffff") => {
  c.save(); c.translate(x, y); c.rotate(rot); box(c, -w / 2, -h / 2, w, h, 12, PAPER, edge, 4); const r = rand(seed);
  for (let i = 0; i < 2; i++) box(c, -w / 2 + 14, -h / 2 + 16 + i * 22, (w - 28) * (0.6 + r() * 0.4), 10, 5, "rgba(18,35,61,0.34)");
  box(c, -w / 2 + 14, h / 2 - 40, w - 28, 28, 14, "#bff3d6", "#2e9e6a", 2); tx(c, t, str, 0, h / 2 - 19, 20, DARK, { w: 800, al: "center", max: w - 40 }); c.restore();
};
// ================================================================ opener: one labelled review multiplies into many changed copies, and the count of training examples climbs
const AugOpen: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 820, N = 12;
  const L = lab(s, ["Praise", "training examples", "No new data collected"]);
  const draw = (c: C) => {
    const cx = W / 2, cy = 360; let n = 1;
    for (let i = 0; i < N; i++) {
      const g = easeOut(seg(f, dur, 0.12 + i * 0.05, 0.22 + i * 0.05)); if (g <= 0) continue; n++;
      const ang = (i / N) * Math.PI * 2 - Math.PI / 2, rx = i % 2 ? 350 : 240, ry = i % 2 ? 270 : 190;
      c.globalAlpha = g; line(c, [[cx, cy], [cx + Math.cos(ang) * rx * g, cy + Math.sin(ang) * ry * g]], rgba(t.accent, 0.35), 3);
      blank(c, t, cx + Math.cos(ang) * rx * g, cy + Math.sin(ang) * ry * g, 170, 104, Math.sin(i * 2.4) * 0.14, L[0], 60 + i, t.accent);
    }
    c.globalAlpha = 1; glow(c, t.accent2, 12 + 14 * pulse); blank(c, t, cx, cy, 230, 130, 0, L[0], 5, t.accent2); noGlow(c);
    tx(c, t, `${n}`, cx - 20, 760, 96, t.accent2, { w: 800, al: "right", mono: true }); tx(c, t, L[1], cx, 748, 44, t.ink, { w: 800, max: 440 });
    c.globalAlpha = easeOut(seg(f, dur, 0.8, 0.88)); tx(c, t, L[2], cx, 806, 34, OK, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

/** a small photo that is clearly not symmetric: sun on the left, tree, and a house on the right */
const pic = (c: C, w: number, h: number) => {
  c.fillStyle = "#9cc3ea"; c.fillRect(0, 0, w, h); c.fillStyle = "#5fa35c"; c.fillRect(0, h * 0.68, w, h * 0.32); dot(c, w * 0.16, h * 0.2, h * 0.1, "#ffd35c");
  c.fillStyle = "#7a5a3c"; c.fillRect(w * 0.27, h * 0.5, w * 0.03, h * 0.22); dot(c, w * 0.285, h * 0.44, h * 0.12, "#3d7f3f");
  c.fillStyle = "#f3e9d6"; c.fillRect(w * 0.56, h * 0.44, w * 0.3, h * 0.3); c.fillStyle = "#b0413e"; c.beginPath(); c.moveTo(w * 0.52, h * 0.44); c.lineTo(w * 0.71, h * 0.22); c.lineTo(w * 0.9, h * 0.44); c.fill();
  c.fillStyle = "#7a5a3c"; c.fillRect(w * 0.67, h * 0.56, w * 0.08, h * 0.18); c.fillStyle = "#8fb6d9"; c.fillRect(w * 0.59, h * 0.5, w * 0.06, h * 0.08);
};
// ================================================================ the same idea for photos: one photo and three changed copies (flipped, rotated, cropped), each keeping its label
const AugPhoto: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 850;
  const L = lab(s, ["Original photo", "Flipped", "Rotated", "Cropped", "Label: house", "Each copy keeps the label"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.07)), w = 400, h = 270, pos = [[40, 70], [500, 70], [40, 450], [500, 450]];
    pos.forEach(([x, y], i) => {
      const g = a(i ? 0.14 + i * 0.16 : 0.02); if (g <= 0) return; c.globalAlpha = g;
      c.save(); c.beginPath(); c.roundRect(x, y, w, h, 14); c.clip(); c.fillStyle = "#0a1526"; c.fillRect(x, y, w, h); c.translate(x, y);
      if (i === 1) { c.translate(w, 0); c.scale(-1, 1); }
      if (i === 2) { c.translate(w / 2, h / 2); c.rotate(-0.26 * g); c.scale(0.86, 0.86); c.translate(-w / 2, -h / 2); }
      if (i === 3) { const z = 1 + 0.9 * g; c.translate(-w * 0.71 * (z - 1), -h * 0.48 * (z - 1)); c.scale(z, z); }
      pic(c, w, h); c.restore(); box(c, x, y, w, h, 14, "rgba(0,0,0,0)", i ? t.accent : "#ffffff", 5);
      tx(c, t, L[i], x + 12, y - 14, 34, i ? t.accent : t.ink, { w: 800, max: 220 }); tag(c, t, L[4], x + w - 110, y + h + 34, 220, OK, 26);
    });
    c.globalAlpha = a(0.84); tx(c, t, L[5], W / 2, 826, 38, t.ink, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ the payoff: the same reviews plus their changed copies train the model, which now labels the new review
const AugLearned: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 850;
  const L = lab(s, ["Reviews it already had", "+ changed copies", "No new reviews collected", "Model", "New review", "Praise"]);
  const T = txs(s, ["The meal was superb"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06));
    tx(c, t, L[0], 170, 48, 32, t.ink, { w: 800, al: "center", max: 320 }); [0, 1, 2].forEach((i) => blank(c, t, 170, 130 + i * 112, 220, 96, 0, i ? "Complaint" : "Praise", 11 + i));
    c.globalAlpha = a(0.1); tx(c, t, L[1], 620, 48, 32, t.accent, { w: 800, al: "center", max: 420 });
    for (let i = 0; i < 6; i++) { c.globalAlpha = a(0.14 + i * 0.05); blank(c, t, 500 + (i % 2) * 240, 130 + Math.floor(i / 2) * 112, 220, 96, 0, i % 3 ? "Complaint" : "Praise", 30 + i, t.accent); }
    c.globalAlpha = a(0.46); tx(c, t, L[2], W / 2, 478, 36, OK, { w: 800, al: "center", max: W - 60 }); arrow(c, W / 2, 496, W / 2, 540, t.ink);
    c.globalAlpha = a(0.54); card(c, t, T[0], 20, 590, 330, 100, "#ffffff", 30); tx(c, t, L[4], 185, 574, 28, t.muted, { w: 700, al: "center" }); arrow(c, 360, 640, 400, 640, t.ink);
    glow(c, t.accent2, 10 + 10 * pulse); dot(c, 480, 640, 72, mixHex(t.bg, t.accent2, 0.45)); noGlow(c); tx(c, t, L[3], 480, 652, 34, t.ink, { w: 800, al: "center", max: 130 });
    c.globalAlpha = a(0.72); arrow(c, 560, 640, 600, 640, t.ink); glow(c, OK, 10 + 12 * pulse); tag(c, t, L[5], 740, 640, 250, OK, 44); noGlow(c); tick(c, 890, 640, 22); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ opener: a smudged, noisy scan is read left to right; words come out below, and the smudged one is in doubt
const OcrOpen: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 800;
  const L = lab(s, ["A smudged, badly scanned page", "What the model reads"]);
  const T = txs(s, ["Total due 3786.85", "Date 14 March", "Total due 3786?85 Date 14 March"]);
  const draw = (c: C) => {
    const sweep = ease(seg(f, dur, 0.1, 0.7)), x0 = 110, w = 720, sx = x0 + sweep * w, ws = T[2].split(" ");
    tx(c, t, L[0], W / 2, 50, 38, t.accent, { w: 800, al: "center", max: W - 60 }); scan(c, x0, 80, w, 330, [T[0], T[1]], 2, 9);
    c.save(); c.translate(x0, 80); c.rotate(0); c.fillStyle = "rgba(70,60,40,0.42)"; c.beginPath(); c.ellipse(w * 0.6, 330 * 0.36, w * 0.13, 60, 0.3, 0, Math.PI * 2); c.fill(); c.restore();
    if (sweep > 0 && sweep < 1) { glow(c, t.accent2, 18); line(c, [[sx, 70], [sx, 420]], t.accent2, 7); noGlow(c); }
    tx(c, t, L[1], W / 2, 500, 36, t.ink, { w: 800, al: "center" });
    ws.forEach((wd, i) => {
      const g = easeOut(seg(f, dur, 0.16 + i * 0.09, 0.22 + i * 0.09)); if (g <= 0) return; const bad = wd.includes("?"), x = 170 + (i % 3) * 300, y = 570 + Math.floor(i / 3) * 96;
      c.globalAlpha = g; if (bad) glow(c, BAD, 8 + 12 * pulse); tag(c, t, wd, x, y, 270, bad ? BAD : OK, 38); noGlow(c);
    });
    c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ pages stream through a processor with sixteen cores lit, no graphics card, and the pages-a-second count climbs
const OcrSpeed: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 800;
  const L = lab(s, ["Ordinary processor", "No graphics card needed", "pages a second", "on 16 processor cores"]), rate = Number(s.texts?.[0]) || 18;
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), cx = 250, cy = 250, up = ease(seg(f, dur, 0.45, 0.8));
    tx(c, t, L[0], cx, 56, 36, t.accent, { w: 800, al: "center", max: 420 });
    for (let i = 0; i < 6; i++) { line(c, [[cx - 130 + i * 52, cy - 172], [cx - 130 + i * 52, cy + 172]], rgba(t.muted, 0.7), 6); line(c, [[cx - 172, cy - 130 + i * 52], [cx + 172, cy - 130 + i * 52]], rgba(t.muted, 0.7), 6); }
    box(c, cx - 150, cy - 150, 300, 300, 22, mixHex(t.bg, t.accent, 0.2), t.accent, 5);
    for (let i = 0; i < 16; i++) { const on = seg(f, dur, 0.06 + i * 0.02, 0.1 + i * 0.02); box(c, cx - 122 + (i % 4) * 64, cy - 122 + Math.floor(i / 4) * 64, 52, 52, 8, on > 0 ? rgba(OK, 0.35 + 0.5 * on * (0.6 + 0.4 * pulse)) : rgba(t.muted, 0.2), on > 0 ? OK : undefined, 2); }
    c.globalAlpha = a(0.3); box(c, 580, 190, 280, 110, 12, rgba(t.muted, 0.25), t.muted, 4); dot(c, 650, 245, 34, rgba(t.muted, 0.5)); dot(c, 760, 245, 34, rgba(t.muted, 0.5)); cross(c, 720, 245, 62); tx(c, t, L[1], 720, 366, 32, t.ink, { w: 800, al: "center", max: 380 });
    c.globalAlpha = 1; for (let k = 0; k < 7; k++) { const u = (f / 26 + k / 7) % 1, x = 40 + u * (W - 80); c.globalAlpha = Math.sin(u * Math.PI); box(c, x - 26, 486, 52, 68, 6, PAPER, "#ffffff", 3); for (let j = 0; j < 3; j++) box(c, x - 18, 500 + j * 16, 36, 6, 3, "rgba(18,35,61,0.4)"); }
    c.globalAlpha = a(0.42); glow(c, t.accent2, 8 + 10 * pulse); tx(c, t, `${Math.round(rate * up)}`, W / 2 - 30, 700, 130, t.accent2, { w: 800, al: "right", mono: true }); noGlow(c); tx(c, t, L[2], W / 2 - 6, 670, 50, t.ink, { w: 800, max: 420 }); tx(c, t, L[3], W / 2 - 6, 716, 32, t.muted, { w: 700, max: 420 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ every field of the test as a dot, on clean scans and on scans damaged on purpose; then the amount that lost its decimal point
const OcrDamage: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860, N = 512, hit = [Number(s.texts?.[0]) || 501, Number(s.texts?.[1]) || 414];
  const L = lab(s, ["Clean scans", "Scans damaged on purpose", "read exactly", "One lost decimal point", "of", "100 times larger"]), T = [s.texts?.[2] || "3786.85", s.texts?.[3] || "378685"];
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06));
    [0, 1].forEach((k) => {
      const y = 60 + k * 250, g = seg(f, dur, 0.04 + k * 0.3, 0.26 + k * 0.3), r = rand(77 + k), miss = new Set<number>(); while (miss.size < N - hit[k]) miss.add(Math.floor(r() * N));
      c.globalAlpha = a(0.02 + k * 0.3); tx(c, t, L[k], 40, y, 34, k ? BAD : OK, { w: 800, max: 470 }); tx(c, t, `${Math.round(hit[k] + (N - hit[k]) * (1 - g))} ${L[4]} ${N} ${L[2]}`, W - 40, y, 30, t.ink, { w: 800, al: "right", max: 370 });
      for (let i = 0; i < N * g; i++) dot(c, 44 + (i % 64) * 13.5, y + 34 + Math.floor(i / 64) * 18, 5, miss.has(i) ? BAD : rgba(OK, 0.75));
    });
    c.globalAlpha = a(0.72); tx(c, t, L[3], W / 2, 600, 40, t.ink, { w: 800, al: "center", max: W - 60 }); card(c, t, T[0], 60, 630, 300, 110, "#ffffff", 56);
    c.globalAlpha = a(0.8); arrow(c, 380, 685, 560, 685, t.ink); glow(c, BAD, 8 + 10 * pulse); card(c, t, T[1], 580, 630, 300, 110, BAD, 56); noGlow(c);
    c.globalAlpha = a(0.88); tx(c, t, L[5], W / 2, 816, 46, BAD, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ a reviewer looks at each flagged photo: two are false alarms and go into the training set as negatives, one shows a real person
const HnReview: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const L = lab(s, ["A reviewer checks each flagged photo", "False alarm", "Real person: the label was wrong", "Training set: negatives", "Not added", "Retrain"]);
  const SH = ["coat", "shadow", "person"], T = txs(s, ["Coat by the front door", "Shadow on the wall", "Person behind the bin"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), at = [0.14, 0.32, 0.5], fly = ease(seg(f, dur, 0.72, 0.86));
    tx(c, t, L[0], W / 2, 50, 38, t.accent, { w: 800, al: "center", max: W - 40 });
    c.globalAlpha = a(0.68); box(c, 150, 580, 640, 200, 22, mixHex(t.bg, OK, 0.1), OK, 4); tx(c, t, L[3], W / 2, 626, 36, OK, { w: 800, al: "center", max: 600 }); c.globalAlpha = 1;
    SH.forEach((sh, i) => {
      const x = 30 + i * 305, done = a(at[i] + 0.1), real = i === 2, k = real ? 0 : fly, dx = 250 + i * 250, z = 1 - 0.52 * k;
      const now = seg(f, dur, at[i], at[i] + 0.02) > 0 && seg(f, dur, at[i] + 0.16, at[i] + 0.18) < 1;
      if (k > 0) box(c, x, 80, 270, 200, 12, "rgba(0,0,0,0)", rgba(t.muted, 0.4), 3);
      c.save(); c.translate(x + (dx - x) * k, 80 + (646 - 80) * k); c.scale(z, z); mini(c, sh, 0, 0, 270, 200);
      if (now) { glow(c, t.accent2, 10 + 12 * pulse); box(c, -5, -5, 280, 210, 16, "rgba(0,0,0,0)", t.accent2, 6); noGlow(c); } c.restore();
      tx(c, t, T[i], x + 135, 318, 28, t.ink, { w: 700, al: "center", max: 290 });
      c.globalAlpha = done; tag(c, t, real ? L[4] : L[1], x + 135, 366, 250, real ? t.accent2 : BAD, 28); if (real) tx(c, t, L[2], W / 2, 470, 36, t.accent2, { w: 800, al: "center", max: W - 40 }); c.globalAlpha = 1;
      if (now) { dot(c, x + 135, 440, 26, "#d9a57c"); box(c, x + 95, 470, 80, 46, 20, t.accent2); }
    });
    c.globalAlpha = a(0.9); tx(c, t, L[5], W / 2, 830, 44, t.accent2, { w: 800, al: "center" }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ opener: writing by a real person is scanned by a detector and stamped as A I, which is the mistake the short is about
const DetOpen: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 820;
  const L = lab(s, ["Written by a real person", "A I-GENERATED", "A false accusation"]);
  const draw = (c: C) => {
    const sweep = seg(f, dur, 0.1, 0.45), st = easeOut(seg(f, dur, 0.5, 0.58)), r = rand(3), x = 240, y = 120, w = 460, h = 520;
    dot(c, 300, 60, 30, "#d9a57c"); box(c, 262, 84, 76, 30, 14, t.accent); tx(c, t, L[0], 360, 72, 36, t.accent, { w: 800, max: 480 });
    box(c, x, y, w, h, 16, PAPER, "#ffffff", 5); for (let i = 0; i < 15; i++) box(c, x + 30, y + 40 + i * 31, (w - 60) * (0.5 + r() * 0.5), 13, 6, "rgba(18,35,61,0.34)");
    if (sweep > 0 && sweep < 1) { glow(c, t.accent2, 18); line(c, [[x - 20, y + sweep * h], [x + w + 20, y + sweep * h]], t.accent2, 7); noGlow(c); }
    if (st > 0) { c.save(); c.translate(W / 2, y + h / 2); c.rotate(-0.16); c.scale(2 - st, 2 - st); c.globalAlpha = st; glow(c, BAD, 10 + 12 * pulse); box(c, -260, -62, 520, 124, 14, "rgba(255,238,243,0.94)", BAD, 9); noGlow(c); tx(c, t, L[1], 0, 24, 66, "#d81b60", { w: 800, al: "center", max: 480 }); c.restore(); }
    c.globalAlpha = easeOut(seg(f, dur, 0.74, 0.82)); tx(c, t, L[2], W / 2, 740, 54, t.ink, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ the same photos as dots on two maps: negatives picked at random land far from the boundary, hard negatives land on it and narrow it
const HnBoundary: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860;
  const L = lab(s, ["Random negatives", "Hard negatives", "picked by chance", "the most confusing ones", "Boundary barely changes", "Boundary gets sharper", "Each dot is one photo", "no person", "person"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06));
    [0, 1].forEach((k) => {
      const x = 20 + k * 460, y = 150, w = 440, h = 480, col = k ? t.accent2 : t.muted, r = rand(5), g = a(0.04 + k * 0.4); if (g <= 0) return;
      const add = seg(f, dur, 0.14 + k * 0.4, 0.3 + k * 0.4), nar = k ? ease(seg(f, dur, 0.74, 0.88)) : 0, band = 110 - 76 * nar, bx = x + w / 2;
      c.globalAlpha = g; tx(c, t, L[k], x + w / 2, 60, 40, k ? t.accent2 : t.ink, { w: 800, al: "center", max: w }); tx(c, t, L[2 + k], x + w / 2, 104, 28, t.muted, { w: 700, al: "center", max: w });
      box(c, x, y, w, h, 20, mixHex(t.bg, col, 0.08), col, 4); box(c, bx - band / 2, y + 8, band, h - 16, 10, rgba(BAD, 0.22)); line(c, [[bx, y + 8], [bx, y + h - 8]], BAD, 4, [12, 10]);
      for (let i = 0; i < 26; i++) { const left = i < 13, px = left ? x + 24 + r() * (w / 2 - 90) : bx + 66 + r() * (w / 2 - 90), py = y + 24 + r() * (h - 48); dot(c, px, py, 9, left ? rgba(t.muted, 0.9) : t.accent); }
      for (let i = 0; i < 6; i++) { const px = k ? bx - 44 + r() * 30 : x + 30 + r() * (w / 2 - 110), py = y + 40 + r() * (h - 80), q = Math.max(0, Math.min(1, add * 6 - i)); if (q <= 0) continue; c.globalAlpha = g * q; glow(c, OK, 8 + 8 * pulse); dot(c, px, py, 13, OK); noGlow(c); }
      c.globalAlpha = g; tx(c, t, L[7], x + 20, y + h + 34, 24, t.muted, { w: 700 }); tx(c, t, L[8], x + w - 20, y + h + 34, 24, t.accent, { w: 700, al: "right" });
      c.globalAlpha = a(0.3 + k * 0.56); tx(c, t, L[4 + k], x + w / 2, 730, 34, k ? OK : t.ink, { w: 800, al: "center", max: w });
    });
    c.globalAlpha = a(0.1); tx(c, t, L[6], W / 2, 810, 28, t.muted, { w: 700, al: "center" }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ three rounds of the loop: each round's false-alert photos are added to training, and the next round has fewer
const HnRounds: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 830;
  const L = lab(s, ["Each round adds its false-alert photos", "Round", "false alerts", "Retrain on these photos", "Fewer false alarms each round", "No false alerts"]);
  const R: [string, boolean][][] = [[["coat", false], ["shadow", false]], [["shadow", true]], []];
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06));
    tx(c, t, L[0], W / 2, 50, 38, t.accent, { w: 800, al: "center", max: W - 40 });
    R.forEach((row, i) => {
      const y = 80 + i * 215, p0 = 0.04 + i * 0.26, col = [BAD, t.accent2, OK][i], g = a(p0); if (g <= 0) return;
      c.globalAlpha = g; box(c, 20, y, W - 40, 170, 20, mixHex(t.bg, col, 0.08), col, 4);
      tx(c, t, `${L[1]} ${i + 1}`, 44, y + 50, 36, t.ink, { w: 800, max: 190 });
      tx(c, t, String(row.length), 44, y + 122, 64, col, { w: 800, mono: true }); tx(c, t, L[2], 92, y + 118, 24, t.muted, { w: 700, max: 150 });
      row.forEach(([sh, flip], j) => { const q = a(p0 + 0.04 + j * 0.03); if (q <= 0) return; c.globalAlpha = q; c.save(); c.translate(250 + j * 222 + (flip ? 206 : 0), y + 14); c.scale(flip ? -1 : 1, 1); mini(c, sh, 0, 0, 206, 142); c.restore(); });
      if (!row.length) { c.globalAlpha = a(p0 + 0.06); tick(c, 300, y + 88, 34, OK); tx(c, t, L[5], 360, y + 100, 36, OK, { w: 800, max: 520 }); }
      if (i < 2) { c.globalAlpha = a(p0 + 0.16); arrow(c, 250, y + 178, 250, y + 208, t.accent2, 5); tx(c, t, L[3], 276, y + 203, 28, t.accent2, { w: 800, max: 600 }); }
    });
    c.globalAlpha = a(0.84); glow(c, OK, 8 + 10 * pulse); tx(c, t, L[4], W / 2, 790, 46, OK, { w: 800, al: "center", max: W - 40 }); noGlow(c); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ 2026-12-26 set. merge: a starting model's weights, what each trained copy changed, and the changes added back onto the start
const MergeDeltas: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 840;
  const L = lab(s, ["Starting model", "What each copy changed", "Changes added onto the start", "Merged model", "One model, the same size as each copy", "Each square is one weight"]);
  const T = txs(s, ["Translator", "Summariser", "Support"]), COL = [t.accent, t.accent2, OK], N = 8, x0 = 262, cw = 72, gp = 12;
  const hit = (k: number, i: number) => rand(31 + k * 7 + i * 13)() < 0.42;
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), fall = ease(seg(f, dur, 0.6, 0.76));
    const cell = (i: number, y: number, h: number, fill: string, edge: string) => box(c, x0 + i * (cw + gp), y, cw, h, 10, fill, edge, 3);
    c.globalAlpha = a(0.02); tx(c, t, L[0], 30, 112, 32, t.ink, { w: 800, max: 220 }); for (let i = 0; i < N; i++) cell(i, 64, 72, mixHex(t.bg, t.muted, 0.45), t.muted);
    tx(c, t, L[5], W - 30, 40, 24, t.muted, { w: 700, al: "right" });
    c.globalAlpha = a(0.14); tx(c, t, L[1], 30, 206, 34, t.accent, { w: 800, max: W - 60 });
    T.slice(0, 3).forEach((nm, k) => {
      const y = 232 + k * 84, g = a(0.18 + k * 0.12); if (g <= 0) return;
      c.globalAlpha = g; tx(c, t, nm, 30, y + 44, 30, COL[k], { w: 800, max: 220 });
      for (let i = 0; i < N; i++) { const on = hit(k, i); c.globalAlpha = g * (on ? 1 - 0.75 * fall : 1); cell(i, y, 62, on ? mixHex(t.bg, COL[k], 0.6) : "rgba(0,0,0,0)", on ? COL[k] : rgba(t.muted, 0.3)); }
    });
    c.globalAlpha = a(0.58); tx(c, t, L[2], W / 2, 540, 34, t.accent2, { w: 800, al: "center", max: W - 60 }); arrow(c, W / 2, 556, W / 2, 596, t.accent2, 6);
    const m = a(0.66); if (m > 0) {
      c.globalAlpha = m; tx(c, t, L[3], 30, 668, 32, t.ink, { w: 800, max: 220 });
      for (let i = 0; i < N; i++) { cell(i, 614, 84, mixHex(t.bg, t.muted, 0.45), "#ffffff"); const on = [0, 1, 2].filter((k) => k < T.length && hit(k, i)); on.forEach((k, j) => { c.globalAlpha = m * fall; box(c, x0 + i * (cw + gp) + 6, 620 + j * (72 / on.length), cw - 12, 72 / on.length - 4, 6, COL[k]); }); c.globalAlpha = m; }
    }
    c.globalAlpha = a(0.84); glow(c, OK, 8 + 10 * pulse); tx(c, t, L[4], W / 2, 786, 42, OK, { w: 800, al: "center", max: W - 40 }); noGlow(c); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ quant marks: the range between the smallest and largest weight is split into evenly spaced marks; one weight snaps to its nearest mark and is saved as that mark's number
const QuantMarks: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 840;
  const L = lab(s, ["The range is split into 256 marks", "Smallest weight", "Largest weight", "Zoomed in", "Weight", "Saved as mark", "One byte instead of four", "mark"]);
  const T = txs(s, ["-0.5", "2.05", "0.337", "84"]), lo = Number(T[0]), hi = Number(T[1]), wv = Number(T[2]), mk = Number(T[3]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), x0 = 60, x1 = W - 60, y = 190, pos = x0 + ((wv - lo) / (hi - lo)) * (x1 - x0), snap = ease(seg(f, dur, 0.56, 0.7));
    tx(c, t, L[0], W / 2, 52, 40, t.accent, { w: 800, al: "center", max: W - 40 });
    const n = Math.round(255 * easeOut(seg(f, dur, 0.04, 0.26)));
    for (let i = 0; i <= n; i++) { const x = x0 + (i / 255) * (x1 - x0); line(c, [[x, y - (i % 16 === 0 ? 46 : 26)], [x, y]], i % 16 === 0 ? t.ink : rgba(t.accent, 0.7), i % 16 === 0 ? 3 : 1.5); }
    line(c, [[x0, y], [x1, y]], t.ink, 4);
    c.globalAlpha = a(0.06); tx(c, t, T[0], x0, y + 44, 34, t.ink, { w: 800, mono: true }); tx(c, t, L[1], x0, y + 78, 24, t.muted, { w: 700 });
    tx(c, t, T[1], x1, y + 44, 34, t.ink, { w: 800, mono: true, al: "right" }); tx(c, t, L[2], x1, y + 78, 24, t.muted, { w: 700, al: "right" });
    const z = a(0.34); if (z > 0) {
      c.globalAlpha = z; dot(c, pos, y - 60, 11, t.accent2); line(c, [[pos, y + 8], [190, 330]], rgba(t.accent2, 0.6), 2); line(c, [[pos, y + 8], [750, 330]], rgba(t.accent2, 0.6), 2);
      box(c, 110, 330, 720, 300, 22, mixHex(t.bg, t.accent2, 0.08), t.accent2, 4); tx(c, t, L[3], 136, 372, 28, t.accent2, { w: 800 });
      const X = (v: number) => 470 + (v - mk) * 150; line(c, [[140, 540], [800, 540]], t.ink, 4);
      [-2, -1, 0, 1, 2].forEach((d) => { const on = d === 0 && snap > 0.9; line(c, [[X(mk + d), 480], [X(mk + d), 540]], on ? OK : t.ink, on ? 7 : 4); tx(c, t, String(mk + d), X(mk + d), 590, 34, on ? OK : t.muted, { w: 800, mono: true, al: "center" }); });
      const exact = (wv - lo) / ((hi - lo) / 255), px = X(exact + (mk - exact) * snap);
      glow(c, t.accent2, 8 + 10 * pulse); dot(c, px, 456, 17, snap > 0.9 ? OK : t.accent2); noGlow(c);
      tx(c, t, `${L[4]} ${T[2]}`, px, 420, 32, t.ink, { w: 800, al: "center" });
    }
    c.globalAlpha = a(0.74); tx(c, t, `${L[5]} ${T[3]}`, W / 2, 704, 50, OK, { w: 800, al: "center", max: W - 40 });
    c.globalAlpha = a(0.86); tx(c, t, L[6], W / 2, 780, 42, t.ink, { w: 800, al: "center", max: W - 40 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ quant ternary: precise decimals, each replaced by the nearest of only three values, minus one, zero or plus one
const QuantTernary: React.FC<P> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 800;
  const L = lab(s, ["Most models: precise decimals", "Stored as only three values", "-1, 0 or +1", "Each box is one parameter"]);
  const T = txs(s, ["0.82", "-0.03", "-0.57", "0.11", "0.64", "-0.91"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), n = T.length, w = Math.min(140, (W - 40) / n - 12), x = (i: number) => W / 2 + (i - (n - 1) / 2) * (w + 12) - w / 2;
    tx(c, t, L[0], W / 2, 56, 40, t.accent, { w: 800, al: "center", max: W - 40 }); tx(c, t, L[3], W / 2, 100, 26, t.muted, { w: 700, al: "center" });
    T.forEach((v, i) => { c.globalAlpha = a(0.04 + i * 0.04); card(c, t, v, x(i), 130, w, 110, "#ffffff", 36); });
    c.globalAlpha = a(0.36); tx(c, t, L[1], W / 2, 356, 40, t.accent2, { w: 800, al: "center", max: W - 40 });
    T.forEach((v, i) => {
      const g = a(0.42 + i * 0.06); if (g <= 0) return; const q = Number(v) > 0.5 ? 1 : Number(v) < -0.5 ? -1 : 0, col = q > 0 ? OK : q < 0 ? BAD : t.muted;
      c.globalAlpha = g; arrow(c, x(i) + w / 2, 250, x(i) + w / 2, 300, col, 5); glow(c, col, 6 + 8 * pulse); box(c, x(i), 390, w, 130, 16, mixHex(t.bg, col, 0.35), col, 5); noGlow(c);
      tx(c, t, q > 0 ? "+1" : String(q), x(i) + w / 2, 478, 60, t.ink, { w: 800, mono: true, al: "center" });
    });
    c.globalAlpha = a(0.84); tx(c, t, L[2], W / 2, 660, 72, t.ink, { w: 800, mono: true, al: "center", max: W - 40 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

const AUG = { open: AugOpen, photo: AugPhoto, learned: AugLearned, gap: AugGap, copies: AugCopies, flip: AugFlip, fit: AugFit, scan: AugScan };
const pick = (m: Record<string, React.FC<P>>, d: React.FC<P>): React.FC<P> => (p) => { const V = m[p.s.mode] ?? d; return <V {...p} />; };
export const VIEWS6 = { augment: pick(AUG, AugGap), ocr: pick({ open: OcrOpen, speed: OcrSpeed, damage: OcrDamage, route: OcrRoute }, OcrRoute), hardneg: pick({ open: HnOpen, alerts: HnAlerts, mine: Mine, review: HnReview, boundary: HnBoundary, rounds: HnRounds }, HnAlerts), detect: pick({ open: DetOpen, mirror: DetMirror, mine: Mine }, DetMirror), merge: pick({ deltas: MergeDeltas }, MergeDeltas), quant: pick({ marks: QuantMarks, ternary: QuantTernary }, QuantMarks) };
