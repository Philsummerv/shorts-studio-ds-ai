// Scenes built for the 2026-12-24 set, second file: `distill` (a small model learning from a large one's chance scores) and
// `loop` (a model that runs its middle section again). Same rules as scenes3.tsx: computed, seeded, all text from the settings.
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { clamp01, ease, easeOut, rand, useBeatPulse, useT } from "./ctx";
import { W, dot, glow, noGlow, rgba } from "./sims";
import { BAD, C, OK, Shell, box, line, tx } from "./scenes2";
import { VIEWS4, lab, mixHex, seg, type Scene4 } from "./scenes4";
import { VIEWS6, type Scene6 } from "./scenes6";
import type { Theme } from "./themes";

export type Scene5 =
  | { type: "distill"; mode: "open" | "chances" | "hard" | "match" | "clues" | "shrink"; classes?: string[]; probs?: number[]; names?: string[]; notes?: string[]; photo?: string; prompt?: string; words?: string[]; stats?: number[]; caption?: string }
  | { type: "loop"; mode: "open" | "same" | "self" | "choose" | "gain"; stats?: number[]; name?: string; labels?: string[]; words?: string[]; scores?: number[]; loops?: number; caption?: string };
type DP = { s: Extract<Scene5, { type: "distill" }>; dur: number };
type LP = { s: Extract<Scene5, { type: "loop" }>; dur: number };
const DARK = "#12233d", PAPER = "#eef4fb";
const pct = (v: number) => { const p = v * 100; return `${p >= 10 ? Math.round(p) : Math.round(p * 10) / 10}%`; };
const cls = (s: DP["s"]) => ({ C: s.classes?.length ? s.classes : ["dog", "wolf", "cat", "car"], Pr: s.probs?.length ? s.probs : [0.82, 0.15, 0.025, 0.005], N: lab({ labels: s.names }, ["Large model", "Small model"]) });
const arrow = (c: C, x0: number, y0: number, x1: number, y1: number, col: string, lw = 6) => {
  const a = Math.atan2(y1 - y0, x1 - x0); line(c, [[x0, y0], [x1, y1]], col, lw);
  line(c, [[x1 - 20 * Math.cos(a - 0.5), y1 - 20 * Math.sin(a - 0.5)], [x1, y1], [x1 - 20 * Math.cos(a + 0.5), y1 - 20 * Math.sin(a + 0.5)]], col, lw);
};
/** a husky's face: grey head, pointed ears, white mask, pale blue eyes */
const husky = (c: C, x: number, y: number, r: number) => {
  const tri = (p: number[][], col: string) => { c.beginPath(); p.forEach(([a, b], i) => (i ? c.lineTo(x + a * r, y + b * r) : c.moveTo(x + a * r, y + b * r))); c.closePath(); c.fillStyle = col; c.fill(); };
  tri([[-0.85, -0.35], [-0.62, -1.15], [-0.2, -0.6]], "#4b5568"); tri([[0.85, -0.35], [0.62, -1.15], [0.2, -0.6]], "#4b5568");
  tri([[-0.7, -0.5], [-0.6, -0.95], [-0.38, -0.62]], "#f1c4c4"); tri([[0.7, -0.5], [0.6, -0.95], [0.38, -0.62]], "#f1c4c4");
  c.beginPath(); c.ellipse(x, y, r * 0.86, r * 0.8, 0, 0, Math.PI * 2); c.fillStyle = "#5b6577"; c.fill();
  c.beginPath(); c.ellipse(x, y + r * 0.3, r * 0.56, r * 0.52, 0, 0, Math.PI * 2); c.fillStyle = "#ffffff"; c.fill();
  [-1, 1].forEach((k) => { c.beginPath(); c.ellipse(x + k * r * 0.36, y - r * 0.18, r * 0.25, r * 0.3, k * 0.4, 0, Math.PI * 2); c.fillStyle = "#ffffff"; c.fill(); dot(c, x + k * r * 0.34, y - r * 0.16, r * 0.11, "#59b8ff"); dot(c, x + k * r * 0.34, y - r * 0.16, r * 0.05, "#0a1526"); });
  tri([[-0.13, 0.22], [0.13, 0.22], [0, 0.4]], "#0a1526"); line(c, [[x, y + r * 0.4], [x, y + r * 0.55]], "#0a1526", r * 0.05);
};
const photo = (c: C, t: Theme, x: number, y: number, w: number, str: string) => {
  box(c, x, y, w, w, 14, "#cfe6ff", "#ffffff", 8); husky(c, x + w / 2, y + w * 0.56, w * 0.36);
  if (str) tx(c, t, str, x + w / 2, y + w + 46, 36, t.ink, { w: 800, al: "center", max: w + 60 });
};
const model = (c: C, t: Theme, x: number, y: number, w: number, h: number, str: string, col: string, n: number, pulse = 0) => {
  glow(c, col, 10 + 10 * pulse); box(c, x, y, w, h, 24, mixHex(t.bg, col, 0.16), col, 5); noGlow(c);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) dot(c, x + ((i + 0.5) / n) * w, y + ((j + 0.5) / n) * h, Math.min(9, w / n / 5), rgba(col, 0.35 + 0.4 * (((i * 3 + j * 5) % 4) / 4)));
  if (str) tx(c, t, str, x + w / 2, y - 18, 36, col, { w: 800, al: "center", max: w + 120 });
};
/** rows of: answer, bar, percent */
const rows = (c: C, t: Theme, x: number, y: number, w: number, names: string[], vals: number[], col: (i: number) => string, o: { h?: number; a?: (i: number) => number; lw?: number } = {}) => {
  const h = o.h ?? 84, lw = o.lw ?? 170;
  names.forEach((nm, i) => {
    const a = o.a ? o.a(i) : 1; if (a <= 0) return;
    const cy = y + i * h, bw = w - lw - 130; c.globalAlpha = a;
    tx(c, t, nm, x, cy + 15, 44, t.ink, { w: 800, max: lw - 16 });
    box(c, x + lw, cy - 22, bw, 44, 12, rgba(t.muted, 0.18)); if (vals[i] > 0.002) box(c, x + lw, cy - 22, Math.max(10, bw * vals[i]), 44, 12, col(i));
    tx(c, t, pct(vals[i]), x + w, cy + 15, 42, t.ink, { w: 800, al: "right", mono: true }); c.globalAlpha = 1;
  });
};

// ================================================================ a large model's chance scores flow to a small model, whose own scores move to match
const DistOpen: React.FC<DP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 820, { C: K, Pr, N } = cls(s);
  const draw = (c: C) => {
    const m = ease(seg(f, dur, 0.3, 0.92)), base = 740, top = 250, bw = 60;
    model(c, t, 60, 80, 330, 250, N[0], t.accent, 7, pulse); model(c, t, 650, 140, 190, 140, N[1], t.accent2, 3, m * pulse);
    arrow(c, 410, 210, 630, 210, t.ink);
    for (let k = 0; k < 4; k++) { const u = (f / 34 + k / 4) % 1; c.globalAlpha = Math.sin(u * Math.PI); box(c, 420 + u * 190, 196 - 10 * k, 14, 28 + 10 * k, 4, t.accent); } c.globalAlpha = 1;
    [0, 1].forEach((side) => K.forEach((nm, i) => {
      const x = (side ? 560 : 70) + i * (bw + 22), v = side ? 0.25 + (Pr[i] - 0.25) * m : Pr[i], col = side ? t.accent2 : t.accent;
      box(c, x, base - top * v, bw, Math.max(6, top * v), 8, col); tx(c, t, nm, x + bw / 2, base + 44, 32, t.ink, { w: 700, al: "center", max: bw + 20 });
    }));
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ one photo goes into the large model, which gives every answer a chance; the chances add up to 100%
const DistChances: React.FC<DP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 850, { C: K, Pr, N } = cls(s), nt = lab({ labels: s.notes }, ["Total"]);
  const draw = (c: C) => {
    const at = [0.52, 0.6, 0.68, 0.72], g = K.map((_, i) => easeOut(seg(f, dur, at[i] ?? 0.72, (at[i] ?? 0.72) + 0.07)));
    c.globalAlpha = easeOut(seg(f, dur, 0, 0.06)); photo(c, t, 50, 40, 230, s.photo ?? "A husky"); c.globalAlpha = 1;
    const am = easeOut(seg(f, dur, 0.1, 0.16)); c.globalAlpha = am; arrow(c, 300, 155, 420, 155, t.ink); model(c, t, 440, 60, 380, 200, N[0], t.accent, 6, pulse); c.globalAlpha = 1;
    rows(c, t, 60, 430, W - 120, K, Pr.map((p, i) => p * g[i]), (i) => (i ? t.accent : t.accent2), { a: () => easeOut(seg(f, dur, 0.3, 0.38)) });
    const sum = Pr.reduce((a, p, i) => a + p * g[i], 0); c.globalAlpha = seg(f, dur, 0.74, 0.8);
    line(c, [[W - 260, 760], [W - 60, 760]], t.ink, 4); tx(c, t, `${nt[0]}: ${pct(sum)}`, W - 60, 815, 46, t.accent2, { w: 800, al: "right" }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.4} H={H} draw={draw} />;
};

// ================================================================ the label on a training photo: all of the chance on the one right answer and nothing on the others
const DistHard: React.FC<DP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 850, { C: K } = cls(s), nt = lab({ labels: s.notes }, ["Label", "No hint that a husky looks like a wolf", "100% on one answer"]);
  const draw = (c: C) => {
    photo(c, t, 50, 40, 220, ""); const a0 = easeOut(seg(f, dur, 0.1, 0.18));
    c.globalAlpha = a0; line(c, [[270, 150], [340, 150]], t.accent2, 6); box(c, 340, 104, 330, 92, 20, mixHex(t.bg, t.accent2, 0.25), t.accent2, 5); tx(c, t, `${nt[0]}: ${K[0]}`, 505, 166, 46, t.ink, { w: 800, al: "center", max: 300 }); c.globalAlpha = 1;
    const hint = seg(f, dur, 0.5, 0.58);
    rows(c, t, 60, 400, W - 120, K, K.map((_, i) => (i ? 0 : easeOut(seg(f, dur, 0.3, 0.4)))), (i) => (i ? t.accent : t.accent2), { a: () => easeOut(seg(f, dur, 0.26, 0.34)) });
    if (hint > 0) { c.globalAlpha = hint; glow(c, BAD, 10 + 10 * pulse); box(c, 44, 400 + 84 - 40, W - 88, 80, 16, "rgba(0,0,0,0)", BAD, 5); noGlow(c); tx(c, t, nt[1], W / 2, 770, 38, BAD, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1; }
    c.globalAlpha = seg(f, dur, 0.82, 0.88); tx(c, t, nt[2], 700, 290, 52, t.accent2, { w: 800, al: "center", max: 420 }); arrow(c, 700, 304, 700, 368, t.accent2, 5); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ the student's chance scores are really trained to match the teacher's, and the gap between them falls
const DistMatch: React.FC<DP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860, { C: K, Pr } = cls(s), STEPS = 70;
  const N = lab({ labels: s.names }, ["Teacher: large model", "Student: small model"]), nt = lab({ labels: s.notes }, ["Gap between them", "Soft targets"]);
  const run = useMemo(() => {
    const r = rand(1224), tot = Pr.reduce((a, b) => a + b, 0), T = Pr.map((p) => p / tot); let z = Pr.map(() => (r() - 0.5) * 1.6);
    const sm = (q: number[]) => { const e = q.map((v) => Math.exp(v)), su = e.reduce((a, b) => a + b, 0); return e.map((v) => v / su); }, hist: { p: number[]; gap: number }[] = [];
    for (let k = 0; k <= STEPS; k++) { const p = sm(z); hist.push({ p, gap: T.reduce((a, q, i) => a + q * Math.log(q / p[i]), 0) }); z = z.map((v, i) => v - 0.35 * (p[i] - T[i])); } // gradient of the cross-entropy with the teacher's scores
    return hist;
  }, [Pr.join()]);
  const draw = (c: C) => {
    const k = Math.round(STEPS * ease(seg(f, dur, 0.16, 0.62))), st = run[k], colW = 420, a1 = easeOut(seg(f, dur, 0.06, 0.14)), soft = seg(f, dur, 0.7, 0.78), ask = seg(f, dur, 0.9, 0.96);
    tx(c, t, N[0], 30 + colW / 2, 52, 36, t.accent, { w: 800, al: "center", max: colW }); c.globalAlpha = a1; tx(c, t, N[1], 490 + colW / 2, 52, 36, t.accent2, { w: 800, al: "center", max: colW }); c.globalAlpha = 1;
    rows(c, t, 30, 150, colW, K, Pr, () => t.accent, { h: 112, lw: 110 }); rows(c, t, 490, 150, colW, K, st.p, () => t.accent2, { h: 112, lw: 110, a: () => a1 });
    if (ask > 0) { c.globalAlpha = ask; glow(c, BAD, 10 + 12 * pulse); box(c, 18, 150 + 112 - 52, colW + 24, 112 * 3 - 8, 18, "rgba(0,0,0,0)", BAD, 5); noGlow(c); c.globalAlpha = 1; }
    if (soft > 0) { c.globalAlpha = soft; line(c, [[30, 86], [30, 100], [30 + colW, 100], [30 + colW, 86]], t.ink, 4); c.globalAlpha = 1; }
    c.globalAlpha = a1; tx(c, t, nt[0], 60, 690, 38, t.ink, { w: 800 }); box(c, 60, 716, W - 120, 40, 12, rgba(t.muted, 0.18)); box(c, 60, 716, Math.max(8, (W - 120) * (st.gap / run[0].gap)), 40, 12, BAD);
    c.globalAlpha = soft; tx(c, t, nt[1], W / 2, 830, 52, t.accent, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ what the small chances say: wolf many times more than car, so wolf sits close to the husky and car far away; then one right label next to spread-out scores
const DistClues: React.FC<DP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 860, { C: K, Pr } = cls(s);
  const nt = lab({ labels: s.notes }, ["the chance", "Closer: looks more alike", "One right label", "Soft targets: spread out"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), big = 1, small = K.length - 1, ratio = Math.round(Pr[big] / Pr[small]);
    [big, small].forEach((i, k) => { const g = a(0.1 + k * 0.08), y = 70 + k * 84; c.globalAlpha = g; tx(c, t, K[i], 40, y + 15, 44, t.ink, { w: 800, max: 150 }); box(c, 200, y - 22, Math.max(10, 420 * (Pr[i] / Pr[big]) * g), 44, 12, k ? t.muted : t.accent); tx(c, t, pct(Pr[i]), 200 + 420 * (Pr[i] / Pr[big]) + 20, y + 15, 42, t.ink, { w: 800, mono: true }); });
    c.globalAlpha = a(0.24); glow(c, t.accent2, 8 + 8 * pulse); tx(c, t, `${ratio}×`, 820, 110, 84, t.accent2, { w: 800, al: "center" }); noGlow(c); tx(c, t, nt[0], 820, 160, 34, t.ink, { w: 700, al: "center", max: 220 }); c.globalAlpha = 1;
    const am = a(0.36); if (am > 0) {
      const d = Pr.map((p) => Math.log(Pr[0] / p)), far = Math.max(...d), X = (v: number) => 150 + (v / far) * 690, y = 390;
      c.globalAlpha = am; line(c, [[60, y], [W - 40, y]], rgba(t.muted, 0.6), 4); box(c, 30, y - 70, 130, 130, 12, "#cfe6ff", "#ffffff", 6); husky(c, 95, y + 4, 46);
      K.forEach((nm, i) => { if (!i) return; const g = a(0.4 + i * 0.05), col = i === big ? t.accent : t.muted; c.globalAlpha = g; dot(c, X(d[i]), y, 16, col); tx(c, t, nm, X(d[i]), y - 34, 42, col, { w: 800, al: "center" }); });
      c.globalAlpha = a(0.58); tx(c, t, nt[1], W / 2 + 60, y + 78, 36, t.ink, { w: 700, al: "center", max: W - 240 }); c.globalAlpha = 1;
    }
    [0, 1].forEach((k) => {
      const g = a(0.68 + k * 0.1); if (g <= 0) return;
      const x0 = 60 + k * 450, base = 770, bw = 62; c.globalAlpha = g; box(c, x0 - 20, 540, 410, 300, 22, mixHex(t.bg, k ? t.accent : t.muted, 0.1), k ? t.accent : rgba(t.muted, 0.6), 4);
      K.forEach((_, i) => { const v = k ? Math.max(Pr[i], 0.012) : i ? 0 : 1; box(c, x0 + 22 + i * (bw + 26), base - 150 * v * g, bw, Math.max(5, 150 * v * g), 8, k ? t.accent : t.accent2); });
      tx(c, t, nt[2 + k], x0 + 185, 592, 34, k ? t.accent : t.ink, { w: 800, al: "center", max: 380 }); tx(c, t, K.join("  "), x0 + 185, base + 48, 30, t.muted, { w: 700, al: "center", max: 380 }); c.globalAlpha = 1;
    });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ a student matches a teacher's chances for the next word; then a distilled model's size, speed and kept score
const DistShrink: React.FC<DP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, N = lab({ labels: s.names }, ["BERT", "DistilBERT", "Teacher", "Student"]), nt = lab({ labels: s.notes }, ["smaller", "faster", "of the score kept"]);
  const words = s.words?.length ? s.words : ["blue", "clear", "grey"], prompt = s.prompt ?? "The sky is", st = s.stats?.length === 3 ? s.stats : [40, 60, 97], wp = [0.7, 0.2, 0.1];
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), m = ease(seg(f, dur, 0.16, 0.36));
    c.globalAlpha = a(0.02); box(c, 40, 20, W - 80, 96, 22, PAPER); tx(c, t, `${prompt} ___`, W / 2, 86, 50, DARK, { w: 800, al: "center", max: W - 140 });
    [0, 1].forEach((k) => { const x0 = 40 + k * 450; c.globalAlpha = a(0.06 + k * 0.06); tx(c, t, N[2 + k], x0, 176, 36, k ? t.accent2 : t.accent, { w: 800 });
      words.slice(0, 3).forEach((w, i) => { const y = 228 + i * 62, v = k ? 1 / 3 + (wp[i] - 1 / 3) * m : wp[i]; tx(c, t, w, x0, y + 12, 36, t.ink, { w: 700, max: 120 }); box(c, x0 + 130, y - 18, 280 * v, 36, 10, k ? t.accent2 : t.accent); }); });
    c.globalAlpha = a(0.44) * 0.6; line(c, [[40, 430], [W - 40, 430]], t.muted, 3, [10, 12]); c.globalAlpha = 1;
    const tile = (k: number, at: number, big: string, small: string, pic: (x: number, y: number, g: number) => void) => { const g = a(at); if (g <= 0) return; const x = 30 + k * 300; c.globalAlpha = g; box(c, x, 460, 280, 380, 24, mixHex(t.bg, t.accent, 0.08), rgba(t.accent, 0.5), 4); pic(x + 140, 590, ease(seg(f, dur, at + 0.02, at + 0.14))); tx(c, t, big, x + 140, 762, 64, t.accent2, { w: 800, al: "center" }); tx(c, t, small, x + 140, 812, 32, t.ink, { w: 700, al: "center", max: 256 }); c.globalAlpha = 1; };
    tile(0, 0.5, `${st[0]}%`, nt[0], (x, y, g) => { const sd = 110, s2 = sd * Math.sqrt(1 - (st[0] / 100) * g); box(c, x - 120, y - sd / 2, sd, sd, 14, rgba(t.accent, 0.3), t.accent, 4); box(c, x + 120 - s2, y + sd / 2 - s2, s2, s2, 14, rgba(t.accent2, 0.35), t.accent2, 4); });
    tile(1, 0.64, `${st[1]}%`, nt[1], (x, y, g) => { [0, 1].forEach((k) => { const yy = y - 34 + k * 68, u = clamp01(g * (k ? 1 : 1 / (1 + st[1] / 100))); line(c, [[x - 110, yy], [x + 110, yy]], rgba(t.muted, 0.4), 8); dot(c, x - 110 + 220 * u, yy, 18, k ? t.accent2 : t.accent); }); });
    tile(2, 0.8, `${st[2]}%`, nt[2], (x, y, g) => { c.beginPath(); c.arc(x, y, 74, 0, Math.PI * 2); c.strokeStyle = rgba(t.muted, 0.3); c.lineWidth = 26; c.setLineDash([]); c.stroke(); c.beginPath(); c.arc(x, y, 74, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (st[2] / 100) * g); c.strokeStyle = OK; c.lineCap = "butt"; c.stroke(); c.lineCap = "round"; });
    c.globalAlpha = a(0.5); tx(c, t, N[0], 95, 500, 30, t.accent, { w: 800, al: "center", max: 130 }); tx(c, t, N[1], 222, 500, 30, t.accent2, { w: 800, al: "center", max: 130 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.45} H={H} draw={draw} />;
};
const DIST = { open: DistOpen, chances: DistChances, hard: DistHard, match: DistMatch, clues: DistClues, shrink: DistShrink };
const DistillScene: React.FC<DP> = (p) => { const V = DIST[p.s.mode] ?? DistOpen; return <V {...p} />; };

// ---------- a model as three sections; the middle one can be run again ----------
const rings = (c: C, x: number, y: number, n: number, col: string, r = 26) => { for (let k = 0; k < n; k++) { c.beginPath(); c.arc(x, y, r + k * 13, 0.5, Math.PI * 2 - 0.2); c.strokeStyle = col; c.lineWidth = 6; c.setLineDash([]); c.stroke(); } };

// ================================================================ a question goes in, circles the middle section several times while a counter climbs, and a word comes out
const LoopOpen: React.FC<LP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 800, n = s.loops ?? 4, L = lab(s, ["Start", "Middle section", "End", "Loop", "More loops, same size"]);
  const draw = (c: C) => {
    const cy = 440, cx = W / 2, R = 150, go = seg(f, dur, 0.04, 0.16), lp = seg(f, dur, 0.16, 0.76) * n, k = Math.min(n, Math.floor(lp) + 1), out = seg(f, dur, 0.76, 0.9);
    box(c, 24, cy - 190, W - 48, 380, 34, mixHex(t.bg, t.accent, 0.06), rgba(t.accent, 0.45), 4); if (s.name) tx(c, t, s.name, 60, cy - 204 + 60, 38, t.accent, { w: 800 });
    [[70, 150, L[0]], [cx - 150, 300, L[1]], [W - 220, 150, L[2]]].forEach(([x, w, str], i) => { const mid = i === 1; if (mid && lp > 0 && out <= 0) glow(c, t.accent2, 12 + 14 * pulse); box(c, x as number, cy - (mid ? 90 : 60), w as number, mid ? 180 : 120, 22, mixHex(t.bg, mid ? t.accent2 : t.accent, 0.22), mid ? t.accent2 : t.accent, 5); noGlow(c); tx(c, t, str as string, (x as number) + (w as number) / 2, cy + (mid ? 132 : 104), 34, t.ink, { w: 800, al: "center", max: (w as number) + 60 }); });
    arrow(c, 226, cy, cx - 160, cy, t.ink, 5); arrow(c, cx + 156, cy, W - 230, cy, t.ink, 5);
    c.beginPath(); c.arc(cx, cy - 90, R * 0.72, Math.PI * 0.95, Math.PI * 2.05); c.strokeStyle = rgba(t.accent2, 0.85); c.lineWidth = 7; c.setLineDash([16, 12]); c.stroke(); c.setLineDash([]);
    const ang = Math.PI * 0.5 + (lp % 1) * Math.PI * 2, r2 = R * 0.72;
    const [px, py] = go < 1 ? [100 + (cx - 100) * ease(go), cy] : out > 0 ? [cx + (W - 150 - cx) * ease(out), cy] : [cx + Math.cos(ang) * r2, cy - 90 + Math.sin(ang) * r2 * (Math.sin(ang) > 0 ? 1 : 1)];
    glow(c, t.accent2, 20); dot(c, px, py, 20, "#ffffff"); noGlow(c);
    if (lp > 0) { tx(c, t, `${L[3]} ${k}`, cx, 110, 70, t.accent2, { w: 800, al: "center" }); for (let i = 0; i < n; i++) dot(c, cx - (n - 1) * 24 + i * 48, 160, 13, i < k ? t.accent2 : rgba(t.muted, 0.35)); }
    c.globalAlpha = seg(f, dur, 0.84, 0.92); tx(c, t, L[4], cx, 720, 46, t.ink, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ every loop lights up the very same grid of settings: the size meter stays where it is while the work meter grows
const LoopSame: React.FC<LP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 760, n = s.loops ?? 4, L = lab(s, ["Model size", "Work per word", "unchanged", "1 loop costs the same as an ordinary model", "Loop", "The same settings"]);
  const nums = useMemo(() => { const r = rand(2024); return Array.from({ length: 20 }, () => (r() * 2 - 1).toFixed(2)); }, []);
  const draw = (c: C) => {
    const lp = seg(f, dur, 0.06, 0.74) * n, k = Math.min(n, Math.floor(lp) + 1), sweep = lp >= n ? 2 : lp % 1, gx = 40, gy = 150, cw = 116, chh = 84;
    tx(c, t, L[5], gx + 232, 60, 38, t.accent2, { w: 800, al: "center", max: 460 }); tx(c, t, `${L[4]} ${k}`, gx + 232, 116, 44, t.ink, { w: 800, al: "center" });
    box(c, gx - 14, gy - 14, cw * 4 + 28, chh * 5 + 28, 22, mixHex(t.bg, t.accent2, 0.1), t.accent2, 5);
    nums.forEach((v, i) => { const col = i % 4, row = Math.floor(i / 4), on = clamp01(1 - Math.abs(sweep * 6 - 0.5 - row) / 1.2); box(c, gx + col * cw + 5, gy + row * chh + 5, cw - 10, chh - 10, 12, mixHex(mixHex(t.bg, t.accent2, 0.14), t.accent2, 0.6 * on)); tx(c, t, v, gx + col * cw + cw / 2, gy + row * chh + 54, 32, on > 0.5 ? DARK : t.ink, { w: 700, mono: true, al: "center" }); });
    const mx = 570, mw = 330;
    tx(c, t, L[0], mx, 200, 38, t.ink, { w: 800 }); box(c, mx, 222, mw, 44, 12, rgba(t.muted, 0.18)); box(c, mx, 222, mw * 0.25, 44, 12, t.accent); tx(c, t, L[2], mx + mw, 312, 36, t.accent, { w: 800, al: "right" });
    tx(c, t, L[1], mx, 420, 38, t.ink, { w: 800 }); box(c, mx, 442, mw, 44, 12, rgba(t.muted, 0.18)); box(c, mx, 442, mw * 0.25 * Math.min(n, lp >= n ? n : Math.floor(lp) + (lp % 1)), 44, 12, t.accent2); tx(c, t, `${k}×`, mx + mw, 536, 48, t.accent2, { w: 800, al: "right" });
    c.globalAlpha = seg(f, dur, 0.8, 0.88); tx(c, t, L[3], W / 2, 700, 38, t.ink, { w: 700, al: "center", max: W - 50 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ the same model twice: with more loops it is the teacher, with fewer the student; the student writes an answer and the teacher scores every word
const LoopSelf: React.FC<LP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 800, n = s.loops ?? 4, L = lab(s, ["Teacher", "Student", "The same model", "Student's answer", "Teacher's score for each word", "loops", "loop"]);
  const words = s.words?.length ? s.words : ["The", "total", "is", "twelve", "dollars"], sc = s.scores?.length ? s.scores : [0.9, 0.8, 0.9, 0.3, 0.7];
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06));
    [0, 1].forEach((k) => { const x = k ? 560 : 40, col = k ? t.accent2 : t.accent, g = a(0.02 + k * 0.08); c.globalAlpha = g; box(c, x, 90, 340, 250, 26, mixHex(t.bg, col, 0.14), col, 5); rings(c, x + 96, 216, k ? 1 : n, col); tx(c, t, L[k], x + 170, 64, 44, col, { w: 800, al: "center", max: 340 }); tx(c, t, k ? `1 ${L[6]}` : `${n} ${L[5]}`, x + 250, 232, 44, t.ink, { w: 800, al: "center", max: 160 }); if (s.name) tx(c, t, s.name, x + 170, 322, 30, t.muted, { w: 700, al: "center", max: 300 }); });
    c.globalAlpha = a(0.3); tx(c, t, "=", W / 2, 236, 90, t.ink, { w: 800, al: "center" }); tx(c, t, L[2], W / 2, 400, 38, t.ink, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
    const w0 = 60, ww = (W - 120) / words.length, y = 690;
    c.globalAlpha = a(0.6); tx(c, t, L[3], W / 2, 776, 36, t.accent2, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
    words.forEach((w, i) => {
      const g = a(0.62 + i * 0.035), sg = a(0.78 + i * 0.035), low = sc[i] < 0.5, x = w0 + i * ww; if (g <= 0) return;
      c.globalAlpha = g; box(c, x + 6, y - 48, ww - 12, 76, 16, PAPER, sg > 0 && low ? BAD : undefined, 6); tx(c, t, w, x + ww / 2, y + 4, 40, DARK, { w: 800, al: "center", max: ww - 30 });
      if (sg > 0) { c.globalAlpha = sg; if (low) glow(c, BAD, 8 + 8 * pulse); box(c, x + 22, y - 138, ww - 44, 60, 14, mixHex(t.bg, low ? BAD : OK, 0.3), low ? BAD : OK, 4); noGlow(c); tx(c, t, sc[i].toFixed(1), x + ww / 2, y - 94, 38, t.ink, { w: 800, mono: true, al: "center" }); }
      c.globalAlpha = 1;
    });
    c.globalAlpha = a(0.8); line(c, [[210, 344], [210, 470], [W - 80, 470], [W - 80, 490]], rgba(t.accent, 0.7), 5, [10, 10]); tx(c, t, L[4], W / 2, 530, 36, t.accent, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};
// ================================================================ an ordinary model does the same work for every word; this one has a selector for 1 to n loops, and its work grows with the choice
const LoopChoose: React.FC<LP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 780, n = s.loops ?? 4, L = lab(s, ["Most chat models: fixed work per word", "You choose the loops", "Work per word"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), picks = [1, 2, n], sel = picks[Math.min(2, Math.floor(seg(f, dur, 0.52, 0.98) * 3))], u = (f / 50) % 1;
    const lane = (y: number, col: string, loops: number) => { line(c, [[60, y], [W - 60, y]], rgba(t.muted, 0.5), 5); box(c, W / 2 - 110, y - 60, 220, 120, 22, mixHex(t.bg, col, 0.2), col, 5); rings(c, W / 2, y, loops, col, 14); glow(c, col, 14); dot(c, 60 + u * (W - 120), y, 15, "#ffffff"); noGlow(c); };
    c.globalAlpha = a(0.02); tx(c, t, L[0], W / 2, 60, 38, t.ink, { w: 800, al: "center", max: W - 60 }); lane(170, t.accent, 1);
    c.globalAlpha = a(0.4); tx(c, t, s.name ? `${s.name}: ${L[1]}` : L[1], W / 2, 330, 40, t.accent2, { w: 800, al: "center", max: W - 60 }); lane(440, t.accent2, sel);
    for (let k = 1; k <= n; k++) { const on = k === sel, x = W / 2 + (k - (n + 1) / 2) * 120; if (on) glow(c, t.accent2, 12 + 10 * pulse); box(c, x - 48, 548, 96, 84, 20, on ? t.accent2 : mixHex(t.bg, t.accent2, 0.14), t.accent2, 5); noGlow(c); tx(c, t, String(k), x, 608, 50, on ? DARK : t.ink, { w: 800, al: "center" }); }
    tx(c, t, L[2], 60, 712, 36, t.ink, { w: 800 }); box(c, 330, 682, 500, 40, 12, rgba(t.muted, 0.18)); box(c, 330, 682, (500 * sel) / n, 40, 12, t.accent2); tx(c, t, `${sel}×`, W - 40, 716, 44, t.accent2, { w: 800, al: "right" }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ the same model with more loops teaches itself with one loop, and the one-loop score rises from the first number to the second
const LoopGain: React.FC<LP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 800, n = s.loops ?? 4, st = s.stats?.length === 2 ? s.stats : [38.5, 43.3];
  const L = lab(s, ["Teacher", "Student", "Before", "After", "Average score, 1 loop", "loops", "loop"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.06)), g = ease(seg(f, dur, 0.62, 0.8));
    [0, 1].forEach((k) => { const x = k ? 560 : 40, col = k ? t.accent2 : t.accent; c.globalAlpha = a(0.03 + k * 0.1); box(c, x, 80, 340, 210, 26, mixHex(t.bg, col, 0.14), col, 5); rings(c, x + 96, 186, k ? 1 : n, col, 20); tx(c, t, L[k], x + 170, 56, 42, col, { w: 800, al: "center", max: 340 }); tx(c, t, k ? `1 ${L[6]}` : `${n} ${L[5]}`, x + 250, 200, 42, t.ink, { w: 800, al: "center", max: 160 }); });
    c.globalAlpha = a(0.2); for (let k = 0; k < 3; k++) { const u = (f / 36 + k / 3) % 1; dot(c, 395 + u * 150, 186, 9, rgba(t.accent, Math.sin(u * Math.PI))); } line(c, [[392, 186], [548, 186]], rgba(t.ink, 0.5), 4); line(c, [[532, 172], [550, 186], [532, 200]], t.ink, 5);
    c.globalAlpha = a(0.46); tx(c, t, L[4], W / 2, 410, 40, t.ink, { w: 800, al: "center", max: W - 60 });
    [0, 1].forEach((k) => { const y = 500 + k * 130, v = k ? st[0] + (st[1] - st[0]) * g : st[0], bw = W - 380; c.globalAlpha = a(0.5 + k * 0.1); tx(c, t, L[2 + k], 40, y + 16, 42, k ? t.accent2 : t.muted, { w: 800, max: 170 }); box(c, 220, y - 26, bw, 52, 14, rgba(t.muted, 0.18)); if (k && g >= 1) glow(c, t.accent2, 8 + 10 * pulse); box(c, 220, y - 26, (bw * v) / 100, 52, 14, k ? t.accent2 : t.muted); noGlow(c); tx(c, t, v.toFixed(1), W - 30, y + 18, 50, t.ink, { w: 800, mono: true, al: "right" }); });
    c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.55} H={H} draw={draw} />;
};
const LOOP = { open: LoopOpen, same: LoopSame, self: LoopSelf, choose: LoopChoose, gain: LoopGain };
const LoopScene: React.FC<LP> = (p) => { const V = LOOP[p.s.mode] ?? LoopOpen; return <V {...p} />; };

const VIEWS45 = { ...VIEWS4, distill: DistillScene, loop: LoopScene, ...VIEWS6 } as Record<string, React.FC<{ s: never; dur: number }>>;
export type Scene45 = Scene4 | Scene5 | Scene6;
export const isScene4 = (type: string) => type in VIEWS45;
export const Scene4View: React.FC<{ scene: Scene45; dur: number }> = ({ scene, dur }) => { const V = VIEWS45[scene.type] as unknown as React.FC<{ s: Scene45; dur: number }>; return <V s={scene} dur={dur} />; };
