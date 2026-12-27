// Scenes built for the 2026-12-24 set (owner, 2026-12-25: pictures must show the line's own idea). Same rules as scenes3.tsx:
// computed, seeded, driven by the scene's own settings. Two families drawn with small cubes: `voxel` (a CT scan) and `world` (a 3D place).
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { clamp01, ease, easeOut, rand, useBeatPulse, useT } from "./ctx";
import { W, dot, glow, noGlow, rgba } from "./sims";
import { BAD, C, Shell, box, cross, line, tick, tx } from "./scenes2";
import type { Theme } from "./themes";

export type Scene4 =
  | { type: "voxel"; mode: "stack" | "pixel" | "scan" | "cut" | "count" | "model" | "recap"; labels?: string[]; cutoff?: number; caption?: string }
  | { type: "world"; mode: "photo" | "views" | "layout" | "denoise" | "sources" | "edit"; labels?: string[]; items?: { text: string; shape: string }[]; caption?: string };
type VP = { s: Extract<Scene4, { type: "voxel" }>; dur: number };
type WP = { s: Extract<Scene4, { type: "world" }>; dur: number };

/** mixes two colours given as #hex or rgb(...) (mixHex in sims.tsx reads hex only, and returns rgb) */
const chan = (k: string): number[] => (k[0] === "#" ? [1, 3, 5].map((i) => parseInt(k.slice(i, i + 2), 16)) : (k.match(/[\d.]+/g) ?? ["0", "0", "0"]).slice(0, 3).map(Number));
export const mixHex = (a: string, b: string, q: number) => { const A = chan(a), B = chan(b), u = clamp01(q); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * u)).join(",")})`; };
export const seg = (f: number, dur: number, a: number, b: number) => clamp01((f - a * dur) / Math.max(1, (b - a) * dur));
export const lab = (s: { labels?: string[] }, d: string[]) => d.map((x, i) => s.labels?.[i] || x);
const DARK = "#12233d";
type Proj = (x: number, y: number, z: number) => [number, number];
const isoP = (ox: number, oy: number, u: number): Proj => (x, y, z) => [ox + (x - y) * u * 0.866, oy + (x + y) * u * 0.5 - z * u];
const poly = (c: C, pts: number[][], fill?: string, stroke?: string, lw = 1.2) => {
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.setLineDash([]); c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
};
/** one small block standing on (x, y, z): its top and the two sides that face the viewer */
const cube = (c: C, P: Proj, x: number, y: number, z: number, col: string, o: { h?: number; a?: number; edge?: string; s?: number } = {}) => {
  const h = o.h ?? 1, s = o.s ?? 1, a0 = c.globalAlpha, a = o.a ?? 1;
  if (h <= 0 || a <= 0) return;
  c.globalAlpha = a0 * a;
  const x1 = x + s, y1 = y + s, z1 = z + h;
  poly(c, [P(x, y1, z1), P(x1, y1, z1), P(x1, y1, z), P(x, y1, z)], col, o.edge);
  poly(c, [P(x1, y, z1), P(x1, y1, z1), P(x1, y1, z), P(x1, y, z)], mixHex(col, "#000000", 0.3), o.edge);
  poly(c, [P(x, y, z1), P(x1, y, z1), P(x1, y1, z1), P(x, y1, z1)], mixHex(col, "#ffffff", 0.22), o.edge);
  c.globalAlpha = a0;
};

// ---------- a made-up chest, seen from above: the value a CT scan would give at each spot, in Hounsfield units ----------
const hu = (u: number, v: number, w = 0.5): number => {
  const e = (u / 0.94) ** 2 + (v / 0.74) ** 2;
  if (e > 1) return -1000; // air around the body
  if (u * u + (v - 0.46) ** 2 < 0.03) return 700; // spine
  if (e > 0.72 && v < 0.5 && Math.sin(Math.atan2(v, u) * 9 + w * 5) > -0.1) return 500; // ribs
  if (Math.abs(u) < 0.1 && v < -0.52) return 500; // breastbone
  for (const k of [-1, 1]) if (((u - k * 0.45) / 0.3) ** 2 + ((v + 0.04) / 0.42) ** 2 < 1) return k > 0 && (u - 0.5) ** 2 + (v + 0.1) ** 2 < 0.012 && Math.abs(w - 0.5) < 0.25 ? 40 : -800; // lungs, one with a small spot
  return 40; // soft tissue
};
const grey = (h: number) => mixHex("#0a1526", "#f4f8ff", clamp01((h + 1000) / 1700));
const bodyCells = (N: number, S: number) => {
  const out: { x: number; y: number; k: number; h: number }[] = [];
  for (let k = 0; k < S; k++) for (let d = 0; d < 2 * N - 1; d++) for (let x = Math.max(0, d - N + 1); x <= Math.min(d, N - 1); x++) {
    const y = d - x, h = hu(((x + 0.5) / N) * 2 - 1, ((y + 0.5) / N) * 2 - 1, S > 1 ? k / (S - 1) : 0.5);
    if (h > -1000) out.push({ x, y, k, h });
  }
  return out;
};

// ================================================================ flat slices drop in one by one and close up into one solid 3D picture
const VoxStack: React.FC<VP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 940, S = 9, L = lab(s, ["X-ray slices", "One 3D picture"]);
  const cells = useMemo(() => bodyCells(14, S), []);
  const draw = (c: C) => {
    const close = ease(seg(f, dur, 0.62, 0.9)), gap = 2 - 1 * close, P = isoP(W / 2, 560 - 60 * close, 26);
    for (const q of cells) { const a = seg(f, dur, 0.03 + 0.055 * q.k, 0.11 + 0.055 * q.k); if (a > 0) cube(c, P, q.x, q.y, q.k * gap + (1 - easeOut(a)) * 5, grey(q.h), { a, h: 0.92 }); }
    c.globalAlpha = 1 - close; tx(c, t, L[0], W / 2, 64, 50, t.ink, { w: 800, al: "center", max: W - 60 });
    c.globalAlpha = close; tx(c, t, L[1], W / 2, 64, 54, t.accent2, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ a photo's flat squares become blocks, the blocks fill a box, and one block is shown with its size and its number
const photoCol = (i: number, j: number, n: number) => { // a made-up photo: sky, sun and a hill
  const u = (i + 0.5) / n, v = (j + 0.5) / n;
  if ((u - 0.72) ** 2 + (v - 0.22) ** 2 < 0.012) return "#ffd75e";
  if (v > 0.62 - 0.2 * Math.sin(u * 3.1)) return mixHex("#2f9460", "#7bd6a5", clamp01((v - 0.45) * 1.2 + (((i * 7 + j * 13) % 5) / 5) * 0.3));
  return mixHex("#4c9bf5", "#cfe6ff", clamp01(v * 1.5 + (((i * 5 + j * 3) % 4) / 4) * 0.12));
};
const VoxPixel: React.FC<VP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 840, n = 30, fx = 15, fy = 13, M = 6;
  const L = lab(s, ["Pixels: flat squares", "Blocks filling a box", "About 1 mm wide", "One number: how dense"]);
  const draw = (c: C) => {
    const flat = 1 - seg(f, dur, 0.17, 0.21), edge = rgba("#07111f", 0.55);
    if (flat > 0) {
      const cs = 18 + 62 * ease(seg(f, dur, 0.01, 0.14)), S0 = 560, x0 = (W - S0) / 2, y0 = 130;
      c.save(); c.globalAlpha = flat; c.beginPath(); c.rect(x0, y0, S0, S0); c.clip();
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const X = x0 + S0 / 2 + (i - fx) * cs, Y = y0 + S0 / 2 + (j - fy) * cs;
        if (X < x0 - cs || X > x0 + S0 + cs || Y < y0 - cs || Y > y0 + S0 + cs) continue;
        c.fillStyle = photoCol(i, j, n); c.fillRect(X - cs / 2, Y - cs / 2, cs + 0.6, cs + 0.6);
        if (cs > 44) { c.strokeStyle = edge; c.lineWidth = 2; c.strokeRect(X - cs / 2, Y - cs / 2, cs, cs); }
      }
      c.restore(); c.globalAlpha = flat; box(c, x0, y0, S0, S0, 6, "rgba(0,0,0,0)", "#ffffff", 6);
      tx(c, t, L[0], W / 2, 84, 48, t.ink, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
      return;
    }
    const P = isoP(330, 440, 44), toGrey = seg(f, dur, 0.44, 0.54);
    const val = (x: number, y: number, z: number) => hu(-0.6 + x * 0.22, -0.3 + y * 0.15, z / 5);
    for (let z = 0; z < M; z++) {
      const a = z === M - 1 ? 1 : seg(f, dur, 0.3 + (M - 2 - z) * 0.03, 0.34 + (M - 2 - z) * 0.03);
      if (a <= 0) continue;
      for (let d = 0; d < 2 * M - 1; d++) for (let x = Math.max(0, d - M + 1); x <= Math.min(d, M - 1); x++) {
        const y = d - x, up = z < M - 1 ? 1 : Math.max(0.05, x === 3 && y === 3 ? easeOut(seg(f, dur, 0.2, 0.25)) : easeOut(seg(f, dur, 0.25, 0.3)));
        cube(c, P, x, y, z + (z === M - 1 ? 0 : 0) + (1 - easeOut(a)) * -1.5, mixHex(photoCol(fx - 3 + x, fy - 3 + y, n), grey(val(x, y, z)), toGrey), { h: up, a, edge });
      }
    }
    tx(c, t, L[1], 330, 100, 44, t.ink, { w: 800, al: "center", max: 600 });
    const a1 = seg(f, dur, 0.56, 0.64), a2 = seg(f, dur, 0.72, 0.8), hv = val(5, 5, 5);
    if (a1 > 0) {
      c.globalAlpha = a1; glow(c, t.accent2, 14 + 10 * pulse);
      cube(c, P, 5, 5, 5, grey(hv), { edge: t.accent2 }); noGlow(c);
      const P2 = isoP(770, 420, 112), [sx, sy] = P(6, 5.5, 5.5);
      line(c, [[sx, sy], [690, 430]], rgba(t.accent2, 0.8), 4, [10, 10]);
      cube(c, P2, 0, 0, 0, grey(hv), { edge: t.accent2 });
      const [ax, ay] = P2(0, 1, 0), [bx, by] = P2(1, 1, 0);
      line(c, [[ax - 8, ay + 26], [bx - 8, by + 26]], t.ink, 4); line(c, [[ax - 8, ay + 12], [ax - 8, ay + 40]], t.ink, 4); line(c, [[bx - 8, by + 12], [bx - 8, by + 40]], t.ink, 4);
      tx(c, t, L[2], 770, 640, 38, t.ink, { w: 800, al: "center", max: 330 });
      c.globalAlpha = a2; tx(c, t, String(hv), 770, 382, 62, DARK, { w: 800, al: "center" });
      tx(c, t, L[3], 770, 240, 36, t.accent2, { w: 800, al: "center", max: 330 }); c.globalAlpha = 1;
    }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.84} H={H} draw={draw} />;
};

// ================================================================ an X-ray source circles a body; the slice is really rebuilt from the measurements, angle by angle; slices stack; a block of 10 x 10 x 10 is counted
const VoxScan: React.FC<VP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 800, L = lab(s, ["X-rays from many angles", "The computer builds a slice", "Slices stacked", "voxels"]);
  const R = useMemo(() => {
    const N = 28, A = 48, D = 43, span = 2.8, img = new Float32Array(N * N), snaps: Float32Array[] = [], acc = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) img[j * N + i] = (hu(((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1) + 1000) / 1000;
    const at = (x: number, y: number) => { const i = Math.floor(((x + 1) / 2) * N), j = Math.floor(((y + 1) / 2) * N); return i < 0 || j < 0 || i >= N || j >= N ? 0 : img[j * N + i]; };
    for (let a = 0; a < A; a++) {
      const th = (a / A) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), p = new Float32Array(D), q = new Float32Array(D);
      for (let d = 0; d < D; d++) { const sv = (d / (D - 1)) * span - span / 2; let sum = 0; for (let k = 0; k < 60; k++) { const tt = (k / 59) * span - span / 2; sum += at(sv * cs - tt * sn, sv * sn + tt * cs); } p[d] = sum; } // what the detectors measure at this angle
      for (let d = 0; d < D; d++) { let v = p[d] * 0.25; for (let m = 1; m < D; m += 2) { const w = -1 / (Math.PI * Math.PI * m * m); if (d - m >= 0) v += p[d - m] * w; if (d + m < D) v += p[d + m] * w; } q[d] = v; } // the standard sharpening filter
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dd = (((((i + 0.5) / N) * 2 - 1) * cs + (((j + 0.5) / N) * 2 - 1) * sn + span / 2) / span) * (D - 1), d0 = Math.floor(dd); if (d0 >= 0 && d0 < D - 1) acc[j * N + i] += q[d0] * (1 - (dd - d0)) + q[d0 + 1] * (dd - d0); } // smeared back across the slice
      snaps.push(Float32Array.from(acc));
    }
    let lo = 1e9, hi = -1e9; acc.forEach((v) => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    return { N, A, img, snaps, lo, hi, small: bodyCells(10, 6) };
  }, []);
  const draw = (c: C) => {
    const turn = seg(f, dur, 0.02, 0.48), k = Math.min(R.A - 1, Math.floor(turn * R.A)), th = turn * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), cx = 240, cy = 300, rad = 205, N = R.N;
    tx(c, t, L[0], cx, 46, 34, t.ink, { w: 800, al: "center", max: 450 }); tx(c, t, L[1], 700, 46, 34, t.ink, { w: 800, al: "center", max: 440 });
    c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.strokeStyle = rgba(t.muted, 0.5); c.lineWidth = 5; c.setLineDash([]); c.stroke();
    const side = 270, q = side / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (R.img[j * N + i] > 0) { c.fillStyle = grey(R.img[j * N + i] * 1000 - 1000); c.fillRect(cx - side / 2 + i * q, cy - side / 2 + j * q, q + 0.5, q + 0.5); }
    const sx = cx + rad * sn, sy = cy - rad * cs, phi = Math.atan2(cs, -sn);
    if (turn < 1) for (let m = -4; m <= 4; m++) line(c, [[sx, sy], [cx + rad * Math.cos(phi + m * 0.14), cy + rad * Math.sin(phi + m * 0.14)]], rgba(t.accent2, 0.35), 3);
    c.beginPath(); c.arc(cx, cy, rad, phi - 0.62, phi + 0.62); c.strokeStyle = t.accent; c.lineWidth = 16; c.stroke();
    glow(c, t.accent2, 22); dot(c, sx, sy, 17, t.accent2); noGlow(c);
    const rs = 330, rx = 535, ry = 135, rq = rs / N, snap = R.snaps[k];
    box(c, rx - 8, ry - 8, rs + 16, rs + 16, 10, "#07111f", rgba(t.accent, 0.6), 4);
    if (turn > 0) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { c.fillStyle = mixHex("#0a1526", "#f4f8ff", clamp01(((snap[j * N + i] * R.A) / (k + 1) - R.lo) / (R.hi - R.lo))); c.fillRect(rx + i * rq, ry + j * rq, rq + 0.5, rq + 0.5); }
    const a2 = seg(f, dur, 0.5, 0.56);
    if (a2 > 0) {
      c.globalAlpha = a2; tx(c, t, L[2], 170, 580, 34, t.ink, { w: 800, al: "center", max: 320 }); c.globalAlpha = 1;
      const Pm = isoP(170, 690, 9);
      for (const v of R.small) { const a = seg(f, dur, 0.5 + 0.025 * v.k, 0.54 + 0.025 * v.k); if (a > 0) cube(c, Pm, v.x, v.y, v.k * 1.5 + (1 - easeOut(a)) * 4, grey(v.h), { a, h: 0.9 }); }
    }
    const layers = Math.floor(seg(f, dur, 0.68, 0.92) * 10 + 0.001);
    if (seg(f, dur, 0.66, 0.68) > 0) {
      const Pb = isoP(520, 640, 12), ed = rgba("#07111f", 0.6);
      for (let z = 0; z < layers; z++) for (let d = 0; d < 19; d++) for (let x = Math.max(0, d - 9); x <= Math.min(d, 9); x++) { const y = d - x; if (z === layers - 1 || x === 9 || y === 9) cube(c, Pb, x, y, z, mixHex(t.accent, "#ffffff", ((x + y + z) % 2) * 0.16), { edge: ed }); }
      tx(c, t, "10 × 10 × 10", 790, 610, 38, t.muted, { w: 700, al: "center" });
      tx(c, t, (layers * 100).toLocaleString("en-US"), 790, 690, 70, t.accent2, { w: 800, al: "center" });
      tx(c, t, L[3], 790, 740, 36, t.ink, { w: 700, al: "center", max: 280 });
    }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.7} H={H} draw={draw} />;
};

// ================================================================ a slice on the Hounsfield scale: air, water and bone are placed on it, then a cutoff slides up and only bone is left
const VoxCut: React.FC<VP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 850, N = 30, cutoff = s.cutoff ?? 300;
  const L = lab(s, ["Air", "Water", "Bone", "Bone only", "Hounsfield units", "Cutoff"]);
  const img = useMemo(() => Array.from({ length: N * N }, (_, m) => hu((((m % N) + 0.5) / N) * 2 - 1, ((Math.floor(m / N) + 0.5) / N) * 2 - 1)), []);
  const draw = (c: C) => {
    const x0 = 80, x1 = 860, sy = 150, hx = (h: number) => x0 + (clamp01((h + 1000) / 2000)) * (x1 - x0), side = 500, gx = (W - side) / 2, gy = 290, q = side / N;
    const aS = seg(f, dur, 0.18, 0.26), cutT = seg(f, dur, 0.68, 0.86), cv = -1000 + (cutoff + 1000) * ease(cutT), done = seg(f, dur, 0.88, 0.94);
    for (let m = 0; m < N * N; m++) {
      const h = img[m], keep = h >= cv || cutT <= 0;
      c.globalAlpha = keep ? 1 : 0.1; c.fillStyle = keep && done > 0 ? mixHex(grey(h), t.accent2, 0.75 * done) : grey(h);
      c.fillRect(gx + (m % N) * q, gy + Math.floor(m / N) * q, q + 0.5, q + 0.5);
    }
    c.globalAlpha = 1; box(c, gx - 6, gy - 6, side + 12, side + 12, 8, "rgba(0,0,0,0)", rgba(t.accent, 0.5), 3);
    c.globalAlpha = aS; tx(c, t, L[4], W / 2, 50, 38, t.muted, { w: 700, al: "center", max: W - 60 });
    for (let m = 0; m < 60; m++) { c.fillStyle = grey(-1000 + (m / 59) * 2000); c.fillRect(x0 + (m / 60) * (x1 - x0), sy - 16, (x1 - x0) / 60 + 0.6, 32); }
    box(c, x0, sy - 16, x1 - x0, 32, 6, "rgba(0,0,0,0)", t.ink, 3); c.globalAlpha = 1;
    const probes: [number, number, number, string, number][] = [[0.36, 1, 1, `${L[0]} −1000`, -1000], [0.44, 15, 9, `${L[1]} 0`, 0], [0.52, 15, 21, L[2], 700]];
    probes.forEach(([at, i, j, str, h], m) => {
      const a = seg(f, dur, at, at + 0.06); if (a <= 0) return;
      const px = gx + (i + 0.5) * q, py = gy + (j + 0.5) * q, col = [t.accent, "#8affc1", t.accent2][m], hv = m === 1 ? 0 : h, fade = cutT > 0 && h < cv ? 0.25 : 1;
      c.globalAlpha = a * fade; line(c, [[px, py], [hx(m === 1 ? img[j * N + i] : hv), sy + 20]], rgba(col, 0.75), 3, [8, 8]);
      c.beginPath(); c.arc(px, py, 15, 0, Math.PI * 2); c.strokeStyle = col; c.lineWidth = 5; c.setLineDash([]); c.stroke();
      dot(c, hx(hv), sy, 11, col); line(c, [[hx(hv), sy - 16], [hx(hv), sy - 34]], col, 4);
      tx(c, t, str, m === 0 ? x0 - 20 : hx(hv), sy - 46, 36, col, { w: 800, al: m === 0 ? "left" : "center" }); c.globalAlpha = 1;
    });
    if (cutT > 0) {
      const X = hx(cv); glow(c, BAD, 12 + 10 * pulse); line(c, [[X, sy - 26], [X, sy + 56]], BAD, 7); noGlow(c);
      tx(c, t, `${L[5]} ${Math.round(cv / 10) * 10}`, X, sy + 96, 38, BAD, { w: 800, al: "center" });
    }
    c.globalAlpha = done; tx(c, t, L[3], W / 2, gy + side + 48, 40, t.accent2, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ a spot in the lung is outlined and the voxels inside are counted, on a first scan and on a later one
const VoxCount: React.FC<VP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 760, n = 11, L = lab(s, ["First scan", "Later scan", "voxels inside", "It grew"]);
  const scans = useMemo(() => [2.75, 3.45].map((r, k) => {
    const rnd = rand(77 + k * 5), cells: number[] = [], bg: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { bg.push(rnd()); if (Math.hypot(i - 5 + (rand(i * 31 + j * 17 + 3)() - 0.5) * 0.9, j - 5 + (rand(i * 13 + j * 29 + 9)() - 0.5) * 0.9) < r) cells.push(j * n + i); }
    const inside = new Set(cells), edges: number[][] = [];
    for (const m of cells) { const i = m % n, j = Math.floor(m / n); ([[i, j - 1, 0, 0, 1, 0], [i + 1, j, 1, 0, 1, 1], [i, j + 1, 0, 1, 1, 1], [i - 1, j, 0, 0, 0, 1]] as number[][]).forEach(([a, b, p, q, u, v]) => { if (!inside.has(b * n + a)) edges.push([i + p, j + q, i + u, j + v]); }); }
    return { cells, inside, edges, bg };
  }), []);
  const draw = (c: C) => {
    scans.forEach((S, k) => {
      const b = k * 0.44, a = seg(f, dur, b, b + 0.06), side = 410, x0 = 40 + k * 450, y0 = 110, q = side / n; if (a <= 0) return;
      const eN = Math.round(S.edges.length * seg(f, dur, b + 0.08, b + 0.2)), cnt = Math.round(S.cells.length * seg(f, dur, b + 0.2, b + 0.38));
      c.globalAlpha = a; tx(c, t, L[k], x0 + side / 2, 76, 40, t.ink, { w: 800, al: "center", max: side });
      for (let m = 0; m < n * n; m++) { const on = S.inside.has(m), lit = on && S.cells.indexOf(m) < cnt; c.fillStyle = lit ? mixHex("#c9d6ea", t.accent2, 0.7) : on ? "#c9d6ea" : mixHex("#0d1a30", "#2b4168", S.bg[m]); c.fillRect(x0 + (m % n) * q, y0 + Math.floor(m / n) * q, q - 1.5, q - 1.5); }
      S.edges.slice(0, eN).forEach(([p, r, u, v]) => line(c, [[x0 + p * q, y0 + r * q], [x0 + u * q, y0 + v * q]], BAD, 6));
      if (cnt > 0) { tx(c, t, String(cnt), x0 + side / 2, y0 + side + 76, 66, t.accent2, { w: 800, al: "center" }); tx(c, t, L[2], x0 + side / 2, y0 + side + 124, 36, t.ink, { w: 700, al: "center", max: side }); }
      c.globalAlpha = 1;
    });
    c.globalAlpha = seg(f, dur, 0.88, 0.95); tx(c, t, `${L[3]}: +${scans[1].cells.length - scans[0].cells.length}`, W / 2, 730, 48, BAD, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};
// ================================================================ the whole 3D scan flows into a deep learning model, and one risk score comes out
const VoxModel: React.FC<VP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 780, L = lab(s, ["Whole 3D scan", "Deep learning model", "Risk score"]), cells = useMemo(() => bodyCells(12, 7), []);
  const draw = (c: C) => {
    const P = isoP(170, 420, 17), a1 = easeOut(seg(f, dur, 0.3, 0.4)), v = 0.72 * ease(seg(f, dur, 0.66, 0.86));
    for (const q of cells) cube(c, P, q.x, q.y, q.k, grey(q.h), { h: 0.92 });
    tx(c, t, L[0], 170, 130, 36, t.ink, { w: 800, al: "center", max: 330 });
    c.globalAlpha = a1; for (let k = 0; k < 5; k++) { const u = (f / 40 + k / 5) % 1; c.globalAlpha = a1 * Math.sin(u * Math.PI); box(c, 330 + u * 80, 420 + (k - 2) * 22, 22, 14, 4, grey(-200 + k * 200)); }
    c.globalAlpha = a1; glow(c, t.accent, 10 + 10 * pulse); box(c, 430, 270, 230, 330, 24, mixHex(t.bg, t.accent, 0.14), t.accent, 5); noGlow(c);
    const cols = [4, 5, 5, 3], pt = (i: number, j: number) => [462 + i * 56, 435 + (j - (cols[i] - 1) / 2) * 56];
    for (let i = 0; i < 3; i++) for (let j = 0; j < cols[i]; j++) for (let k = 0; k < cols[i + 1]; k++) line(c, [pt(i, j), pt(i + 1, k)], rgba(t.accent, 0.16 + 0.2 * (((f / 6 + i * 3 + j + k) % 7) < 1 ? 1 : 0)), 2);
    cols.forEach((n, i) => { for (let j = 0; j < n; j++) { const [x, y] = pt(i, j); dot(c, x, y, 11, t.accent); } });
    tx(c, t, L[1], 545, 236, 34, t.accent, { w: 800, al: "center", max: 250 }); c.globalAlpha = 1;
    const a2 = easeOut(seg(f, dur, 0.6, 0.68)); c.globalAlpha = a2; line(c, [[672, 435], [716, 435]], t.ink, 5); line(c, [[702, 421], [718, 435], [702, 449]], t.ink, 5);
    box(c, 740, 270, 70, 330, 16, rgba(t.muted, 0.2)); box(c, 740, 600 - 330 * v, 70, Math.max(6, 330 * v), 16, BAD);
    tx(c, t, v.toFixed(2), 850, 600 - 330 * v + 16, 50, t.ink, { w: 800, mono: true, al: "center" }); tx(c, t, L[2], 815, 236, 34, BAD, { w: 800, al: "center", max: 220 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ the finished 3D block with the three things software does with it, one after the other
const VoxRecap: React.FC<VP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 820, L = lab(s, ["A 3D grid of voxels", "Isolate bones", "Track a nodule's volume", "Deep learning model"]), cells = useMemo(() => bodyCells(12, 7), []);
  const draw = (c: C) => {
    const P = isoP(170, 400, 17), n = 12, q = 9;
    for (const v of cells) { const a = seg(f, dur, 0.02 + 0.03 * v.k, 0.08 + 0.03 * v.k); if (a > 0) cube(c, P, v.x, v.y, v.k + (1 - easeOut(a)) * 4, grey(v.h), { a, h: 0.92 }); }
    tx(c, t, L[0], 180, 110, 36, t.ink, { w: 800, al: "center", max: 340 });
    [0.5, 0.64, 0.78].forEach((at, k) => {
      const a = easeOut(seg(f, dur, at, at + 0.07)); if (a <= 0) return;
      const y = 150 + k * 220, col = [t.accent2, BAD, t.accent][k], x0 = 370; c.globalAlpha = a;
      line(c, [[300, 400], [x0, y + 80]], rgba(col, 0.6), 4, [8, 8]); if (seg(f, dur, at, at + 0.2) < 1) glow(c, col, 10 + 10 * pulse); box(c, x0, y, W - x0 - 20, 170, 24, mixHex(t.bg, col, 0.14), col, 5); noGlow(c);
      if (k < 2) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = hu(((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1), on = k ? h === 40 && i > 6 && i < 10 && j > 3 && j < 7 && hu(((i + 0.5) / n) * 2 - 1 - 0.2, ((j + 0.5) / n) * 2 - 1) === -800 : h >= 300; if (h > -1000) { c.fillStyle = on ? col : rgba(t.muted, 0.22); c.fillRect(x0 + 24 + i * q, y + 30 + j * q, q - 1, q - 1); } }
      else [3, 4, 2].forEach((m, i) => { for (let j = 0; j < m; j++) dot(c, x0 + 46 + i * 34, y + 85 + (j - (m - 1) / 2) * 30, 9, col); });
      tx(c, t, L[1 + k], x0 + 150, y + 98, 36, t.ink, { w: 800, max: W - x0 - 190 }); c.globalAlpha = 1;
    });
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};
const VOX = { stack: VoxStack, pixel: VoxPixel, scan: VoxScan, cut: VoxCut, count: VoxCount, model: VoxModel, recap: VoxRecap };
const VoxelScene: React.FC<VP> = (p) => { const V = VOX[p.s.mode] ?? VoxStack; return <V {...p} />; };

// ---------- a small made-up place: tall buildings at the back with an alley between them, a street, a hill and trees in front ----------
type Cell = { kind: "road" | "build" | "grass" | "hill" | "tree"; h: number; col: string };
const G = 10, BCOL = ["#e9b872", "#d98f6c", "#9fb7e0", "#c9a7e8"], ROAD = "#5d6b82", GRASS = "#3fae6a";
const worldMap = (wide = false): Cell[][] => Array.from({ length: G }, (_, y) => Array.from({ length: G }, (_, x): Cell => {
  if (y === 4 || (y < 4 && (x === 5 || (wide && x === 4)))) return { kind: "road", h: 0, col: ROAD };
  if (y < 4 && x >= 1 && x <= 8) return { kind: "build", h: x < 5 ? 3 + ((x + y) % 2) : 1 + ((x * 3 + y) % 2), col: BCOL[(x < 5 ? 0 : 2) + ((x + y) % 2)] };
  const hh = Math.round(2.3 * Math.exp(-((x - 1.6) ** 2 + (y - 7.6) ** 2) / 3.4));
  if (hh >= 1) return { kind: "hill", h: hh, col: "#2f9460" };
  if ([[7, 6], [8, 8], [6, 8], [4, 9]].some(([a, b]) => a === x && b === y)) return { kind: "tree", h: 1.5, col: "#1f7a4d" };
  return { kind: "grass", h: 0, col: GRASS };
}));
const rotMap = (m: Cell[][], k: number): Cell[][] => (k <= 0 ? m : rotMap(m.map((_, y) => m.map((__, x) => m[G - 1 - x][y])), k - 1));
type WOpt = { grow?: (x: number, y: number, cell: Cell) => number; plan?: Theme; a?: (x: number, y: number) => number; hi?: (x: number, y: number) => string | undefined };
const drawWorld = (c: C, P: Proj, m: Cell[][], o: WOpt = {}) => {
  for (let d = 0; d < 2 * G - 1; d++) for (let x = Math.max(0, d - G + 1); x <= Math.min(d, G - 1); x++) {
    const y = d - x, q = m[y][x], g = o.grow ? o.grow(x, y, q) : 1, a = o.a ? o.a(x, y) : 1, hi = o.hi?.(x, y), t = o.plan;
    if (g <= 0) continue;
    const edge = hi ?? (t ? rgba(t.ink, 0.45) : rgba("#07111f", 0.35));
    const ground = t ? mixHex(t.bg, q.kind === "road" ? t.muted : t.accent, q.kind === "road" ? 0.55 : 0.16) : q.kind === "road" ? ROAD : q.kind === "build" ? "#8a94a6" : GRASS;
    cube(c, P, x, y, -0.35, ground, { h: 0.35, a: a * Math.min(1, g * 4), edge });
    const col = t ? (q.kind === "build" ? mixHex(t.bg, t.accent, 0.6) : mixHex(t.bg, "#8affc1", 0.6)) : q.col;
    if (hi) glow(c, hi, 16);
    if (q.kind === "build" || q.kind === "hill") for (let k = 0; k < q.h; k++) cube(c, P, x, y, k, t ? col : mixHex(col, "#ffffff", q.kind === "hill" ? 0.1 * k : 0), { h: clamp01(g * q.h - k), a, edge });
    if (q.kind === "tree") { cube(c, P, x + 0.36, y + 0.36, 0, "#7a5230", { s: 0.28, h: 0.7 * g, a }); cube(c, P, x + 0.12, y + 0.12, 0.7 * g, col, { s: 0.76, h: 0.9 * g, a, edge }); }
    noGlow(c);
  }
};
const photoCard = (c: C, x: number, y: number, w: number, h: number) => { // the same place as a flat photo
  c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(-0.06); c.translate(-w / 2, -h / 2);
  c.beginPath(); c.rect(0, 0, w, h); c.clip();
  const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#4c9bf5"); sky.addColorStop(1, "#cfe6ff"); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  dot(c, w * 0.82, h * 0.2, h * 0.09, "#ffd75e");
  [[0.36, 0.5, 0], [0.5, 0.56, 1], [0.66, 0.28, 2], [0.8, 0.22, 3]].forEach(([px, ph, k]) => { c.fillStyle = BCOL[k]; c.fillRect(w * px, h * (0.74 - ph), w * 0.13, h * ph); });
  c.beginPath(); c.ellipse(w * 0.16, h * 0.86, w * 0.3, h * 0.36, 0, 0, Math.PI * 2); c.fillStyle = "#2f9460"; c.fill();
  c.fillStyle = GRASS; c.fillRect(0, h * 0.74, w, h * 0.26); c.fillStyle = ROAD; c.fillRect(0, h * 0.78, w, h * 0.1);
  c.restore(); c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(-0.06); c.lineWidth = 9; c.strokeStyle = "#ffffff"; c.setLineDash([]); c.strokeRect(-w / 2, -h / 2, w, h); c.restore();
};

// ================================================================ a flat photo becomes a place built block by block, and a walker goes down its street
const WorldPhoto: React.FC<WP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 820, m = useMemo(() => worldMap(), []), L = lab(s, ["One photo", "A 3D place to walk around"]);
  const draw = (c: C) => {
    const P = isoP(545, 300, 39), a0 = easeOut(seg(f, dur, 0, 0.12));
    drawWorld(c, P, m, { grow: (x, y) => easeOut(seg(f, dur, 0.16 + (x + y) * 0.025, 0.3 + (x + y) * 0.025)) });
    const w = seg(f, dur, 0.72, 1), path = [[0.3, 4.5], [9.7, 4.5]], px = path[0][0] + (path[1][0] - path[0][0]) * ease(w);
    if (w > 0) { const [ax, ay] = P(0.3, 4.5, 0.05), [bx, by] = P(px, 4.5, 0.05); line(c, [[ax, ay], [bx, by]], rgba(t.accent2, 0.6), 6, [4, 14]); glow(c, t.accent2, 18 + 12 * pulse); dot(c, bx, by - 14, 15, t.accent2); noGlow(c); }
    c.globalAlpha = a0; photoCard(c, 36, 40, 300, 215); tx(c, t, L[0], 186, 316, 40, t.ink, { w: 800, al: "center", max: 320 });
    c.globalAlpha = seg(f, dur, 0.6, 0.72); tx(c, t, L[1], W / 2, 790, 46, t.accent2, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ two ways to get 3D: separate views joined afterwards, or one scene that every view is drawn from
const camera = (c: C, x: number, y: number, ang: number, col: string) => {
  c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = col; c.fillRect(-22, -15, 36, 30);
  c.beginPath(); c.moveTo(14, -8); c.lineTo(30, -17); c.lineTo(30, 17); c.lineTo(14, 8); c.closePath(); c.fill(); c.restore();
};
const WorldViews: React.FC<WP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 860, maps = useMemo(() => [0, 1, 3].map((k) => rotMap(worldMap(), k)), []);
  const L = lab(s, ["Atlas", "Martel", "Separate views, joined afterwards", "One 3D scene, every view drawn from it"]);
  const draw = (c: C) => {
    const a = (p: number) => easeOut(seg(f, dur, p, p + 0.07)), join = ease(seg(f, dur, 0.26, 0.4));
    c.globalAlpha = a(0.02); tx(c, t, L[0], 40, 56, 48, t.ink, { w: 800 }); c.globalAlpha = 1;
    maps.forEach((m, k) => {
      const ak = a(0.06 + k * 0.05); if (ak <= 0) return;
      const x = 190 + k * 280 + (1 - k) * 150 * join, y = 150 + (k === 1 ? 0 : 16 * join);
      c.save(); c.globalAlpha = ak; c.translate(x, y); c.rotate((k - 1) * 0.05 * join);
      box(c, -125, -60, 250, 230, 14, "#0a1526", rgba(t.accent, 0.7), 4); drawWorld(c, isoP(0, 40, 12), m); c.restore();
    });
    c.globalAlpha = a(0.4); tx(c, t, L[2], W / 2, 372, 36, t.muted, { w: 700, al: "center", max: W - 60 });
    c.globalAlpha = a(0.5) * 0.6; line(c, [[40, 406], [W - 40, 406]], t.muted, 3, [10, 12]);
    c.globalAlpha = a(0.52); tx(c, t, L[1], 40, 470, 48, t.accent2, { w: 800 }); c.globalAlpha = 1;
    if (a(0.56) > 0) {
      const cx = W / 2, cy = 560; c.globalAlpha = a(0.56); drawWorld(c, isoP(cx, cy, 19), maps[0]); c.globalAlpha = 1;
      [[150, 560, 0.25], [W - 150, 560, Math.PI - 0.25], [cx, 800, -Math.PI / 2 - 0.0]].forEach(([x, y, ang], k) => {
        const ak = a(0.66 + k * 0.06); if (ak <= 0) return;
        c.globalAlpha = ak * 0.2; poly(c, [[x, y], [cx - 120 + k * 60, cy + 150 - (k === 2 ? 0 : 150)], [cx + 120 - k * 60, cy + (k === 2 ? 150 : 200)]], t.accent2);
        c.globalAlpha = ak; camera(c, x, y, ang, t.accent2); c.globalAlpha = 1;
      });
    }
    c.globalAlpha = a(0.84); tx(c, t, L[3], W / 2, 850, 36, t.ink, { w: 700, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};

// ================================================================ the place is laid out as plain cubes on a grid: streets, then buildings, then the hill; one cube is lifted out
const WorldLayout: React.FC<WP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 840, m = useMemo(() => worldMap(), []), L = lab(s, ["Streets", "Buildings", "Hills", "1 voxel"]);
  const draw = (c: C) => {
    const P = isoP(470, 300, 40), when = { road: 0.1, build: 0.3, hill: 0.5, tree: 0.56, grass: 0.04 };
    for (let k = 0; k <= G; k++) { line(c, [P(k, 0, -0.35), P(k, G, -0.35)], rgba(t.accent, 0.3), 2); line(c, [P(0, k, -0.35), P(G, k, -0.35)], rgba(t.accent, 0.3), 2); }
    const out = seg(f, dur, 0.72, 0.84);
    drawWorld(c, P, m, { plan: t, grow: (x, y, q) => (x === 1 && y === 3 && out > 0 ? (q.h - 1) / q.h : easeOut(seg(f, dur, when[q.kind] + (x + y) * 0.006, when[q.kind] + 0.1 + (x + y) * 0.006))) });
    const tag = (str: string, at: number, gx: number, gy: number, gz: number, lx: number, ly: number, col: string) => {
      const a = seg(f, dur, at, at + 0.06); if (a <= 0) return;
      const [x, y] = P(gx, gy, gz); c.globalAlpha = a; line(c, [[x, y], [lx, ly - 14]], col, 4); dot(c, x, y, 8, col); tx(c, t, str, lx, ly + 24, 40, col, { w: 800, al: "center", max: 300 }); c.globalAlpha = 1;
    };
    tag(L[0], 0.16, 9.5, 4.5, 0, 800, 560, t.muted); tag(L[1], 0.36, 7.5, 1.5, 2, 800, 110, t.accent); tag(L[2], 0.56, 1.6, 7.6, 2, 150, 700, "#8affc1");
    if (out > 0) {
      const top = m[3][1].h - 1, lift = ease(out) * 3.2;
      glow(c, t.accent2, 14 + 10 * pulse); cube(c, P, 1, 3, top + lift, mixHex(t.bg, t.accent2, 0.75), { edge: t.accent2 }); noGlow(c);
      const [x, y] = P(1.5, 3.5, top + lift + 1.2); c.globalAlpha = seg(f, dur, 0.8, 0.86); tx(c, t, L[3], x, y - 22, 44, t.accent2, { w: 800, al: "center", max: 300 }); c.globalAlpha = 1;
    }
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.66} H={H} draw={draw} />;
};

// ================================================================ the layout seen from above, cut into four blocks: each starts as random noise and is cleaned step by step, all together, until the streets meet at the seams
const WorldDenoise: React.FC<WP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 850, F = 30, STEPS = 8;
  const L = lab(s, ["About 10 m", "Noise removed: step", "Neighbouring blocks line up"]);
  const R = useMemo(() => {
    const m = worldMap(), r = rand(2412), target: string[] = [], noise: string[][] = [];
    for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
      const q = m[Math.floor(j / 3)][Math.floor(i / 3)], li = i % 3, lj = j % 3, v = r();
      target.push(q.kind === "road" ? ((Math.floor(j / 3) === 4 ? lj === 1 && i % 4 < 2 : li === 1 && j % 4 < 2) ? "#e8edf5" : mixHex(ROAD, "#000000", v * 0.12))
        : q.kind === "build" ? (li === 1 && lj === 1 ? mixHex(q.col, "#ffffff", 0.5) : mixHex(q.col, "#000000", li === 0 || lj === 0 ? 0.28 : 0.05))
        : q.kind === "hill" ? mixHex("#2f9460", "#c9f2d8", q.h * 0.22 + v * 0.08) : q.kind === "tree" ? (li === 1 && lj === 1 ? "#12613a" : mixHex(GRASS, "#1f7a4d", 0.5)) : mixHex(GRASS, "#000000", v * 0.16));
    }
    for (let k = 0; k <= STEPS; k++) { const rk = rand(900 + k); noise.push(Array.from({ length: F * F }, () => `hsl(${Math.floor(rk() * 360)},70%,${35 + Math.floor(rk() * 40)}%)`)); }
    return { target, noise };
  }, []);
  const draw = (c: C) => {
    const side = 600, x0 = (W - side) / 2, y0 = 110, q = side / F, k = Math.round(seg(f, dur, 0.14, 0.8) * STEPS), keep = Math.pow(k / STEPS, 1.3), done = seg(f, dur, 0.84, 0.92);
    for (let m = 0; m < F * F; m++) {
      const X = x0 + (m % F) * q, Y = y0 + Math.floor(m / F) * q;
      c.globalAlpha = 1; c.fillStyle = R.target[m]; c.fillRect(X, Y, q + 0.5, q + 0.5);
      if (keep < 1) { c.globalAlpha = 1 - keep; c.fillStyle = R.noise[k][m]; c.fillRect(X, Y, q + 0.5, q + 0.5); }
    }
    c.globalAlpha = 1 - 0.75 * done; line(c, [[x0 + side / 2, y0], [x0 + side / 2, y0 + side]], "#ffffff", 5, [14, 10]); line(c, [[x0, y0 + side / 2], [x0 + side, y0 + side / 2]], "#ffffff", 5, [14, 10]);
    c.globalAlpha = 1; box(c, x0, y0, side, side, 4, "rgba(0,0,0,0)", "#ffffff", 5);
    line(c, [[x0, y0 - 26], [x0 + side / 2, y0 - 26]], t.ink, 4); line(c, [[x0, y0 - 40], [x0, y0 - 12]], t.ink, 4); line(c, [[x0 + side / 2, y0 - 40], [x0 + side / 2, y0 - 12]], t.ink, 4);
    tx(c, t, L[0], x0 + side / 4, y0 - 44, 36, t.ink, { w: 800, al: "center", max: side / 2 });
    if (done > 0) { glow(c, t.accent2, 16 + 12 * pulse); c.globalAlpha = done; c.beginPath(); c.arc(x0 + side / 2, y0 + 4.5 * 3 * q, 44, 0, Math.PI * 2); c.strokeStyle = t.accent2; c.lineWidth = 7; c.setLineDash([]); c.stroke(); noGlow(c); }
    c.globalAlpha = 1 - done; tx(c, t, `${L[1]} ${k} / ${STEPS}`, W / 2, y0 + side + 70, 42, t.ink, { w: 800, al: "center", max: W - 60 });
    c.globalAlpha = done; tx(c, t, L[2], W / 2, y0 + side + 70, 42, t.accent2, { w: 800, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ what the model was trained on: small 3D examples drop into its training set one by one; one kind of data stays outside
const MINI: Record<string, (c: C, P: Proj, t: Theme) => void> = {
  object: (c, P, t) => { const e = t.accent; [[1, 1, 0, 3, 1.2], [1, 1, 1.2, 1, 2], [3, 1, 1.2, 1, 2]].forEach(([x, y, z, s, h]) => cube(c, P, x, y, z, mixHex(t.bg, t.accent, 0.45), { s, h, edge: e })); },
  room: (c, P) => { for (let d = 0; d < 9; d++) for (let x = Math.max(0, d - 4); x <= Math.min(d, 4); x++) { const y = d - x; cube(c, P, x, y, -0.3, "#e7d3b0", { h: 0.3 }); if (x === 0 || y === 0) cube(c, P, x, y, 0, "#c9d6ea", { h: 2.2 }); if (x === 2 && y === 2) cube(c, P, x, y, 0, "#a36a3f", { h: 0.9 }); if (x === 3 && y === 1) cube(c, P, x, y, 0, "#d98f6c", { h: 0.6 }); } },
  trees: (c, P) => { for (let d = 0; d < 9; d++) for (let x = Math.max(0, d - 4); x <= Math.min(d, 4); x++) { const y = d - x; cube(c, P, x, y, -0.3, GRASS, { h: 0.3 }); if ((x * 2 + y * 3) % 5 === 0) { cube(c, P, x + 0.36, y + 0.36, 0, "#7a5230", { s: 0.28, h: 0.8 }); cube(c, P, x + 0.1, y + 0.1, 0.8, "#1f7a4d", { s: 0.8, h: 1.1 }); } } },
  towers: (c, P) => { for (let d = 0; d < 9; d++) for (let x = Math.max(0, d - 4); x <= Math.min(d, 4); x++) { const y = d - x, road = x === 2 || y === 2; cube(c, P, x, y, -0.3, road ? ROAD : "#8a94a6", { h: 0.3 }); if (!road) cube(c, P, x, y, 0, BCOL[(x + y * 2) % 4], { h: 1 + ((x * 3 + y * 5) % 3) }); } },
  castle: (c, P) => { for (let d = 0; d < 9; d++) for (let x = Math.max(0, d - 4); x <= Math.min(d, 4); x++) { const y = d - x, rim = x === 0 || y === 0 || x === 4 || y === 4, corner = (x === 0 || x === 4) && (y === 0 || y === 4); cube(c, P, x, y, -0.3, GRASS, { h: 0.3 }); if (rim) cube(c, P, x, y, 0, corner ? "#aab4c6" : "#8a94a6", { h: corner ? 3 : x === 4 && y === 2 ? 0.4 : 1.5 }); else if (x === 2 && y === 2) cube(c, P, x, y, 0, "#d98f6c", { h: 2 }); } },
  hills: (c, P) => { for (let d = 0; d < 9; d++) for (let x = Math.max(0, d - 4); x <= Math.min(d, 4); x++) { const y = d - x, h = Math.round(2.2 * Math.exp(-((x - 1) ** 2 + (y - 1.2) ** 2) / 2.4) + 1.4 * Math.exp(-((x - 3.4) ** 2 + (y - 3.2) ** 2) / 1.6)); cube(c, P, x, y, -0.3, GRASS, { h: 0.3 }); for (let k = 0; k < h; k++) cube(c, P, x, y, k, mixHex("#2f9460", "#ffffff", k * 0.12)); } },
};
const WorldSources: React.FC<WP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), H = 830, L = lab(s, ["Training data", "Player data", "Not used, says World Labs"]);
  const items = s.items?.length ? s.items : [{ text: "3D models", shape: "object" }, { text: "Indoor scenes", shape: "room" }, { text: "Outdoor scenes", shape: "trees" }, { text: "Cities", shape: "towers" }, { text: "Countryside", shape: "hills" }];
  const draw = (c: C) => {
    const n = items.length, each = 0.72 / n, bx = 50, by = 420, bw = W - 100, bh = 250;
    box(c, bx, by, bw, bh, 26, mixHex(t.bg, t.accent, 0.1), rgba(t.accent, 0.7), 4); tx(c, t, L[0], bx + 34, by + 52, 38, t.accent, { w: 800, max: bw - 60 });
    items.forEach((it, i) => {
      const p = seg(f, dur, 0.03 + i * each, 0.03 + (i + 1) * each); if (p <= 0) return;
      const inn = easeOut(clamp01(p / 0.25)), drop = ease(clamp01((p - 0.7) / 0.3)), cx = bx + 60 + (i % 2) * (bw / 2), cy = by + 104 + Math.floor(i / 2) * 52;
      if (p < 1) { c.save(); c.globalAlpha = inn * (1 - drop); c.translate(W / 2, 190 + drop * 200); c.scale(1 - 0.5 * drop, 1 - 0.5 * drop); (MINI[it.shape] ?? MINI.object)(c, isoP(0, 0, 30), t); c.restore(); c.globalAlpha = inn * (1 - drop); tx(c, t, it.text, W / 2, 386, 46, t.ink, { w: 800, al: "center", max: W - 80 }); c.globalAlpha = 1; }
      if (drop > 0) { c.globalAlpha = drop; tick(c, cx, cy - 10, 14, "#8affc1"); tx(c, t, it.text, cx + 34, cy, 36, t.ink, { w: 700, max: bw / 2 - 110 }); c.globalAlpha = 1; }
    });
    const ax = easeOut(seg(f, dur, 0.8, 0.88)); if (ax <= 0) return;
    c.globalAlpha = ax; box(c, bx, 700, bw, 100, 26, mixHex(t.bg, BAD, 0.14), BAD, 4); cross(c, bx + 60, 750, 18, BAD);
    tx(c, t, `${L[1]}: ${L[2]}`, bx + 106, 763, 36, t.ink, { w: 700, max: bw - 140 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.5} H={H} draw={draw} />;
};

// ================================================================ one alley is widened on the top-down map, and only those columns of the 3D place are built again
const WorldEdit: React.FC<WP> = ({ s, dur }) => {
  const t = useT(), f = useCurrentFrame(), pulse = useBeatPulse(), H = 840, M = useMemo(() => [worldMap(), worldMap(true)], []);
  const L = lab(s, ["Top-down map", "3D world", "Only the edited part is rebuilt", "columns rebuilt"]);
  const draw = (c: C) => {
    const ed = seg(f, dur, 0.14, 0.34), re = seg(f, dur, 0.42, 0.7), ch = (x: number, y: number) => x === 4 && y < 4, q = 30, mx = 36, my = 150;
    tx(c, t, L[0], mx + 150, 110, 36, t.ink, { w: 800, al: "center", max: 320 }); tx(c, t, L[1], 640, 110, 36, t.ink, { w: 800, al: "center", max: 420 });
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const done = ch(x, y) && ed > (y + 1) / 5, cell = (done ? M[1] : M[0])[y][x];
      c.fillStyle = cell.kind === "tree" ? "#1f7a4d" : cell.kind === "build" || cell.kind === "hill" ? cell.col : cell.kind === "road" ? ROAD : GRASS; c.fillRect(mx + x * q, my + y * q, q - 1, q - 1);
    }
    if (ed > 0) { glow(c, t.accent2, 10 + 10 * pulse); box(c, mx + 4 * q - 3, my - 3, 2 * q + 4, 4 * q + 4, 6, "rgba(0,0,0,0)", t.accent2, 5); noGlow(c); }
    const P = isoP(640, 240, 31), fall = ease(clamp01(re / 0.45)), rise = ease(clamp01((re - 0.5) / 0.5));
    drawWorld(c, P, re >= 0.5 ? M[1] : M[0], { a: (x, y) => (re > 0 && re < 1 && !ch(x, y) ? 0.5 : 1), grow: (x, y) => (ch(x, y) ? (re >= 0.5 ? Math.max(0.02, rise) : Math.max(0.02, 1 - fall)) : 1), hi: (x, y) => (ch(x, y) && re > 0 ? t.accent2 : undefined) });
    c.globalAlpha = seg(f, dur, 0.72, 0.8); tx(c, t, L[2], W / 2, 730, 44, t.accent2, { w: 800, al: "center", max: W - 60 });
    tx(c, t, `4 / ${G * G} ${L[3]}`, W / 2, 796, 38, t.ink, { w: 700, al: "center", max: W - 60 }); c.globalAlpha = 1;
  };
  return <Shell caption={s.caption} f={f} at={dur * 0.6} H={H} draw={draw} />;
};
const WORLD = { photo: WorldPhoto, views: WorldViews, layout: WorldLayout, denoise: WorldDenoise, sources: WorldSources, edit: WorldEdit };
const WorldScene: React.FC<WP> = (p) => { const V = WORLD[p.s.mode] ?? WorldPhoto; return <V {...p} />; };

export const VIEWS4 = { voxel: VoxelScene, world: WorldScene };
