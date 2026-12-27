// Scenes whose every frame is computed from the idea itself (owner, 2026-12-19: "visuals at that level").
// Each one runs a small, seeded simulation, so the same props always give the same video.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { continueRender, delayRender, useCurrentFrame } from "remotion";
import { clamp01, ease, easeOut, gauss, hashStr, rand, useBeatPulse, useT } from "./ctx";
import type { Theme } from "./themes";

export type SimScene =
  | { type: "descent"; surface?: "bowl" | "valleys"; mode?: "gd" | "sgd" | "both"; labels?: string[]; caption?: string }
  | { type: "kmeans"; k?: number; caption?: string }
  | { type: "galton"; caption?: string }
  | { type: "fit"; points?: number[][]; xLabel?: string; yLabel?: string; errorLabel?: string; caption?: string }
  | { type: "boundary"; shape?: "line" | "curve"; labels?: string[]; caption?: string }
  | { type: "intervals"; count?: number; level?: number; trueLabel?: string; caption?: string }
  | { type: "scale"; mode?: "zoom" | "ratio"; value: number; display: string; unit?: string; part?: number; levels?: string[]; caption?: string }
  | { type: "embed"; groups: { label: string; words: string[] }[]; caption?: string }
  | { type: "panels"; sets: { label: string; points: number[][] }[]; line?: boolean; caption?: string }
  | { type: "sort"; bins: string[]; items: { text: string; bin: number }[]; model?: string; caption?: string }
  | { type: "codebuild"; object?: "chair"; edit?: boolean; caption?: string }
  | { type: "reward"; rewards?: number[]; labels?: string[]; object?: "chair" | "code"; codes?: string[]; caption?: string }
  | { type: "download"; file: string; items: { text: string; ok: boolean }[]; caption?: string }
  | { type: "hash"; mode: "login" | "inputs" | "lookup"; items?: { text: string; code?: string }[]; note?: string; password?: string; code?: string;
      rows?: { user: string; code: string }[]; words?: string[]; key?: string; slots?: number[]; caption?: string }
  | { type: "generate"; prompt: string; model: string; output?: "music" | "image" | "code"; inputLabel?: string; code?: string; caption?: string }
  | { type: "repaint"; sections?: string[]; focus?: number; topLabel?: string; topNote?: string; bottomLabel?: string; bottomNote?: string; caption?: string }
  | { type: "logistic"; xLabel?: string; yLabel?: string; labels?: string[]; readout?: string; caption?: string }
  | { type: "labeltrain"; items: { text: string; label: number; x: number[] }[]; clues: string[]; labels?: string[]; itemsLabel?: string; predLabel?: string;
      weightsLabel?: string; lossLabel?: string; caption?: string }
  | { type: "infill"; label?: string; before?: string; after?: string; made?: string; note?: string; caption?: string }
  | { type: "watermark"; label?: string; earTitle?: string; earText?: string; toolTitle?: string; toolText?: string; caption?: string }
  | { type: "threshold"; items: { text: string; p: number }[]; cutoff?: number; axisLabel?: string; cutLabel?: string; flagLabel?: string; caption?: string }
  | { type: "grid"; total: number; part: number; display: string; partLabel: string; restLabel?: string; tile?: string; caption?: string }
  | { type: "spectro"; inputLabel?: string; xLabel?: string; yLabel?: string; mel?: boolean; caption?: string };

export const W = 940;
const DPR = 2; // drawn at twice the size and scaled down: smoother lines and text

// ---------- drawing helpers ----------
const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgba = (hex: string, a: number) => {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
export const mixHex = (a: string, b: string, t: number) => {
  const A = rgb(a);
  const B = rgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * clamp01(t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
export const palette = (t: Theme) => [t.accent, t.accent2, "#ff7aa8", "#8affc1", "#b18cff"];

export const glow = (c: CanvasRenderingContext2D, color: string, blur: number) => {
  c.shadowColor = color;
  c.shadowBlur = blur * DPR;
};
export const noGlow = (c: CanvasRenderingContext2D) => {
  c.shadowBlur = 0;
  c.shadowColor = "transparent";
};
export const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) => {
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
};

export const Canvas: React.FC<{ h: number; draw: (c: CanvasRenderingContext2D) => void }> = ({ h, draw }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const paint = () => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, W, h);
    c.lineCap = "round";
    c.lineJoin = "round";
    draw(c);
  };
  useLayoutEffect(paint);
  // canvas text does not repaint itself when the web fonts arrive: paint again once they have, before the frame is taken
  const [fontWait] = useState(() => delayRender("canvas fonts"));
  useEffect(() => {
    document.fonts.ready.then(() => {
      paint();
      continueRender(fontWait);
    });
  }, []);
  return <canvas ref={ref} width={W * DPR} height={h * DPR} style={{ width: W, height: h, display: "block" }} />;
};

const SimCaption: React.FC<{ text?: string; f: number; at: number }> = ({ text, f, at }) => {
  const t = useT();
  if (!text) return null;
  const a = easeOut((f - at) / 14);
  return (
    <div style={{ marginTop: 30, opacity: a, transform: `translateY(${(1 - a) * 24}px)`, fontFamily: t.body, fontSize: 44, lineHeight: 1.3, color: t.muted, textAlign: "center", fontWeight: 600 }}>
      {text}
    </div>
  );
};

export const Frame: React.FC<{ children: React.ReactNode; caption?: string; f: number; captionAt?: number }> = ({ children, caption, f, captionAt = 20 }) => (
  <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
    {children}
    <SimCaption text={caption} f={f} at={captionAt} />
  </div>
);

export const fontOf = (t: Theme, size: number, weight = 600, family?: string) => `${weight} ${size}px ${family ?? t.body}, ${family ? "monospace" : "sans-serif"}`;

// ================================================================ gradient descent on a loss surface
type Surf = (x: number, y: number) => number;
const SURFACES: Record<string, Surf> = {
  bowl: (x, y) => {
    const u = x * Math.cos(0.5) + y * Math.sin(0.5);
    const v = -x * Math.sin(0.5) + y * Math.cos(0.5);
    return 0.5 * (0.6 * u * u + 4 * v * v);
  },
  valleys: (x, y) =>
    0.32 * (x * x + y * y) -
    1.0 * Math.exp(-((x + 0.5) ** 2 + (y + 0.25) ** 2) / 0.14) -
    0.62 * Math.exp(-((x - 0.55) ** 2 + (y - 0.4) ** 2) / 0.07) +
    1.1,
};
const grad = (L: Surf, x: number, y: number): [number, number] => {
  const h = 1e-4;
  return [(L(x + h, y) - L(x - h, y)) / (2 * h), (L(x, y + h) - L(x, y - h)) / (2 * h)];
};
const runPath = (L: Surf, start: [number, number], lr: number, steps: number, noise: number, seed: number) => {
  const r = rand(seed);
  const p: [number, number][] = [start];
  let [x, y] = start;
  for (let i = 0; i < steps; i++) {
    const [gx, gy] = grad(L, x, y);
    const s = noise * (1 - i / steps) ** 2;
    x -= lr * (gx + s * gauss(r));
    y -= lr * (gy + s * gauss(r));
    x = Math.max(-1.2, Math.min(1.2, x));
    y = Math.max(-1.1, Math.min(1.1, y));
    p.push([x, y]);
  }
  return p;
};

export const DescentScene: React.FC<{ s: Extract<SimScene, { type: "descent" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const surface = s.surface === "valleys" ? "valleys" : "bowl";
  const mode = s.mode ?? (surface === "valleys" ? "both" : "gd");
  const L = SURFACES[surface];
  const X0 = -1.25, X1 = 1.25;
  const Y0 = -1.25 * (H / W), Y1 = 1.25 * (H / W);
  const px = (x: number) => ((x - X0) / (X1 - X0)) * W;
  const py = (y: number) => H - ((y - Y0) / (Y1 - Y0)) * H;

  const field = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const g = cv.getContext("2d")!;
    const img = g.createImageData(W, H);
    const vals = new Float32Array(W * H);
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const v = L(X0 + (i / W) * (X1 - X0), Y1 - (j / H) * (Y1 - Y0));
        vals[j * W + i] = v;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    const deep = rgb(t.accent);
    const bg = rgb(t.bg);
    const N = 13;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        const v = Math.sqrt((vals[k] - lo) / (hi - lo));
        const vx = i + 1 < W ? Math.sqrt((vals[k + 1] - lo) / (hi - lo)) : v;
        const vy = j + 1 < H ? Math.sqrt((vals[k + W] - lo) / (hi - lo)) : v;
        const d = Math.abs(vx - v) + Math.abs(vy - v) + 1e-6;
        const fr = (v * N) % 1;
        const dist = Math.min(fr, 1 - fr) / (N * d);
        const line = clamp01(1.4 - dist) * (0.4 + 0.5 * (1 - v));
        const low = Math.pow(1 - v, 2.5) * 0.4; // the valley floor glows faintly
        const o = k * 4;
        for (let c = 0; c < 3; c++) img.data[o + c] = bg[c] + (deep[c] - bg[c]) * Math.min(1, low + line);
        const ex = Math.min(i, W - 1 - i, j, H - 1 - j) / 70; // soft edges, no visible box
        img.data[o + 3] = Math.round(255 * Math.min(1, low + line) * Math.min(1, ex));
      }
    g.putImageData(img, 0, 0);
    return cv;
  }, [surface, H, t.accent, t.bg]);

  const paths = useMemo(() => {
    const out: { pts: [number, number][]; color: string }[] = [];
    if (surface === "bowl") {
      if (mode !== "sgd") out.push({ pts: runPath(L, [1.05, 0.55], 0.42, 44, 0, 1), color: t.accent2 });
      if (mode !== "gd") out.push({ pts: runPath(L, [-1.0, -0.2], 0.16, 50, 0.7, 7), color: "#ff7aa8" });
    } else {
      // A ball started on the right settles in the shallow (local) valley; the other reaches the deeper one.
      out.push({ pts: runPath(L, [1.05, 0.95], 0.07, 70, 0, 1), color: t.accent2 });
      let best = runPath(L, [0.95, 0.85], 0.12, 70, 1.1, 3);
      for (let sd = 3; sd < 400; sd++) {
        const p = runPath(L, [0.95, 0.85], 0.12, 70, 1.1, sd);
        if (p[p.length - 1][0] < -0.2) {
          best = p;
          break;
        }
      }
      if (mode === "gd") out.push({ pts: runPath(L, [-1.0, 0.7], 0.07, 70, 0, 1), color: "#ff7aa8" });
      else out.push({ pts: best, color: "#ff7aa8" });
    }
    return out;
  }, [surface, mode, t.accent2]);

  const a0 = 12;
  const a1 = Math.max(a0 + 30, dur * 0.82);
  const prog = clamp01((f - a0) / (a1 - a0));
  const fadeIn = easeOut(f / 14);

  const draw = (c: CanvasRenderingContext2D) => {
    c.globalAlpha = fadeIn;
    c.drawImage(field, 0, 0, W, H);
    c.globalAlpha = 1;
    for (const p of paths) {
      const n = p.pts.length - 1;
      const pos = ease(prog) * n;
      const k = Math.floor(pos);
      const fr = pos - k;
      const cur = k >= n ? p.pts[n] : [p.pts[k][0] + (p.pts[k + 1][0] - p.pts[k][0]) * fr, p.pts[k][1] + (p.pts[k + 1][1] - p.pts[k][1]) * fr];
      // trail
      glow(c, p.color, 14);
      c.strokeStyle = rgba(p.color.startsWith("#") ? p.color : "#ffffff", 0.85);
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(px(p.pts[0][0]), py(p.pts[0][1]));
      for (let i = 1; i <= Math.min(k, n); i++) c.lineTo(px(p.pts[i][0]), py(p.pts[i][1]));
      c.lineTo(px(cur[0]), py(cur[1]));
      c.stroke();
      // step marks
      noGlow(c);
      for (let i = 0; i <= Math.min(k, n); i += 2) dot(c, px(p.pts[i][0]), py(p.pts[i][1]), 4, rgba(p.color, 0.55));
      // ball
      glow(c, p.color, 30 + 20 * pulse);
      dot(c, px(cur[0]), py(cur[1]), 17 * fadeIn, p.color);
      noGlow(c);
      dot(c, px(cur[0]) - 5, py(cur[1]) - 5, 6 * fadeIn, "rgba(255,255,255,0.85)");
    }
    if (s.labels?.length && surface === "valleys") {
      const la = easeOut((prog - 0.85) / 0.15);
      const spots: [number, number][] = [[0.55, 0.4], [-0.5, -0.25]];
      s.labels.slice(0, 2).forEach((lab, i) => {
        const [x, y] = spots[i];
        c.globalAlpha = la;
        c.font = fontOf(t, 34, 700);
        c.textAlign = "center";
        c.fillStyle = t.ink;
        glow(c, t.bg, 10);
        c.fillText(lab, px(x), py(y) + (i === 0 ? -52 : 64));
        noGlow(c);
        c.globalAlpha = 1;
      });
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={a1 * 0.5}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ k-means clustering
export const KMeansScene: React.FC<{ s: Extract<SimScene, { type: "kmeans" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const k = Math.max(2, Math.min(5, Math.round(s.k ?? 3)));
  const cols = palette(t);
  const sim = useMemo(() => {
    const r = rand(1234 + k);
    const centers: [number, number][] = [];
    while (centers.length < k) {
      const c: [number, number] = [0.18 + 0.64 * r(), 0.18 + 0.64 * r()];
      if (centers.every((d) => Math.hypot(d[0] - c[0], d[1] - c[1]) > 0.33)) centers.push(c);
    }
    const pts: [number, number][] = [];
    centers.forEach((c) => {
      for (let i = 0; i < 46; i++) pts.push([Math.min(0.97, Math.max(0.03, c[0] + 0.085 * gauss(r))), Math.min(0.97, Math.max(0.03, c[1] + 0.085 * gauss(r)))]);
    });
    // start the guesses badly on purpose (all on one side) so the movement is visible
    let C: [number, number][] = Array.from({ length: k }, (_, i) => [0.12 + 0.76 * ((i + 0.5) / k), 0.08 + 0.06 * r()]);
    const Cs = [C];
    const As: number[][] = [];
    for (let it = 0; it < 10; it++) {
      const A = pts.map((p) => {
        let b = 0, bd = Infinity;
        C.forEach((c, i) => {
          const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2;
          if (d < bd) {
            bd = d;
            b = i;
          }
        });
        return b;
      });
      As.push(A);
      const next = C.map((c, i) => {
        const mine = pts.filter((_, j) => A[j] === i);
        return mine.length ? ([mine.reduce((a, p) => a + p[0], 0) / mine.length, mine.reduce((a, p) => a + p[1], 0) / mine.length] as [number, number]) : c;
      });
      const moved = next.reduce((a, c, i) => a + Math.hypot(c[0] - C[i][0], c[1] - C[i][1]), 0);
      C = next;
      Cs.push(C);
      if (moved < 1e-4) break;
    }
    return { pts, Cs, As };
  }, [k]);

  const P = (p: [number, number]) => [40 + p[0] * (W - 80), 30 + p[1] * (H - 60)] as const;
  const t0 = 6, tC = Math.max(20, dur * 0.12), tEnd = Math.max(tC + 40, dur * 0.88);
  const iters = sim.As.length;
  const per = (tEnd - tC) / iters;

  const draw = (c: CanvasRenderingContext2D) => {
    const it = Math.min(iters - 1, Math.max(0, Math.floor((f - tC) / per)));
    const u = clamp01((f - tC - it * per) / per);
    const started = f >= tC;
    const colorT = started ? (it === 0 ? ease(u / 0.45) : 1) : 0;
    const prevA = it > 0 ? sim.As[it - 1] : null;
    const A = sim.As[it];
    const moveT = ease((u - 0.45) / 0.55);
    const C = sim.Cs[it].map((c0, i) => {
      const c1 = sim.Cs[it + 1][i];
      return [c0[0] + (c1[0] - c0[0]) * moveT, c0[1] + (c1[1] - c0[1]) * moveT] as [number, number];
    });
    // territory of each centre, faint
    if (started) {
      const gw = 94, gh = Math.round((H / W) * 94);
      for (let gy = 0; gy < gh; gy++)
        for (let gx = 0; gx < gw; gx++) {
          const p: [number, number] = [(gx + 0.5) / gw, (gy + 0.5) / gh];
          let b = 0, bd = Infinity;
          C.forEach((cc, i) => {
            const d = (p[0] - cc[0]) ** 2 + (p[1] - cc[1]) ** 2;
            if (d < bd) {
              bd = d;
              b = i;
            }
          });
          const ex = clamp01(1 - Math.hypot(p[0] - 0.5, (p[1] - 0.5) * (H / W)) / 0.5); // fades out toward the edges
          c.fillStyle = rgba(cols[b], 0.09 * clamp01((f - tC) / 15) * ex * ex);
          c.fillRect((gx / gw) * W, (gy / gh) * H, W / gw + 1, H / gh + 1);
        }
    }
    // spokes from points to their centre while they are being assigned
    const spoke = started ? Math.sin(Math.PI * clamp01(u / 0.5)) * 0.35 : 0;
    if (spoke > 0.01) {
      c.lineWidth = 1.5;
      sim.pts.forEach((p, j) => {
        const [x, y] = P(p);
        const [cx, cy] = P(C[A[j]]);
        c.strokeStyle = rgba(cols[A[j]], spoke);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(cx, cy);
        c.stroke();
      });
    }
    sim.pts.forEach((p, j) => {
      const pop = easeOut((f - t0 - j * 0.12) / 10);
      const [x, y] = P(p);
      const from = prevA ? cols[prevA[j]] : t.muted;
      const col = it === 0 ? mixHex(t.muted, cols[A[j]], colorT) : mixHex(from, cols[A[j]], ease(u / 0.45));
      dot(c, x, y, 8.5 * pop, col);
    });
    // centres
    if (f > tC - 10) {
      const a = easeOut((f - tC + 10) / 12);
      C.forEach((cc, i) => {
        const [x, y] = P(cc);
        glow(c, cols[i], 26 + 18 * pulse);
        c.strokeStyle = cols[i];
        c.lineWidth = 7;
        const r = 24 * a;
        c.beginPath();
        c.moveTo(x - r, y);
        c.lineTo(x + r, y);
        c.moveTo(x, y - r);
        c.lineTo(x, y + r);
        c.stroke();
        c.beginPath();
        c.arc(x, y, r * 0.72, 0, Math.PI * 2);
        c.lineWidth = 4;
        c.stroke();
        noGlow(c);
      });
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={tEnd * 0.6}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ Galton board: a bell curve out of coin flips
export const GaltonScene: React.FC<{ s: Extract<SimScene, { type: "galton" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const H = s.caption ? 860 : 960;
  const R = 11;
  const dx = 62;
  const dy = 36;
  const y0 = 50;
  const binTop = y0 + R * dy + 30;
  const floor = H - 14;
  const release = Math.max(40, dur * 0.6);
  const N = Math.round(Math.max(80, Math.min(240, release * 1.5)));
  const hop = 3.2;
  const balls = useMemo(() => {
    const r = rand(77);
    const counts = new Array(R + 1).fill(0);
    return Array.from({ length: N }, (_, i) => {
      const steps = Array.from({ length: R }, () => (r() < 0.5 ? -1 : 1));
      const bin = steps.filter((x) => x > 0).length;
      const slot = counts[bin]++;
      return { start: 8 + (i * release) / N, steps, bin, slot };
    });
  }, [N, release]);
  const cx = W / 2;
  const binX = (j: number) => cx + (j - R / 2) * dx;
  const draw = (c: CanvasRenderingContext2D) => {
    const fade = easeOut(f / 12);
    // pegs
    glow(c, t.accent, 8);
    for (let r = 0; r < R; r++)
      for (let k = 0; k <= r; k++) dot(c, cx + (k - r / 2) * dx, y0 + r * dy + 18, 4.5 * fade, rgba(t.accent, 0.75));
    noGlow(c);
    // bin walls
    c.strokeStyle = rgba(t.accent, 0.25 * fade);
    c.lineWidth = 2;
    for (let j = 0; j <= R + 1; j++) {
      const x = binX(j) - dx / 2;
      c.beginPath();
      c.moveTo(x, binTop);
      c.lineTo(x, floor);
      c.stroke();
    }
    c.strokeStyle = rgba(t.accent, 0.5 * fade);
    c.beginPath();
    c.moveTo(binX(0) - dx / 2, floor + 4);
    c.lineTo(binX(R) + dx / 2, floor + 4);
    c.stroke();
    // balls
    const per = 4;
    const sp = 13.5;
    for (const b of balls) {
      const age = f - b.start;
      if (age < 0) continue;
      let x: number, y: number;
      const rowsDone = age / hop;
      if (rowsDone < R) {
        const r = Math.floor(rowsDone);
        const u = rowsDone - r;
        let sum = 0;
        for (let i = 0; i < r; i++) sum += b.steps[i];
        const xa = cx + (sum * dx) / 2;
        const xb = xa + (b.steps[r] * dx) / 2;
        x = xa + (xb - xa) * u;
        y = y0 + r * dy + dy * u * u + 4 - 10 * Math.sin(Math.PI * u) * 0.6;
      } else {
        const u = clamp01((rowsDone - R) / 3);
        const sx = binX(b.bin) + ((b.slot % per) - (per - 1) / 2) * sp;
        const sy = floor - 8 - Math.floor(b.slot / per) * sp;
        const xa = binX(b.bin);
        const ya = y0 + R * dy;
        x = xa + (sx - xa) * u;
        y = ya + (sy - ya) * u * u;
      }
      const landed = rowsDone >= R + 3;
      dot(c, x, y, 6.2, landed ? t.accent2 : "#ffffff");
    }
    // the bell curve the stacks approach
    const ca = easeOut((f - release - 25) / 20);
    if (ca > 0) {
      const mu = R / 2;
      const sd = Math.sqrt(R) / 2;
      glow(c, t.accent, 18);
      c.strokeStyle = rgba(t.accent, ca);
      c.lineWidth = 6;
      c.beginPath();
      for (let i = 0; i <= 200; i++) {
        const j = -0.5 + (i / 200) * (R + 1);
        const expected = (N / (sd * Math.sqrt(2 * Math.PI))) * Math.exp(-((j - mu) ** 2) / (2 * sd * sd));
        const hgt = (expected / per) * sp;
        const x = binX(j);
        const y = floor - 2 - hgt;
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.stroke();
      noGlow(c);
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={release * 0.8}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ fitting a line by gradient descent
export const FitScene: React.FC<{ s: Extract<SimScene, { type: "fit" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const H = s.caption ? 860 : 960;
  const data = useMemo(() => {
    let pts = (s.points ?? []).filter((p) => Array.isArray(p) && p.length >= 2 && isFinite(p[0]) && isFinite(p[1])).slice(0, 24);
    if (pts.length < 5) {
      const r = rand(42);
      pts = Array.from({ length: 16 }, (_, i) => {
        const x = 0.5 + i * 0.6 + 0.2 * r();
        return [x, 0.55 * x + 1 + 0.9 * gauss(r)];
      });
    }
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const sx = Math.sqrt(xs.reduce((a, x) => a + (x - mx) ** 2, 0) / xs.length) || 1;
    const sy = Math.sqrt(ys.reduce((a, y) => a + (y - my) ** 2, 0) / ys.length) || 1;
    const zx = xs.map((x) => (x - mx) / sx);
    const zy = ys.map((y) => (y - my) / sy);
    let m = -0.9, b = 0.8;
    const steps: { m: number; b: number; loss: number }[] = [];
    for (let i = 0; i < 70; i++) {
      let gm = 0, gb = 0, loss = 0;
      zx.forEach((x, j) => {
        const e = m * x + b - zy[j];
        gm += (2 * e * x) / zx.length;
        gb += (2 * e) / zx.length;
        loss += (e * e) / zx.length;
      });
      steps.push({ m, b, loss });
      m -= 0.09 * gm;
      b -= 0.09 * gb;
    }
    const pad = 0.12;
    const xr = [Math.min(...xs), Math.max(...xs)];
    const yr = [Math.min(...ys), Math.max(...ys)];
    const xw = xr[1] - xr[0] || 1, yw = yr[1] - yr[0] || 1;
    return { pts, steps, mx, my, sx, sy, xr: [xr[0] - pad * xw, xr[1] + pad * xw], yr: [yr[0] - 0.25 * yw, yr[1] + 0.25 * yw] };
  }, [JSON.stringify(s.points ?? [])]);
  const m = { l: 70, r: 30, t: 40, b: 70 };
  const X = (x: number) => m.l + ((x - data.xr[0]) / (data.xr[1] - data.xr[0])) * (W - m.l - m.r);
  const Y = (y: number) => H - m.b - ((y - data.yr[0]) / (data.yr[1] - data.yr[0])) * (H - m.t - m.b);
  const a0 = 18, a1 = Math.max(a0 + 30, dur * 0.82);
  const prog = ease((f - a0) / (a1 - a0));
  const pos = prog * (data.steps.length - 1);
  const k = Math.floor(pos);
  const fr = pos - k;
  const st = data.steps[k];
  const nx = data.steps[Math.min(k + 1, data.steps.length - 1)];
  const zm = st.m + (nx.m - st.m) * fr, zb = st.b + (nx.b - st.b) * fr;
  const lossNow = st.loss + (nx.loss - st.loss) * fr;
  const line = (x: number) => data.my + data.sy * (zm * ((x - data.mx) / data.sx) + zb);
  const draw = (c: CanvasRenderingContext2D) => {
    const fade = easeOut(f / 12);
    c.strokeStyle = rgba(t.muted, 0.7 * fade);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(m.l, m.t);
    c.lineTo(m.l, H - m.b);
    c.lineTo(W - m.r, H - m.b);
    c.stroke();
    c.font = fontOf(t, 32, 400, t.mono);
    c.fillStyle = t.ink;
    c.textAlign = "center";
    if (s.xLabel) c.fillText(s.xLabel, (W + m.l) / 2, H - 18);
    if (s.yLabel) {
      c.save();
      c.translate(28, (H - m.b) / 2);
      c.rotate(-Math.PI / 2);
      c.fillText(s.yLabel, 0, 0);
      c.restore();
    }
    // residuals: the distance from each point to the line, the thing being shrunk
    const ra = easeOut((f - a0) / 10);
    data.pts.forEach((p) => {
      c.strokeStyle = rgba(t.accent2, 0.65 * ra);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(X(p[0]), Y(p[1]));
      c.lineTo(X(p[0]), Y(line(p[0])));
      c.stroke();
    });
    glow(c, t.accent, 22);
    c.strokeStyle = t.accent;
    c.lineWidth = 8;
    c.globalAlpha = easeOut((f - 8) / 12);
    c.beginPath();
    c.moveTo(X(data.xr[0]), Y(line(data.xr[0])));
    c.lineTo(X(data.xr[1]), Y(line(data.xr[1])));
    c.stroke();
    c.globalAlpha = 1;
    noGlow(c);
    data.pts.forEach((p, i) => {
      const pop = easeOut((f - i * 0.8) / 8);
      glow(c, t.accent2, 10);
      dot(c, X(p[0]), Y(p[1]), 11 * pop, t.accent2);
      noGlow(c);
    });
    // error meter
    if (s.errorLabel !== "") {
      const frac = lossNow / data.steps[0].loss;
      const bx = W - 300, by = 40;
      c.font = fontOf(t, 30, 700, t.mono);
      c.textAlign = "left";
      c.fillStyle = t.muted;
      c.fillText(s.errorLabel ?? "error", bx, by + 8);
      c.fillStyle = rgba(t.accent, 0.12);
      c.fillRect(bx, by + 24, 260, 22);
      glow(c, t.accent2, 12);
      c.fillStyle = t.accent2;
      c.fillRect(bx, by + 24, 260 * Math.max(0.02, Math.min(1, frac)), 22);
      noGlow(c);
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={a1 * 0.6}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ a classifier learning its decision boundary
export const BoundaryScene: React.FC<{ s: Extract<SimScene, { type: "boundary" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const curve = s.shape === "curve";
  const ca = t.accent, cb = t.accent2;
  const sim = useMemo(() => {
    const r = rand(curve ? 9 : 5);
    const pts: { x: number; y: number; c: number }[] = [];
    for (let i = 0; i < 60; i++) {
      if (curve) {
        const a = r() * Math.PI * 2;
        const rad0 = Math.abs(0.22 * gauss(r)) + 0.05;
        pts.push({ x: rad0 * Math.cos(a), y: rad0 * Math.sin(a), c: 0 });
        const b = r() * Math.PI * 2;
        const rad1 = 0.72 + 0.14 * gauss(r);
        pts.push({ x: rad1 * Math.cos(b), y: rad1 * Math.sin(b) * 0.9, c: 1 });
      } else {
        pts.push({ x: -0.42 + 0.27 * gauss(r), y: -0.3 + 0.27 * gauss(r), c: 0 });
        pts.push({ x: 0.42 + 0.27 * gauss(r), y: 0.32 + 0.27 * gauss(r), c: 1 });
      }
    }
    const phi = (x: number, y: number) => (curve ? [1, x, y, x * x + y * y] : [1, x, y]);
    let w = curve ? [0.2, 0.9, -1.2, 0] : [0, 0.6, -1.4];
    const ws = [w.slice()];
    const lr = curve ? 2.2 : 1.6;
    for (let it = 0; it < 140; it++) {
      const g = w.map(() => 0);
      pts.forEach((p) => {
        const v = phi(p.x, p.y);
        const z = v.reduce((a, vi, i) => a + vi * w[i], 0);
        const e = 1 / (1 + Math.exp(-z)) - p.c;
        v.forEach((vi, i) => (g[i] += (e * vi) / pts.length));
      });
      w = w.map((wi, i) => wi - lr * g[i]);
      ws.push(w.slice());
    }
    return { pts, ws, phi };
  }, [curve]);
  const S = 1.25;
  const px = (x: number) => W / 2 + (x / S) * (W / 2);
  const py = (y: number) => H / 2 - (y / S) * (W / 2);
  const gw = 94, gh = Math.round((H / W) * 94);
  const off = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = gw;
    cv.height = gh;
    return cv;
  }, [gw, gh]);
  const top = s.labels?.length ? 70 : 0;
  const a0 = 16, a1 = Math.max(a0 + 30, dur * 0.82);
  const prog = ease((f - a0) / (a1 - a0));
  const draw = (c: CanvasRenderingContext2D) => {
    const pos = prog * (sim.ws.length - 1);
    const k = Math.floor(pos);
    const fr = pos - k;
    const w = sim.ws[k].map((v, i) => v + ((sim.ws[Math.min(k + 1, sim.ws.length - 1)][i] ?? v) - v) * fr);
    const z = (x: number, y: number) => sim.phi(x, y).reduce((a, v, i) => a + v * w[i], 0);
    const g = off.getContext("2d")!;
    const img = g.createImageData(gw, gh);
    const A = rgb(ca), B = rgb(cb);
    const fade = easeOut((f - 6) / 14);
    for (let j = 0; j < gh; j++)
      for (let i = 0; i < gw; i++) {
        const xs = ((i + 0.5) / gw) * W;
        const ys = top + ((j + 0.5) / gh) * (H - top);
        const x = ((xs - W / 2) / (W / 2)) * S;
        const y = ((H / 2 + top / 2 - ys) / (W / 2)) * S;
        const zz = z(x, y);
        const p = 1 / (1 + Math.exp(-zz));
        const edge = Math.exp(-zz * zz * 6);
        const o = (j * gw + i) * 4;
        for (let ch = 0; ch < 3; ch++) img.data[o + ch] = A[ch] + (B[ch] - A[ch]) * p + (255 - (A[ch] + (B[ch] - A[ch]) * p)) * edge * 0.6;
        const ex = clamp01(1 - Math.hypot(i / gw - 0.5, (j / gh - 0.5) * (H / W)) / 0.52) ** 1.5;
        img.data[o + 3] = Math.round(255 * fade * ex * (0.09 + 0.6 * edge * (0.8 + 0.2 * pulse)));
      }
    g.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(off, 0, top, W, H - top);
    sim.pts.forEach((p, i) => {
      const pop = easeOut((f - i * 0.25) / 8);
      const right = (z(p.x, p.y) > 0 ? 1 : 0) === p.c;
      const col = p.c ? cb : ca;
      const x = px(p.x), y = py(p.y) + top / 2;
      glow(c, col, 10);
      dot(c, x, y, 10 * pop, col);
      noGlow(c);
      if (!right && prog > 0.02) {
        c.strokeStyle = "rgba(255,255,255,0.9)";
        c.lineWidth = 3;
        c.beginPath();
        c.arc(x, y, 16 * pop, 0, Math.PI * 2);
        c.stroke();
      }
    });
    if (s.labels?.length) {
      c.font = fontOf(t, 36, 700);
      c.textAlign = "left";
      let x = 20;
      s.labels.slice(0, 2).forEach((lab, i) => {
        const col = i ? cb : ca;
        glow(c, col, 10);
        dot(c, x + 14, 34, 13, col);
        noGlow(c);
        c.fillStyle = t.ink;
        c.fillText(lab, x + 38, 47);
        x += 38 + c.measureText(lab).width + 50;
      });
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={a1 * 0.6}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ confidence intervals: most catch the true value
export const IntervalsScene: React.FC<{ s: Extract<SimScene, { type: "intervals" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const H = s.caption ? 860 : 960;
  const n = Math.max(10, Math.min(50, Math.round(s.count ?? 40)));
  const level = s.level ?? 95;
  const rows = useMemo(() => {
    const want = Math.round(n * (1 - level / 100));
    const zc = level >= 99 ? 2.576 : level >= 95 ? 1.96 : level >= 90 ? 1.645 : 1.28;
    for (let seed = 1; seed < 500; seed++) {
      const r = rand(seed * 31);
      const out = Array.from({ length: n }, () => {
        const c = gauss(r);
        const half = zc * (1 + 0.12 * gauss(r));
        return { c, half, miss: Math.abs(c) > half };
      });
      if (out.filter((o) => o.miss).length === want) return out;
    }
    return [];
  }, [n, level]);
  const top = s.trueLabel ? 70 : 20;
  const rowH = (H - top - 20) / n;
  const X = (v: number) => W / 2 + v * (W / 2 / 4.2);
  const span = Math.max(30, dur * 0.78);
  const draw = (c: CanvasRenderingContext2D) => {
    const fade = easeOut(f / 10);
    glow(c, t.ink, 16);
    c.strokeStyle = rgba(t.ink, 0.9 * fade);
    c.lineWidth = 4;
    c.setLineDash([14, 10]);
    c.beginPath();
    c.moveTo(X(0), top - 6);
    c.lineTo(X(0), H - 10);
    c.stroke();
    c.setLineDash([]);
    noGlow(c);
    if (s.trueLabel) {
      c.font = fontOf(t, 34, 700);
      c.textAlign = "center";
      c.fillStyle = t.ink;
      c.globalAlpha = fade;
      c.fillText(s.trueLabel, X(0), 40);
      c.globalAlpha = 1;
    }
    rows.forEach((r, i) => {
      const at = 8 + (i * span) / n;
      const a = easeOut((f - at) / 7);
      if (a <= 0) return;
      const y = top + (i + 0.5) * rowH - (1 - a) * 30;
      const col = r.miss ? t.accent2 : t.accent;
      const w = Math.max(2.5, Math.min(7, rowH * 0.32));
      glow(c, col, r.miss ? 22 : 8);
      c.strokeStyle = rgba(col, a);
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(X(r.c - r.half * a), y);
      c.lineTo(X(r.c + r.half * a), y);
      c.stroke();
      noGlow(c);
      dot(c, X(r.c), y, w * 1.3, rgba("#ffffff", a));
    });
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={span * 0.7}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ one clear scale: a magnitude made visible
const words = (n: number) => {
  const units: [number, string][] = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"]];
  for (const [u, w] of units) if (n >= u) return `${(n / u).toFixed(n / u < 10 ? 1 : 0).replace(/\.0$/, "")} ${w}`;
  return Math.round(n).toLocaleString("en-US");
};

export const ScaleScene: React.FC<{ s: Extract<SimScene, { type: "scale" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const ratio = s.mode === "ratio";
  const value = Math.max(ratio ? 2 : 10, Math.abs(Number(s.value) || 10));
  const part = Math.max(1, Math.round(s.part ?? 1));
  const a0 = 10, a1 = Math.max(a0 + 40, dur * 0.8);
  const e = ease((f - a0) / (a1 - a0));
  const done = f >= a1;
  const shown = done ? s.display : ratio ? `${part} in ${words(part + (value - part) * e)}` : words(Math.pow(10, Math.log10(value) * e));
  const cy = ratio ? 560 : 590;
  const grid = useMemo(() => {
    if (!ratio) return null;
    const whole = Math.min(20000, Math.round(value));
    const cols = Math.ceil(Math.sqrt(whole * (W / 560)));
    const rowsN = Math.ceil(whole / cols);
    const r = rand(5);
    const hot = new Set<number>();
    const mid = Math.floor(rowsN / 2) * cols + Math.floor(cols / 2);
    hot.add(Math.min(whole - 1, mid));
    while (hot.size < Math.min(part, whole)) hot.add(Math.floor(r() * whole));
    return { whole, cols, rowsN, hot, mid };
  }, [ratio, value, part]);
  const draw = (c: CanvasRenderingContext2D) => {
    if (!ratio) {
      const L = Math.log10(value);
      const ez = L * e;
      const s0 = 70;
      for (let k = Math.ceil(L) + 1; k >= 0; k--) {
        const side = s0 * Math.pow(10, k - ez);
        if (side > 1000 || (side < 2 && k > 0)) continue;
        const a = k === 0 ? 1 : clamp01(side / 30) * clamp01((1000 - side) / 400);
        const col = k === 0 ? t.accent2 : t.accent;
        glow(c, col, k === 0 ? 30 + 20 * pulse : 12);
        c.strokeStyle = rgba(col, a * 0.9);
        c.lineWidth = k === 0 ? 5 : 3;
        if (k === 0 && side < 10) {
          dot(c, W / 2, cy, 6 + 3 * pulse, t.accent2); // too small to see as a square: keep it as a point of light
        } else {
          c.strokeRect(W / 2 - side / 2, cy - side / 2, side, side);
          if (k === 0) {
            c.fillStyle = rgba(t.accent2, a * 0.85);
            c.fillRect(W / 2 - side / 2, cy - side / 2, side, side);
          }
        }
        noGlow(c);
        // ticks along the edge, nine per side: each square is ten of the one inside it
        if (side > 120 && k > 0) {
          c.strokeStyle = rgba(t.accent, a * 0.35);
          c.lineWidth = 2;
          for (let q = 1; q < 10; q++) {
            const x = W / 2 - side / 2 + (q * side) / 10;
            c.beginPath();
            c.moveTo(x, cy - side / 2);
            c.lineTo(x, cy - side / 2 + Math.min(18, side * 0.04));
            c.stroke();
          }
        }
        const lab = s.levels?.[k];
        if (lab && side > 110 && side < 1500) {
          c.font = fontOf(t, 30, 700);
          c.textAlign = "left";
          c.fillStyle = rgba(t.ink, a * clamp01((1500 - side) / 500));
          c.fillText(lab, W / 2 - side / 2 + 10, cy - side / 2 - 12);
        }
      }
    } else if (grid) {
      const full = (W - 40) / grid.cols; // spacing when the whole grid is visible
      const startSp = 150;
      const sp = Math.exp(Math.log(startSp) + (Math.log(full) - Math.log(startSp)) * e);
      const hc = grid.mid % grid.cols, hr = Math.floor(grid.mid / grid.cols);
      for (let i = 0; i < grid.whole; i++) {
        const col = i % grid.cols, row = Math.floor(i / grid.cols);
        const x = W / 2 + (col - hc) * sp;
        const y = cy + (row - hr) * sp;
        if (x < -20 || x > W + 20 || y < 180 || y > H + 20) continue;
        const hotOne = grid.hot.has(i);
        const r = Math.max(1, sp * 0.34);
        if (hotOne) {
          glow(c, t.accent2, 20 + 24 * pulse);
          dot(c, x, y, Math.max(r, 5), t.accent2);
          noGlow(c);
        } else if (r < 2.2) {
          c.fillStyle = rgba(t.accent, 0.7);
          c.fillRect(x - r, y - r, r * 2, r * 2);
        } else dot(c, x, y, r, rgba(t.accent, 0.7));
      }
    }
    // the number
    c.textAlign = "center";
    const big = Math.min(150, 1500 / Math.max(6, shown.length));
    c.font = fontOf(t, big, 700, t.head);
    glow(c, t.accent2, done ? 34 + 20 * pulse : 16);
    c.fillStyle = done ? t.accent2 : t.ink;
    c.fillText(shown, W / 2, 120);
    noGlow(c);
    if (s.unit) {
      c.font = fontOf(t, 46, 600);
      c.fillStyle = t.muted;
      c.fillText(s.unit, W / 2, 185);
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={a1}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ embeddings: words settling next to related words
export const EmbedScene: React.FC<{ s: Extract<SimScene, { type: "embed" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const cols = palette(t);
  const groups = s.groups.slice(0, 4).map((g) => ({ label: g.label, words: g.words.slice(0, 5) }));
  const layout = useMemo(() => {
    const r = rand(hashStr(JSON.stringify(groups)));
    const n = groups.length;
    const centers = groups.map((_, i) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + (n === 2 ? Math.PI / 4 : 0.3);
      return [W / 2 + Math.cos(a) * 270, H / 2 + Math.sin(a) * (H / 2 - 190)] as [number, number];
    });
    const items = groups.flatMap((g, gi) =>
      g.words.map((w, wi) => {
        const a = (wi / g.words.length) * Math.PI * 2 + r();
        const rad = g.words.length > 1 ? 82 + 18 * r() : 0;
        return {
          w,
          gi,
          start: [70 + r() * (W - 140), 60 + r() * (H - 120)] as [number, number],
          end: [centers[gi][0] + Math.cos(a) * rad * 1.25, centers[gi][1] + Math.sin(a) * rad] as [number, number],
          lag: r() * 0.15,
        };
      }),
    );
    return { centers, items };
  }, [JSON.stringify(groups), H]);
  const m0 = Math.max(14, dur * 0.18), m1 = Math.max(m0 + 30, dur * 0.7);
  const halo = easeOut((f - m1 + 6) / 16);
  return (
    <Frame caption={s.caption} f={f} captionAt={m1}>
      <div style={{ position: "relative", width: W, height: H }}>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          {layout.centers.map((c, i) => (
            <circle key={i} cx={c[0]} cy={c[1]} r={(170 + 8 * pulse) * halo} fill={rgba(cols[i], 0.08)} stroke={rgba(cols[i], 0.55)} strokeWidth={3} style={{ filter: `drop-shadow(0 0 16px ${cols[i]})` }} />
          ))}
          {layout.items.map((a, i) =>
            layout.items.slice(i + 1).map((b, j) => {
              if (a.gi !== b.gi) return null;
              const pa = ease((f - m0) / (m1 - m0) - a.lag), pb = ease((f - m0) / (m1 - m0) - b.lag);
              const ax = a.start[0] + (a.end[0] - a.start[0]) * pa, ay = a.start[1] + (a.end[1] - a.start[1]) * pa;
              const bx = b.start[0] + (b.end[0] - b.start[0]) * pb, by = b.start[1] + (b.end[1] - b.start[1]) * pb;
              return <line key={`${i}-${j}`} x1={ax} y1={ay} x2={bx} y2={by} stroke={rgba(cols[a.gi], 0.5 * Math.min(pa, pb))} strokeWidth={3} />;
            }),
          )}
        </svg>
        {layout.items.map((it, i) => {
          const pop = easeOut((f - 2 - i * 1.5) / 10);
          const p = ease((f - m0) / (m1 - m0) - it.lag);
          const x = it.start[0] + (it.end[0] - it.start[0]) * p;
          const y = it.start[1] + (it.end[1] - it.start[1]) * p;
          const col = mixHex(t.muted, cols[it.gi], p);
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: x,
                top: y,
                transform: `translate(-50%,-50%) scale(${pop})`,
                fontFamily: t.mono,
                fontWeight: 700,
                fontSize: 40,
                color: t.ink,
                padding: "10px 22px",
                borderRadius: 16,
                background: t.card,
                border: `3px solid ${col}`,
                boxShadow: `0 0 ${10 + 14 * p}px ${col}`,
                whiteSpace: "nowrap",
              }}
            >
              {it.w}
            </div>
          );
        })}
        {groups.map((g, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: layout.centers[i][0],
              top: layout.centers[i][1] + 190,
              transform: "translate(-50%,-50%)",
              opacity: halo,
              fontFamily: t.body,
              fontWeight: 800,
              fontSize: 38,
              color: cols[i],
              textShadow: `0 0 18px ${t.bg}`,
              whiteSpace: "nowrap",
            }}
          >
            {g.label}
          </div>
        ))}
      </div>
    </Frame>
  );
};

// ================================================================ small charts side by side, each with its own best line and r
const fitStats = (pts: number[][]) => {
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of pts) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const m = sxx ? sxy / sxx : 0;
  return { m, b: my - m * mx, r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0 };
};

export const PanelsScene: React.FC<{ s: Extract<SimScene, { type: "panels" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const cols = palette(t);
  const sets = s.sets.slice(0, 4);
  const cols2 = sets.length > 2 ? 2 : sets.length;
  const rows = Math.ceil(sets.length / cols2);
  const gap = 34;
  const pw = (W - gap * (cols2 - 1)) / cols2, ph = (H - gap * (rows - 1)) / rows;
  // one shared scale, so the four charts can be compared by eye
  const all = sets.flatMap((d) => d.points);
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const pad = (lo: number, hi: number) => { const d = (hi - lo) * 0.12 || 1; return [lo - d, hi + d]; };
  const [x0, x1] = pad(Math.min(...xs), Math.max(...xs));
  const [y0, y1] = pad(Math.min(...ys), Math.max(...ys));
  const ix = 40, iy = 70; // inner margins: label on top, axis on the left
  const sx = (x: number) => ix + ((x - x0) / (x1 - x0)) * (pw - ix - 18);
  const sy = (y: number) => ph - 26 - ((y - y0) / (y1 - y0)) * (ph - iy - 26);
  const dotsEnd = Math.max(30, dur * 0.4), lineAt = dotsEnd + 4, rAt = lineAt + 18;
  return (
    <Frame caption={s.caption} f={f} captionAt={rAt + 10}>
      <div style={{ position: "relative", width: W, height: H }}>
        {sets.map((d, i) => {
          const col = cols[i % cols.length];
          const st = fitStats(d.points);
          const left = (i % cols2) * (pw + gap), top = Math.floor(i / cols2) * (ph + gap);
          const appear = easeOut((f - i * 4) / 12);
          const lp = ease((f - lineAt - i * 3) / 16);
          const ra = easeOut((f - rAt - i * 3) / 10);
          return (
            <div key={i} style={{ position: "absolute", left, top, width: pw, height: ph, opacity: appear, transform: `translateY(${(1 - appear) * 20}px)`,
              borderRadius: 22, background: rgba(col, 0.05), border: `3px solid ${rgba(col, 0.55)}` }}>
              <svg width={pw} height={ph} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
                <line x1={ix} y1={ph - 26} x2={pw - 18} y2={ph - 26} stroke={rgba(t.ink, 0.35)} strokeWidth={2} />
                <line x1={ix} y1={iy - 10} x2={ix} y2={ph - 26} stroke={rgba(t.ink, 0.35)} strokeWidth={2} />
                {s.line !== false ? (() => {
                  const ax = x0, bx = x0 + (x1 - x0) * lp;
                  return <line x1={sx(ax)} y1={sy(st.m * ax + st.b)} x2={sx(bx)} y2={sy(st.m * bx + st.b)} stroke={t.ink} strokeWidth={4} opacity={0.85} />;
                })() : null}
                {d.points.map((p, k) => {
                  const a = easeOut((f - 6 - i * 4 - (k / d.points.length) * (dotsEnd - 10)) / 8);
                  return <circle key={k} cx={sx(p[0])} cy={sy(p[1])} r={(9 + 2 * pulse) * a} fill={col} style={{ filter: `drop-shadow(0 0 6px ${col})` }} />;
                })}
              </svg>
              <div style={{ position: "absolute", left: 20, top: 12, fontFamily: t.head, fontWeight: 800, fontSize: 40, color: col }}>{d.label}</div>
              <div style={{ position: "absolute", right: 18, top: 16, fontFamily: t.mono, fontWeight: 700, fontSize: 34, color: t.ink, opacity: ra,
                padding: "2px 12px", borderRadius: 10, background: rgba(col, 0.18 * ra) }}>
                r = {st.r.toFixed(2)}
              </div>
            </div>
          );
        })}
      </div>
    </Frame>
  );
};

// ================================================================ classification: messages sorted into labelled bins
export const SortScene: React.FC<{ s: Extract<SimScene, { type: "sort" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const cols = palette(t);
  const bins = s.bins.slice(0, 4);
  const items = s.items.slice(0, 6).filter((it) => it.bin >= 0 && it.bin < bins.length);
  const n = Math.max(1, items.length);
  const gap = 26;
  const binW = (W - gap * (bins.length - 1)) / bins.length;
  const binTop = H - 330, binH = 250;
  const binX = (i: number) => i * (binW + gap) + binW / 2;
  const modelY = H * 0.4;
  // each message: appears at the top, goes into the model, is scored, then drops into its bin; the next one starts
  // while the last is still falling
  const start = 8, avail = Math.max(60, dur * 0.82 - start);
  const life = avail / (0.55 * (n - 1) + 1);
  const slot = life * 0.55;
  const seen = bins.map(() => 0);
  const placed = items.map((it) => seen[it.bin]++);
  const landedAt = (i: number) => start + i * slot + life * 0.92;
  const active = items.findIndex((_, i) => { const p = (f - start - i * slot) / life; return p >= 0.22 && p < 0.62; });
  const modelGlow = active >= 0 ? 1 : 0;
  return (
    <Frame caption={s.caption} f={f} captionAt={start + avail * 0.9}>
      <div style={{ position: "relative", width: W, height: H }}>
        {/* the model */}
        <div style={{ position: "absolute", zIndex: 2, left: W / 2, top: modelY, transform: "translate(-50%,-50%)", padding: "22px 46px", borderRadius: 26,
          background: `linear-gradient(${rgba(t.accent, 0.12)}, ${rgba(t.accent, 0.12)}), ${t.bg}`, border: `4px solid ${t.accent}`, boxShadow: `0 0 ${18 + 26 * modelGlow + 10 * pulse}px ${t.accent}`,
          fontFamily: t.head, fontWeight: 800, fontSize: 46, color: t.accent, whiteSpace: "nowrap", opacity: easeOut(f / 10) }}>
          {s.model || "Model"}
        </div>
        {/* bins */}
        {bins.map((b, i) => {
          const hits = items.filter((it, k) => it.bin === i && f >= landedAt(k));
          const lastHit = items.reduce((m, it, k) => (it.bin === i && f >= landedAt(k) ? landedAt(k) : m), -999);
          const flash = Math.exp(-Math.max(0, f - lastHit) / 8);
          const choose = active >= 0 && items[active].bin === i ? ease(((f - start - active * slot) / life - 0.4) / 0.15) : 0;
          return (
            <div key={i} style={{ position: "absolute", left: binX(i) - binW / 2, top: binTop, width: binW, height: binH,
              borderRadius: "0 0 26px 26px", border: `4px solid ${cols[i]}`, borderTop: "none",
              background: rgba(cols[i], 0.07 + 0.12 * flash + 0.08 * choose), boxShadow: `0 0 ${10 + 30 * Math.max(flash, choose)}px ${rgba(cols[i], 0.8)}`,
              opacity: easeOut((f - 4 - i * 3) / 12) }}>
              <div style={{ position: "absolute", bottom: -62, width: "100%", textAlign: "center", fontFamily: t.body, fontWeight: 800,
                fontSize: 40, color: cols[i], whiteSpace: "nowrap" }}>
                {b} <span style={{ fontFamily: t.mono, fontSize: 32, color: t.muted }}>{hits.length}</span>
              </div>
            </div>
          );
        })}
        {/* the arrow from the model to the bin it picks */}
        <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          {active >= 0 ? (() => {
            const p = (f - start - active * slot) / life;
            const a = ease((p - 0.4) / 0.15) * (1 - ease((p - 0.58) / 0.04));
            const bx = binX(items[active].bin);
            return <line x1={W / 2} y1={modelY + 50} x2={bx} y2={binTop - 10} stroke={rgba(cols[items[active].bin], 0.8 * a)} strokeWidth={5} strokeDasharray="14 12" />;
          })() : null}
        </svg>
        {/* the messages */}
        {items.map((it, i) => {
          const p = (f - start - i * slot) / life;
          if (p < 0) return null;
          const col = cols[it.bin];
          const restX = binX(it.bin), restY = binTop + binH - 46 - placed[i] * 56;
          let x = W / 2, y = 60, sc = 1, c = 0;
          if (p < 0.22) { const q = easeOut(p / 0.12); y = 60; sc = 0.85 + 0.15 * q; }
          else if (p < 0.4) { const q = ease((p - 0.22) / 0.18); y = 60 + (modelY - 120 - 60) * q; }
          else if (p < 0.6) { y = modelY - 120; c = ease((p - 0.4) / 0.15); }
          else { const q = ease((p - 0.6) / 0.32); x = W / 2 + (restX - W / 2) * q; y = modelY - 120 + (restY - (modelY - 120)) * q - Math.sin(q * Math.PI) * 60; sc = 1 - 0.38 * q; c = 1; }
          const pop = easeOut(p / 0.08);
          return (
            <div key={i} style={{ position: "absolute", zIndex: 1, left: x, top: y, transform: `translate(-50%,-50%) scale(${sc * pop})`,
              padding: "14px 26px", borderRadius: 18, background: t.card, border: `3px solid ${mixHex(t.muted, col, c)}`,
              boxShadow: `0 0 ${8 + 16 * c}px ${rgba(col, 0.6 * c)}`, fontFamily: t.body, fontWeight: 600, fontSize: 36, color: t.ink,
              whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 14 }}>
              <span style={{ fontSize: 30, opacity: 0.8 }}>✉</span>{it.text}
            </div>
          );
        })}
      </div>
    </Frame>
  );
};

// ================================================================ 3D boxes, as Blender's cube + scale builds them
type Box = { c: number[]; h: number[] }; // centre and half sizes (Blender's scale on its default 2-unit cube)
type V3 = [number, number, number];

const chairParts = (h: number, kind: "full" | "noback" | "loose" = "full"): Box[] => {
  const lift = kind === "loose" ? 0.42 : 0; // parts that do not touch: the seat and back float above the legs
  const out: Box[] = [{ c: [0, 0, h + lift], h: [0.5, 0.5, 0.05] }];
  if (kind !== "noback") out.push({ c: [kind === "loose" ? 0.12 : 0, 0.45, h + 0.45 + lift + (kind === "loose" ? 0.12 : 0)], h: [0.5, 0.05, 0.45] });
  for (const x of [-0.45, 0.45]) for (const y of [-0.45, 0.45]) out.push({ c: [x, y, h / 2], h: [0.05, 0.05, h / 2] });
  return out;
};

const drawBoxes = (c: CanvasRenderingContext2D, boxes: { b: Box; a: number; col: string }[],
  o: { cx: number; cy: number; S: number; ang: number; el: number; bg: string; floor?: string }) => {
  const ca = Math.cos(o.ang), sa = Math.sin(o.ang), ce = Math.cos(o.el), se = Math.sin(o.el);
  const rot = (p: number[]): V3 => [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca, p[2]];
  const toCam = (r: V3) => -r[1] * ce + r[2] * se;
  const proj = (p: number[]) => { const r = rot(p); return [o.cx + o.S * r[0], o.cy - o.S * (r[1] * se + r[2] * ce)]; };
  if (o.floor) { // a floor grid, so the object reads as standing in 3D space
    c.strokeStyle = o.floor;
    c.lineWidth = 1.5;
    for (let k = -4; k <= 4; k++) {
      const v = (k / 4) * 1.1;
      for (const [a, b] of [[[v, -1.1, 0], [v, 1.1, 0]], [[-1.1, v, 0], [1.1, v, 0]]]) {
        const A = proj(a), B = proj(b);
        c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke();
      }
    }
  }
  const faces: { pts: number[][]; d: number; light: number; a: number; col: string }[] = [];
  const L: V3 = [-0.45, -0.55, 0.7];
  for (const { b, a, col } of boxes) {
    if (a <= 0.001) continue;
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[ax] = s;
      const rn = rot(n);
      if (toCam(rn) <= 0.001) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
        const p = [...b.c]; p[ax] += s * b.h[ax]; p[u] += i * b.h[u]; p[v] += j * b.h[v]; return p;
      });
      const ctr = [...b.c]; ctr[ax] += s * b.h[ax];
      const light = Math.max(0, rn[0] * L[0] + rn[1] * L[1] + rn[2] * L[2]);
      faces.push({ pts: pts.map(proj), d: toCam(rot(ctr)), light, a, col });
    }
  }
  faces.sort((p, q) => p.d - q.d);
  for (const fc of faces) {
    c.beginPath();
    fc.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.globalAlpha = fc.a;
    c.fillStyle = mixHex(o.bg, fc.col, 0.22 + 0.5 * fc.light);
    c.fill();
    c.strokeStyle = fc.col;
    c.lineWidth = 2.5;
    c.stroke();
  }
  c.globalAlpha = 1;
};

const CODE_KW = /(#.*$)|\b(import|def|for|in)\b|(\b\d+(?:\.\d+)?\b)/g;
const CodeLine: React.FC<{ text: string; t: Theme }> = ({ text, t }) => {
  const out: React.ReactNode[] = [];
  let last = 0, m: RegExpExecArray | null;
  CODE_KW.lastIndex = 0;
  while ((m = CODE_KW.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const color = m[1] ? t.muted : m[2] ? t.accent : t.accent2;
    out.push(<span key={m.index} style={{ color }}>{m[0]}</span>);
    last = m.index + m[0].length;
    if (!m[0].length) CODE_KW.lastIndex++;
  }
  out.push(text.slice(last));
  return <>{out}</>;
};

const chairCode = (h: string) => [
  "import bpy",
  "def box(x, y, z, sx, sy, sz):",
  "    bpy.ops.mesh.primitive_cube_add(location=(x, y, z))",
  "    bpy.context.object.scale = (sx, sy, sz)",
  `h = ${h}  # seat height`,
  "box(0, 0, h, 0.5, 0.5, 0.05)  # seat",
  "box(0, 0.45, h + 0.45, 0.5, 0.05, 0.45)  # back",
  "for x in (-0.45, 0.45):",
  "    for y in (-0.45, 0.45):",
  "        box(x, y, h / 2, 0.05, 0.05, h / 2)  # leg",
];

// Code being typed builds a chair part by part (edit: the finished code, one number changed, the chair changes with it)
export const CodeBuildScene: React.FC<{ s: Extract<SimScene, { type: "codebuild" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const edit = !!s.edit;
  const lineH = 34, codeH = 10 * lineH + 36, viewTop = codeH + 22, viewH = H - viewTop;
  // editing: select the seat height, type the new value, the chair grows to it
  const e0 = Math.max(16, dur * 0.22), typed = e0 + 14, grown = typed + 34;
  const hNow = edit ? 0.45 + 0.45 * ease((f - typed) / (grown - typed)) : 0.45;
  const code = chairCode(edit && f >= typed ? "0.9" : "0.45");
  // building: the code is typed out; each part appears when its line is finished
  const total = code.reduce((a, l) => a + l.length + 1, 0);
  const typeStart = 4, typeDur = Math.max(40, dur * 0.66);
  const shown = edit ? Infinity : ((f - typeStart) / typeDur) * total;
  let cum = 0;
  const lineDone = code.map((l) => { cum += l.length + 1; return typeStart + (cum / total) * typeDur; });
  const partAt = [lineDone[5], lineDone[6], ...[0, 1, 2, 3].map((k) => lineDone[9] + k * 5)];
  const parts = chairParts(hNow).map((b, i) => {
    const q = edit ? 1 : easeOut((f - partAt[i]) / 10);
    const grownBox: Box = { c: [b.c[0], b.c[1], b.c[2] - b.h[2] + b.h[2] * q], h: [b.h[0], b.h[1], b.h[2] * Math.max(0.02, q)] };
    return { b: grownBox, a: q, col: i === 0 ? t.accent : i === 1 ? t.accent2 : palette(t)[3] };
  });
  const S = (viewH * 1.0) / ((edit ? 0.9 : 0.45) + 0.9 + 0.45);
  const ang = 0.55 + 0.35 * Math.sin(f / 50) + f * 0.004;
  let left = 0;
  return (
    <Frame caption={s.caption} f={f} captionAt={edit ? grown : typeStart + typeDur}>
      <div style={{ position: "relative", width: W, height: H }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: codeH, boxSizing: "border-box", padding: "18px 26px", borderRadius: 22,
          background: t.card, border: `3px solid ${t.cardBorder}`, fontFamily: t.mono, fontSize: 25, lineHeight: `${lineH}px`, color: t.ink,
          whiteSpace: "pre", overflow: "hidden", opacity: easeOut(f / 8) }}>
          {code.map((l, i) => {
            const n = Math.max(0, Math.min(l.length, Math.floor(shown - left)));
            left += l.length + 1;
            const isEdit = edit && i === 4;
            const sel = isEdit ? ease((f - e0) / 8) * (1 - ease((f - typed) / 4)) : 0;
            const done = isEdit ? Math.exp(-Math.max(0, f - typed) / 30) * (f >= typed ? 1 : 0) : 0;
            const cursor = !edit && n > 0 && n < l.length;
            return (
              <div key={i} style={{ height: lineH, background: isEdit ? rgba(t.accent2, 0.12 * sel + 0.25 * done) : "transparent", borderRadius: 6 }}>
                {isEdit && sel > 0.05 ? (
                  <>h = <span style={{ background: rgba(t.accent2, 0.55 * sel), color: t.ink }}>0.45</span>  <span style={{ color: t.muted }}># seat height</span></>
                ) : (
                  <CodeLine text={l.slice(0, n)} t={t} />
                )}
                {cursor ? <span style={{ background: t.accent, opacity: Math.floor(f / 8) % 2 ? 0.9 : 0.3 }}> </span> : null}
              </div>
            );
          })}
        </div>
        <div style={{ position: "absolute", left: 0, top: viewTop, width: W, height: viewH }}>
          <Canvas h={viewH} draw={(c) => {
            glow(c, t.accent, 6 + 4 * pulse);
            drawBoxes(c, parts, { cx: W / 2, cy: viewH * 0.9, S, ang, el: 0.5, bg: t.bg, floor: rgba(t.ink, 0.12) });
            noGlow(c);
          }} />
          <div style={{ position: "absolute", left: 18, top: 6, fontFamily: t.mono, fontSize: 28, color: t.muted }}>{edit ? "h = 0.45 → 0.9" : "Blender"}</div>
        </div>
      </div>
    </Frame>
  );
};

// Reinforcement learning: attempts are scored, and higher-scoring attempts become more likely next time
export const RewardScene: React.FC<{ s: Extract<SimScene, { type: "reward" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const rewards = (s.rewards ?? [0.1, 0.5, 0.9]).slice(0, 3);
  const labels = s.labels ?? ["Parts not joined", "No back", "Complete"];
  const kinds: ("loose" | "noback" | "full")[] = ["loose", "noback", "full"];
  // made-up attempts at the same small fix; the circles are 3 checks (tests) that run the code
  const codes = (s.codes ?? ["def add(a, b):\n    return a - b", "def add(a, b):\n    if a > 0:\n        return a + b\n    return 0", "def add(a, b):\n    return a + b"]).slice(0, 3);
  const n = rewards.length;
  const before = rewards.map(() => 1 / n);
  const ex = rewards.map((r) => Math.exp(2 * r));
  const after = ex.map((v) => v / ex.reduce((a, b) => a + b, 0));
  const colW = W / n;
  const scoreAt = dur * 0.22, moveAt = dur * 0.5, moveEnd = dur * 0.68;
  const mv = ease((f - moveAt) / (moveEnd - moveAt));
  const best = rewards.indexOf(Math.max(...rewards));
  const cols = [palette(t)[2], t.accent2, palette(t)[3]];
  const viewH = 330;
  return (
    <Frame caption={s.caption} f={f} captionAt={moveEnd}>
      <div style={{ position: "relative", width: W, height: H - 40 }}>
        {s.object === "code" ? (codes.map((code, i) => {
          const a = easeOut((f - i * 6) / 12);
          const chars = Math.floor(clamp01((f - 4 - i * 6) / (scoreAt * 0.8)) * code.length);
          const pass = Math.round(rewards[i] * 3);
          return (
            <div key={i} style={{ position: "absolute", left: colW * i + 16, top: 10, width: colW - 32, height: viewH - 30, opacity: a, borderRadius: 18,
              border: `3px solid ${cols[i]}`, background: rgba(cols[i], 0.08), boxShadow: `0 0 ${i === best ? 8 + 20 * mv + 6 * pulse : 6}px ${cols[i]}`, padding: "18px 16px", boxSizing: "border-box" }}>
              <div style={{ fontFamily: t.mono, fontSize: 18, color: t.muted, marginBottom: 8 }}>{`try ${i + 1}`}</div>
              <pre style={{ margin: 0, fontFamily: t.mono, fontSize: 21, lineHeight: 1.45, color: t.ink, whiteSpace: "pre" }}>{code.slice(0, chars)}</pre>
              <div style={{ position: "absolute", bottom: 16, left: 0, width: "100%", display: "flex", justifyContent: "center", gap: 12 }}>
                {[0, 1, 2].map((k) => {
                  const ka = easeOut((f - scoreAt + 10 - i * 8 - k * 4) / 8);
                  const ok = k < pass;
                  const col = ok ? palette(t)[3] : palette(t)[2];
                  return <div key={k} style={{ width: 46, height: 46, borderRadius: 23, border: `3px solid ${col}`, opacity: ka, transform: `scale(${0.6 + 0.4 * ka})`,
                    display: "flex", alignItems: "center", justifyContent: "center", fontFamily: t.body, fontWeight: 800, fontSize: 26, color: col }}>{ok ? "✓" : "✗"}</div>;
                })}
              </div>
            </div>
          );
        })) : <Canvas h={viewH} draw={(c) => {
          for (let i = 0; i < n; i++) {
            const a = easeOut((f - i * 6) / 12);
            const kind = kinds[i] ?? "full";
            const parts = chairParts(0.45, kind).map((b) => ({ b, a, col: cols[i] }));
            glow(c, cols[i], i === best ? 6 + 10 * mv + 4 * pulse : 5);
            drawBoxes(c, parts, { cx: colW * (i + 0.5), cy: viewH * 0.88, S: 132, ang: 0.6 + f * 0.006, el: 0.5, bg: t.bg });
          }
          noGlow(c);
        }} />}
        {rewards.map((r, i) => {
          const sa = easeOut((f - scoreAt - i * 8) / 12);
          const shownR = r * clamp01((f - scoreAt - i * 8) / 14);
          const p = before[i] + (after[i] - before[i]) * mv;
          const hl = i === best ? mv : 0;
          return (
            <div key={i} style={{ position: "absolute", left: colW * i, top: viewH, width: colW, textAlign: "center", opacity: easeOut((f - i * 6) / 12) }}>
              <div style={{ fontFamily: t.body, fontWeight: 700, fontSize: 32, color: t.ink, height: 50 }}>{labels[i]}</div>
              <div style={{ display: "inline-block", marginTop: 54, padding: "6px 22px", borderRadius: 14, opacity: sa, transform: `scale(${0.7 + 0.3 * sa})`,
                background: rgba(cols[i], 0.2), border: `3px solid ${cols[i]}`, fontFamily: t.mono, fontWeight: 700, fontSize: 40, color: t.ink }}>
                {shownR.toFixed(1)}
              </div>
              <div style={{ margin: "86px auto 0", width: colW - 70, height: 150, position: "relative", borderBottom: `3px solid ${rgba(t.ink, 0.4)}` }}>
                <div style={{ position: "absolute", bottom: 0, left: "22%", width: "56%", height: `${p * 100 * 1.4}%`, maxHeight: "100%", borderRadius: "10px 10px 0 0",
                  background: cols[i], boxShadow: `0 0 ${10 + 24 * hl}px ${cols[i]}` }} />
              </div>
              <div style={{ marginTop: 8, fontFamily: t.mono, fontWeight: 700, fontSize: 36, color: i === best ? cols[i] : t.ink }}>{Math.round(p * 100)}%</div>
            </div>
          );
        })}
        <div style={{ position: "absolute", top: viewH + 56, width: W, textAlign: "center", fontFamily: t.body, fontSize: 30, color: t.muted, opacity: easeOut((f - scoreAt) / 10) }}>Reward (the score)</div>
        <div style={{ position: "absolute", top: viewH + 190, width: W, textAlign: "center", fontFamily: t.body, fontSize: 30, color: t.muted, opacity: easeOut((f - 10) / 10) }}>
          {mv > 0.02 ? "Chance of writing it next time" : "Chance of writing it"}
        </div>
      </div>
    </Frame>
  );
};

// A model's files downloading to a laptop, then what the licence allows
export const DownloadScene: React.FC<{ s: Extract<SimScene, { type: "download" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const dl0 = 10, dl1 = Math.max(40, dur * 0.42);
  const prog = ease((f - dl0) / (dl1 - dl0));
  const fly = ease((f - 4) / (dl1 * 0.5));
  const lapTop = 150, lapW = 560, lapH = 330, lapX = (W - lapW) / 2;
  const items = s.items.slice(0, 3);
  const good = palette(t)[3], bad = palette(t)[2];
  return (
    <Frame caption={s.caption} f={f} captionAt={dl1 + 20 + items.length * 8}>
      <div style={{ position: "relative", width: W, height: H - 60 }}>
        {/* laptop */}
        <div style={{ position: "absolute", left: lapX, top: lapTop, width: lapW, height: lapH, borderRadius: 22, border: `5px solid ${t.accent}`,
          background: rgba(t.accent, 0.06), boxShadow: `0 0 ${12 + 8 * pulse + 20 * Math.exp(-Math.max(0, f - dl1) / 10) * (f > dl1 ? 1 : 0)}px ${t.accent}` }}>
          <div style={{ position: "absolute", left: 40, right: 40, top: 150, height: 34, borderRadius: 17, background: rgba(t.ink, 0.12), overflow: "hidden" }}>
            <div style={{ width: `${prog * 100}%`, height: "100%", background: t.accent, borderRadius: 17 }} />
          </div>
          <div style={{ position: "absolute", width: "100%", top: 200, textAlign: "center", fontFamily: t.mono, fontSize: 32, color: t.ink }}>
            {prog < 1 ? `Downloading ${Math.round(prog * 100)}%` : "Downloaded: free"}
          </div>
        </div>
        <div style={{ position: "absolute", left: lapX - 50, top: lapTop + lapH, width: lapW + 100, height: 26, borderRadius: "0 0 26px 26px", background: t.accent, opacity: 0.85 }} />
        {/* the model files, flying into the laptop */}
        <div style={{ position: "absolute", left: W / 2, top: 20 + fly * (lapTop + 40), transform: `translate(-50%,0) scale(${1 - 0.35 * fly})`, opacity: 1 - ease((f - dl1 * 0.5) / 6),
          padding: "16px 30px", borderRadius: 18, background: t.card, border: `3px solid ${t.accent2}`, fontFamily: t.body, fontWeight: 700, fontSize: 40, color: t.ink, whiteSpace: "nowrap" }}>
          <span style={{ color: t.accent2 }}>⬇ </span>{s.file}
        </div>
        {/* what the licence allows */}
        {items.map((it, i) => {
          const a = easeOut((f - dl1 - 6 - i * 10) / 10);
          const col = it.ok ? good : bad;
          return (
            <div key={i} style={{ position: "absolute", left: 40, right: 40, top: lapTop + lapH + 70 + i * 92, opacity: a, transform: `translateX(${(1 - a) * -40}px)`,
              display: "flex", alignItems: "center", gap: 24, fontFamily: t.body, fontWeight: 700, fontSize: 42, color: t.ink }}>
              <span style={{ width: 62, height: 62, borderRadius: 31, background: rgba(col, 0.2), border: `3px solid ${col}`, color: col, display: "flex",
                alignItems: "center", justifyContent: "center", fontSize: 38, flex: "none" }}>{it.ok ? "✓" : "✗"}</span>
              {it.text}
            </div>
          );
        })}
      </div>
    </Frame>
  );
};

// Hashing: a login check, inputs turning into same-length codes, and a dictionary lookup
export const HashScene: React.FC<{ s: Extract<SimScene, { type: "hash" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const box = (top: number, on: number, label = "Hash function") => (
    <div style={{ position: "absolute", zIndex: 2, left: W / 2, top, transform: "translate(-50%,-50%)", padding: "20px 50px", borderRadius: 24,
      background: `linear-gradient(${rgba(t.accent, 0.14)}, ${rgba(t.accent, 0.14)}), ${t.bg}`, border: `4px solid ${t.accent}`,
      boxShadow: `0 0 ${16 + 30 * on + 8 * pulse}px ${t.accent}`, fontFamily: t.head, fontWeight: 800, fontSize: 44, color: t.accent, whiteSpace: "nowrap" }}>
      {label}
    </div>
  );
  const chip = (text: string, x: number, y: number, extra: React.CSSProperties = {}) => (
    <div style={{ position: "absolute", zIndex: 1, left: x, top: y, transform: "translate(-50%,-50%)", padding: "12px 26px", borderRadius: 16, background: t.card,
      border: `3px solid ${t.accent2}`, fontFamily: t.mono, fontWeight: 700, fontSize: 36, color: t.ink, whiteSpace: "nowrap", ...extra }}>{text}</div>
  );
  if (s.mode === "inputs") {
    const items = (s.items ?? []).slice(0, 3);
    const n = Math.max(1, items.length);
    const start = 6, life = Math.max(40, (dur * 0.8 - start) / (0.6 * (n - 1) + 1)), slot = life * 0.6;
    const boxY = 200, rowY = (i: number) => 340 + i * 150;
    const on = items.some((_, i) => { const p = (f - start - i * slot) / life; return p > 0.3 && p < 0.5; }) ? 1 : 0;
    const allDone = start + (n - 1) * slot + life;
    return (
      <Frame caption={s.caption} f={f} captionAt={allDone - 10}>
        <div style={{ position: "relative", width: W, height: H - 60 }}>
          {box(boxY, on)}
          {items.map((it, i) => {
            const p = (f - start - i * slot) / life;
            if (p < 0) return null;
            const inY = 40 + (boxY - 40) * ease((p - 0.12) / 0.2);
            const inA = 1 - ease((p - 0.3) / 0.06);
            const outA = easeOut((p - 0.45) / 0.15);
            const outY = boxY + (rowY(i) - boxY) * ease((p - 0.45) / 0.3);
            const code = it.code ?? "";
            const typedN = Math.floor(code.length * clamp01((p - 0.5) / 0.35));
            return (
              <React.Fragment key={i}>
                {inA > 0.01 ? chip(it.text, W / 2, inY, { opacity: inA * easeOut(p / 0.08) }) : null}
                <div style={{ position: "absolute", left: W / 2, top: outY, transform: "translate(-50%,-30%)", opacity: outA, textAlign: "center" }}>
                  <div style={{ fontFamily: t.body, fontSize: 30, color: t.muted, fontWeight: 600 }}>{it.text}</div>
                  <div style={{ marginTop: 6, padding: "8px 18px", borderRadius: 12, border: `2px solid ${rgba(t.accent, 0.6)}`, background: rgba(t.accent, 0.08),
                    fontFamily: t.mono, fontSize: 32, lineHeight: "40px", color: t.ink, whiteSpace: "pre", textAlign: "left" }}>
                    {code.slice(0, 32).padEnd(32, " ").slice(0, Math.max(0, Math.min(32, typedN))).padEnd(32, " ")}{"\n"}
                    {code.slice(32, Math.max(32, typedN)).padEnd(32, " ")}
                  </div>
                </div>
              </React.Fragment>
            );
          })}
          <div style={{ position: "absolute", top: rowY(n) - 30, width: W, textAlign: "center", fontFamily: t.body, fontWeight: 800, fontSize: 38, color: t.accent2,
            opacity: easeOut((f - allDone + 14) / 10) }}>{s.note ?? `Every code: ${(items[0]?.code ?? "").length} characters`}</div>
        </div>
      </Frame>
    );
  }
  if (s.mode === "lookup") {
    const words = (s.words ?? ["tea", "milk", "bread", "rice", "eggs", "jam", "coffee", "salt"]).slice(0, 8);
    const key = s.key ?? "coffee";
    const target = Math.max(0, words.indexOf(key));
    const slots = s.slots ?? [3, 0, 6, 1, 7, 4, 2, 5]; // where each word sits in the dictionary
    const cellW = (W - 3 * 14) / 4, cellH = 74;
    const gridTop1 = 60, gridTop2 = 470;
    const scan0 = 10, scanStep = Math.max(7, (dur * 0.45 - scan0) / (target + 1));
    const scanned = clamp01((f - scan0) / (scanStep * (target + 1))) * (target + 1);
    const cur = Math.min(target, Math.floor(scanned));
    const listDone = scan0 + scanStep * (target + 1);
    const j0 = listDone + 6, j1 = j0 + 18, j2 = j1 + 14;
    const grid = (top: number, order: number[], state: (i: number) => { col: string; a: number }) => (
      order.map((wi, pos) => {
        const st = state(pos);
        return (
          <div key={`${top}-${pos}`} style={{ position: "absolute", left: (pos % 4) * (cellW + 14), top: top + Math.floor(pos / 4) * (cellH + 14), width: cellW, height: cellH,
            borderRadius: 14, border: `3px solid ${st.a > 0 ? st.col : rgba(t.ink, 0.25)}`, background: rgba(st.col, 0.18 * st.a), display: "flex", alignItems: "center",
            justifyContent: "center", fontFamily: t.mono, fontSize: 32, color: t.ink, boxShadow: st.a > 0.5 ? `0 0 ${14 + 6 * pulse}px ${st.col}` : "none" }}>
            <span style={{ color: t.muted, fontSize: 22, marginRight: 10 }}>{pos}</span>{words[wi]}
          </div>
        );
      })
    );
    const dictOrder = words.map((_, i) => i).sort((a, b) => slots[a] - slots[b]);
    const slotOfKey = slots[target];
    const label = (top: number, text: string, count: string, a: number) => (
      <div style={{ position: "absolute", left: 0, right: 0, top: top - 52, display: "flex", justifyContent: "space-between", opacity: a, fontFamily: t.body, fontWeight: 800, fontSize: 36 }}>
        <span style={{ color: t.ink }}>{text}</span><span style={{ fontFamily: t.mono, color: t.accent2 }}>{count}</span>
      </div>
    );
    return (
      <Frame caption={s.caption} f={f} captionAt={j2 + 6}>
        <div style={{ position: "relative", width: W, height: H - 60 }}>
          {label(gridTop1, "List: check one by one", `checks: ${Math.min(target + 1, Math.ceil(scanned))}`, easeOut(f / 10))}
          {grid(gridTop1, words.map((_, i) => i), (pos) => {
            const seen = scanned > pos;
            const hit = pos === target && scanned >= target + 1;
            return { col: hit ? palette(t)[3] : pos === cur ? t.accent2 : rgba(t.ink, 0.5), a: hit ? 1 : seen ? (pos === cur ? 1 : 0.35) : 0 };
          })}
          {label(gridTop2, "Dictionary: hash the key, go to its slot", f >= j2 ? "checks: 1" : "checks: 0", easeOut((f - listDone) / 10))}
          <div style={{ position: "absolute", top: gridTop2 - 160, left: 0, right: 0, height: 80, opacity: easeOut((f - listDone) / 10) }}>
            {chip(key, 140, 40, { border: `3px solid ${t.accent2}` })}
            <div style={{ position: "absolute", left: 260, top: 38, width: 120 * ease((f - j0) / 10), height: 4, background: t.accent }} />
            <div style={{ position: "absolute", left: 390, top: 0, padding: "12px 24px", borderRadius: 16, border: `3px solid ${t.accent}`, fontFamily: t.mono, fontSize: 32,
              color: t.accent, opacity: easeOut((f - j0) / 8) }}>hash → slot {slotOfKey}</div>
          </div>
          <div style={{ opacity: easeOut((f - listDone) / 10) }}>
            {grid(gridTop2, dictOrder, (pos) => {
              const hit = pos === slotOfKey && f >= j1;
              return { col: palette(t)[3], a: hit ? ease((f - j1) / 8) : 0 };
            })}
          </div>
        </div>
      </Frame>
    );
  }
  // login
  const pw = s.password ?? "coffee";
  const code = (s.code ?? "37290d74ac4d186e").slice(0, 16);
  const rows = s.rows ?? [{ user: "alex", code: "9f86d081884c7d65" }, { user: "sam", code }, { user: "kim", code: "5e884898da280471" }];
  const match = Math.max(0, rows.findIndex((r) => r.code.slice(0, 16) === code));
  const type1 = Math.max(18, dur * 0.18), drop = type1 + Math.max(12, dur * 0.12), out1 = drop + 14, cmp = out1 + Math.max(16, dur * 0.1), ok = cmp + 18;
  const nTyped = Math.floor(pw.length * clamp01((f - 4) / (type1 - 4)));
  const pwY = 70 + (200 - 70) * ease((f - type1) / (drop - type1));
  const boxY = 220;
  const codeA = easeOut((f - out1) / 10);
  const dbTop = 400, rowH = 76;
  const matchedChars = Math.floor(16 * clamp01((f - cmp) / 16));
  return (
    <Frame caption={s.caption} f={f} captionAt={ok}>
      <div style={{ position: "relative", width: W, height: H - 60 }}>
        <div style={{ position: "absolute", left: 30, top: 18, fontFamily: t.body, fontSize: 30, color: t.muted, opacity: 1 - ease((f - type1) / 8) }}>Password typed</div>
        {f < drop + 2 ? chip(pw.slice(0, nTyped) + (f < type1 && Math.floor(f / 8) % 2 ? "|" : " "), W / 2, pwY, { minWidth: 300, textAlign: "center", opacity: 1 - ease((f - drop + 4) / 6) }) : null}
        {box(boxY, f > type1 && f < out1 + 8 ? 1 : 0)}
        <div style={{ position: "absolute", left: W / 2, top: 318, transform: "translate(-50%,-50%)", opacity: codeA, fontFamily: t.mono, fontWeight: 700, fontSize: 40,
          color: t.accent2, padding: "8px 20px", borderRadius: 12, border: `3px dashed ${t.accent2}` }}>{code}…</div>
        <div style={{ position: "absolute", left: 0, right: 0, top: dbTop, borderRadius: 22, border: `3px solid ${t.cardBorder}`, background: t.card, padding: "16px 26px 20px",
          opacity: easeOut((f - 6) / 12) }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: t.body, fontWeight: 800, fontSize: 34, color: t.ink, marginBottom: 10 }}>
            <span>Website's stored codes</span><span style={{ color: palette(t)[2], fontSize: 30 }}>no passwords</span>
          </div>
          {rows.map((r, i) => {
            const hl = i === match ? ease((f - cmp) / 10) : 0;
            return (
              <div key={i} style={{ height: rowH, display: "flex", alignItems: "center", gap: 30, fontFamily: t.mono, fontSize: 36, color: t.ink, borderRadius: 12, padding: "0 14px",
                background: rgba(palette(t)[3], 0.16 * hl), boxShadow: hl > 0.5 ? `0 0 ${12 + 8 * pulse}px ${palette(t)[3]}` : "none" }}>
                <span style={{ width: 110, color: t.muted }}>{r.user}</span>
                <span>
                  {i === match ? <><span style={{ color: palette(t)[3] }}>{r.code.slice(0, matchedChars)}</span>{r.code.slice(matchedChars, 16)}</> : r.code.slice(0, 16)}…
                </span>
              </div>
            );
          })}
        </div>
        <div style={{ position: "absolute", width: W, top: dbTop + 110 + rows.length * rowH, textAlign: "center", fontFamily: t.body, fontWeight: 800, fontSize: 42,
          color: palette(t)[3], opacity: easeOut((f - ok) / 10), transform: `scale(${0.8 + 0.2 * easeOut((f - ok) / 10)})` }}>✓ Codes match: logged in</div>
      </div>
    </Frame>
  );
};

// ---------- helpers for the scenes below ----------
export const rrect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
};
const wrapText = (c: CanvasRenderingContext2D, text: string, maxW: number) => {
  const out: string[] = [];
  let cur = "";
  text.split(" ").forEach((w) => {
    const next = cur ? cur + " " + w : w;
    if (c.measureText(next).width > maxW && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  });
  if (cur) out.push(cur);
  return out;
};
const sig = (z: number) => 1 / (1 + Math.exp(-z));
// a music note: one note, or two joined by a beam
const drawNote = (c: CanvasRenderingContext2D, x: number, y: number, s: number, col: string, double: boolean) => {
  c.fillStyle = col;
  c.strokeStyle = col;
  c.lineWidth = 4 * s;
  const head = (hx: number, hy: number) => {
    c.save();
    c.translate(hx, hy);
    c.rotate(-0.4);
    c.beginPath();
    c.ellipse(0, 0, 13 * s, 9 * s, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  };
  head(x, y);
  c.beginPath();
  c.moveTo(x + 11 * s, y - 2 * s);
  c.lineTo(x + 11 * s, y - 52 * s);
  c.stroke();
  if (double) {
    head(x + 36 * s, y - 8 * s);
    c.beginPath();
    c.moveTo(x + 47 * s, y - 10 * s);
    c.lineTo(x + 47 * s, y - 60 * s);
    c.stroke();
    c.lineWidth = 9 * s;
    c.beginPath();
    c.moveTo(x + 11 * s, y - 50 * s);
    c.lineTo(x + 47 * s, y - 58 * s);
    c.stroke();
  } else {
    c.beginPath();
    c.moveTo(x + 11 * s, y - 52 * s);
    c.quadraticCurveTo(x + 32 * s, y - 40 * s, x + 26 * s, y - 22 * s);
    c.stroke();
  }
};

// ================================================================ opening: a prompt typed into a model that makes something (owner, 2026-12-22)
// The owner wants openers that move: the input going in and the output coming out, not a row of word boxes.
export const GenerateScene: React.FC<{ s: Extract<SimScene, { type: "generate" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const out = s.output ?? "music";
  const typeEnd = Math.min(34, Math.max(16, dur * 0.32));
  const outStart = typeEnd + 4;
  const pink = palette(t)[2], green = palette(t)[3];
  const draw = (c: CanvasRenderingContext2D) => {
    // the prompt, typed (already started on frame 0)
    const bx = 40, by = 10, bw = W - 80, bh = 180;
    c.fillStyle = rgba(t.accent, 0.08);
    rrect(c, bx, by, bw, bh, 24);
    c.fill();
    glow(c, t.accent, 12 + 6 * pulse);
    c.strokeStyle = t.accent;
    c.lineWidth = 4;
    rrect(c, bx, by, bw, bh, 24);
    c.stroke();
    noGlow(c);
    c.textAlign = "left";
    c.font = fontOf(t, 26, 700, t.mono);
    c.fillStyle = t.muted;
    c.fillText(s.inputLabel ?? "Prompt", bx + 28, by + 44);
    c.font = fontOf(t, 42, 600);
    const lines = wrapText(c, s.prompt, bw - 60).slice(0, 2);
    let left = Math.floor(clamp01((f + 8) / typeEnd) * s.prompt.length);
    let endX = bx + 28, endY = by + 100;
    c.fillStyle = t.ink;
    lines.forEach((ln, i) => {
      const part = ln.slice(0, Math.max(0, left));
      left -= ln.length + 1;
      if (!part) return;
      const y = by + 100 + i * 52;
      c.fillText(part, bx + 28, y);
      endX = bx + 28 + c.measureText(part).width + 4;
      endY = y;
    });
    if (f < outStart || Math.floor(f / 8) % 2 === 0) {
      c.fillStyle = t.accent;
      c.fillRect(endX, endY - 36, 5, 44);
    }
    // what goes in flows down into the model, and on out of it
    const chipY = 280, chipH = 112, chipW = 440;
    const stream = (y0: number, y1: number, on: number, col: string) => {
      for (let i = 0; i < 5; i++) {
        const ph = ((f * 0.06 + i / 5) % 1);
        glow(c, col, 10);
        dot(c, W / 2 + Math.sin(ph * 9 + i) * 6, y0 + ph * (y1 - y0), 8 * on * Math.sin(ph * Math.PI), col);
      }
      noGlow(c);
    };
    stream(by + bh + 6, chipY - 6, clamp01((f - 2) / 6), t.accent);
    const busy = clamp01((f - 6) / 8);
    c.fillStyle = rgba(t.accent2, 0.1 + 0.08 * busy);
    rrect(c, (W - chipW) / 2, chipY, chipW, chipH, 28);
    c.fill();
    glow(c, t.accent2, 10 + 22 * busy + 8 * pulse);
    c.strokeStyle = t.accent2;
    c.lineWidth = 5;
    c.setLineDash([60, 24]);
    c.lineDashOffset = -f * 5 * busy;
    rrect(c, (W - chipW) / 2, chipY, chipW, chipH, 28);
    c.stroke();
    c.setLineDash([]);
    noGlow(c);
    c.textAlign = "center";
    c.font = fontOf(t, 50, 800);
    c.fillStyle = t.ink;
    c.fillText(s.model, W / 2, chipY + chipH / 2 + 18);
    const oa = clamp01((f - outStart + 6) / 8);
    stream(chipY + chipH + 6, chipY + chipH + 80, oa, pink);
    // the output
    const oy = chipY + chipH + 90, oh = H - oy - 10;
    const age = f - outStart;
    if (out === "music") {
      const sx = 150, sy = oy + oh / 2;
      const amp = clamp01(age / 10) * (0.85 + 0.15 * pulse);
      // speaker
      c.save();
      c.translate(sx, sy);
      c.scale(1 + 0.06 * amp * Math.abs(Math.sin(f * 0.5)), 1 + 0.06 * amp * Math.abs(Math.sin(f * 0.5)));
      glow(c, t.accent, 16);
      c.fillStyle = t.accent;
      rrect(c, -62, -36, 34, 72, 6);
      c.fill();
      c.beginPath();
      c.moveTo(-30, -36);
      c.lineTo(22, -82);
      c.lineTo(22, 82);
      c.lineTo(-30, 36);
      c.closePath();
      c.fill();
      noGlow(c);
      c.restore();
      // sound rings leaving the speaker
      for (let k = 0; k < 3; k++) {
        const ph = ((Math.max(0, age) / 16 + k / 3) % 1);
        c.strokeStyle = rgba(t.accent, (1 - ph) * amp);
        c.lineWidth = 6;
        c.beginPath();
        c.arc(sx + 30, sy, 50 + ph * 120, -0.65, 0.65);
        c.stroke();
      }
      // the sound wave, drawn left to right as the track comes out
      const x0 = 320, x1 = W - 30;
      const rev = ease(age / 26);
      for (let x = x0, i = 0; x < x0 + (x1 - x0) * rev; x += 16, i++) {
        const h = (16 + 120 * Math.abs(Math.sin(i * 0.62 + f * 0.22) * Math.sin(i * 0.21 - f * 0.09))) * amp;
        c.fillStyle = mixHex(t.accent, pink, (x - x0) / (x1 - x0));
        rrect(c, x - 4, sy - h, 8, 2 * h, 4);
        c.fill();
      }
      // notes floating up out of it
      for (let n = 0; n < 14; n++) {
        const born = outStart + n * 6;
        const a = f - born;
        if (a < 0 || a > 50) continue;
        const x = sx + 60 + a * 6 + (n % 3) * 30;
        const y = sy - 30 - a * 5.5 + Math.sin(a * 0.25 + n) * 12;
        c.globalAlpha = Math.min(1, a / 6) * (1 - a / 50);
        glow(c, n % 2 ? pink : green, 10);
        drawNote(c, x, y, 1.1, n % 2 ? pink : green, n % 3 === 0);
        noGlow(c);
        c.globalAlpha = 1;
      }
    } else if (out === "image") {
      // a picture coming out of noise, cell by cell
      const side = Math.min(oh, 420), ix = (W - side) / 2, iy = oy + (oh - side) / 2, n = 18, cs = side / n;
      const r = rand(7);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const u = i / n, v = j / n;
          const sky = mixHex(t.accent2, pink, v * 1.3);
          const sun = Math.hypot(u - 0.68, v - 0.32) < 0.13;
          const hill = v > 0.62 + 0.1 * Math.sin(u * 6);
          const pic = hill ? mixHex(green, t.bg, v - 0.4) : sun ? "#ffd36b" : sky;
          const noise = mixHex(t.bg, t.muted, r());
          const p = clamp01((age - (i + j) * 0.6) / 10);
          c.fillStyle = mixHex(noise, pic, p);
          c.fillRect(ix + i * cs, iy + j * cs, cs + 0.5, cs + 0.5);
        }
      c.strokeStyle = t.accent;
      c.lineWidth = 4;
      c.strokeRect(ix, iy, side, side);
    } else {
      // code lines typed out
      const code = (s.code ?? "def add(a, b):\n    return a + b").split("\n").slice(0, 6);
      const total = code.join("\n").length;
      let k = Math.floor(clamp01(age / 30) * total);
      c.fillStyle = rgba(t.ink, 0.06);
      rrect(c, 60, oy, W - 120, oh, 20);
      c.fill();
      c.font = fontOf(t, 36, 500, t.mono);
      c.textAlign = "left";
      c.fillStyle = t.ink;
      code.forEach((ln, i) => {
        const part = ln.slice(0, Math.max(0, k));
        k -= ln.length + 1;
        c.fillText(part, 90, oy + 60 + i * 50);
      });
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={outStart + 10}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ repainting part of a canvas, then reworking part of a song (in-painting)
const landscape = (c: CanvasRenderingContext2D, t: Theme, x: number, y: number, w: number, h: number, alt: boolean) => {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, alt ? "#ff8a5c" : "#1d3a8a");
  g.addColorStop(0.65, alt ? "#ff5f9e" : "#5b7fd6");
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  glow(c, alt ? "#ffe08a" : "#fff3b0", 24);
  dot(c, x + w * 0.74, y + h * 0.3, alt ? 58 : 40, alt ? "#ffe08a" : "#fff3b0");
  noGlow(c);
  if (alt) {
    c.strokeStyle = rgba("#ffe08a", 0.8);
    c.lineWidth = 5;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      c.beginPath();
      c.moveTo(x + w * 0.74 + Math.cos(a) * 70, y + h * 0.3 + Math.sin(a) * 70);
      c.lineTo(x + w * 0.74 + Math.cos(a) * 92, y + h * 0.3 + Math.sin(a) * 92);
      c.stroke();
    }
  }
  const hill = (base: number, amp: number, fr: number, col: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x, y + h);
    for (let i = 0; i <= 40; i++) c.lineTo(x + (i / 40) * w, y + h * base - amp * h * Math.sin((i / 40) * Math.PI * fr + 0.6));
    c.lineTo(x + w, y + h);
    c.closePath();
    c.fill();
  };
  hill(0.68, 0.12, 2.2, "#2f8f6a");
  hill(0.84, 0.08, 3.1, "#1f6b4f");
};

export const RepaintScene: React.FC<{ s: Extract<SimScene, { type: "repaint" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const secs = (s.sections ?? ["intro", "verse", "chorus", "verse", "chorus", "outro"]).slice(0, 6);
  const focus = Math.min(Math.max(0, s.focus ?? 3), secs.length - 1);
  const p0 = 4, p1 = Math.max(p0 + 24, dur * 0.45);
  const q0 = p1 + 6, q1 = Math.max(q0 + 24, dur * 0.85);
  const pp = clamp01((f - p0) / (p1 - p0));
  const qp = clamp01((f - q0) / (q1 - q0));
  const pink = palette(t)[2];
  const draw = (c: CanvasRenderingContext2D) => {
    c.textAlign = "center";
    c.font = fontOf(t, 38, 800);
    c.fillStyle = t.ink;
    c.fillText(s.topLabel ?? "Painting: repaint one part", W / 2, 44);
    // the painting
    const cw = 640, ch = 330, cx = (W - cw) / 2, cy = 74;
    landscape(c, t, cx, cy, cw, ch, false);
    const rx = cx + cw * 0.5, ry = cy + ch * 0.06, rw = cw * 0.46, rh = ch * 0.56;
    const rows = 5, rowH = rh / rows;
    const pos = pp * rows, k = Math.floor(pos), fr = pos - k;
    c.save();
    c.beginPath();
    for (let i = 0; i < Math.min(k, rows); i++) c.rect(rx, ry + i * rowH, rw, rowH + 1);
    let bxp = rx, byp = ry;
    if (k < rows) {
      const ltr = k % 2 === 0;
      const wPart = rw * fr;
      c.rect(ltr ? rx : rx + rw - wPart, ry + k * rowH, wPart, rowH + 1);
      bxp = ltr ? rx + wPart : rx + rw - wPart;
      byp = ry + (k + 0.5) * rowH;
    }
    c.clip();
    landscape(c, t, cx, cy, cw, ch, true);
    c.restore();
    c.strokeStyle = rgba(t.ink, 0.9 * (1 - clamp01((f - p1) / 10)));
    c.lineWidth = 3;
    c.setLineDash([14, 10]);
    c.strokeRect(rx, ry, rw, rh);
    c.setLineDash([]);
    glow(c, t.accent, 14);
    c.strokeStyle = t.accent;
    c.lineWidth = 8;
    c.strokeRect(cx - 4, cy - 4, cw + 8, ch + 8);
    noGlow(c);
    if (pp > 0 && pp < 1) {
      // the brush
      c.strokeStyle = "#c9a27a";
      c.lineWidth = 12;
      c.beginPath();
      c.moveTo(bxp + 18, byp - 18);
      c.lineTo(bxp + 90, byp - 90);
      c.stroke();
      c.fillStyle = "#cfd6e0";
      c.fillRect(bxp + 6, byp - 30, 22, 22);
      glow(c, pink, 12);
      dot(c, bxp, byp, 16, "#ff8a5c");
      noGlow(c);
    }
    c.font = fontOf(t, 30, 600);
    c.fillStyle = t.muted;
    c.globalAlpha = easeOut((f - p1) / 10);
    c.fillText(s.topNote ?? "The rest of the canvas is untouched", W / 2, cy + ch + 52);
    c.globalAlpha = 1;
    // the song
    const sy = 530;
    c.globalAlpha = easeOut((f - q0 + 8) / 10);
    c.font = fontOf(t, 38, 800);
    c.fillStyle = t.ink;
    c.fillText(s.bottomLabel ?? "Song: rework one part", W / 2, sy);
    const gap = 10, bw = (W - 40 - gap * (secs.length - 1)) / secs.length, top = sy + 30, bh = 170;
    secs.forEach((name, i) => {
      const x = 20 + i * (bw + gap);
      const isF = i === focus;
      c.fillStyle = rgba(isF ? pink : t.accent, 0.1);
      rrect(c, x, top, bw, bh, 14);
      c.fill();
      const sweep = isF ? x + bw * qp : -1;
      for (let b = 0; b < 9; b++) {
        const bx2 = x + 10 + (b + 0.5) * ((bw - 20) / 9);
        const fresh = isF && bx2 < sweep;
        const hh = fresh ? 18 + 60 * Math.abs(Math.sin(b * 1.7 + 0.5)) : 14 + 52 * Math.abs(Math.sin(b * 0.9 + i * 1.3));
        c.fillStyle = fresh ? pink : t.accent;
        c.fillRect(bx2 - 3, top + bh / 2 - hh * (0.9 + 0.1 * pulse), 6, 2 * hh * (0.9 + 0.1 * pulse));
      }
      if (isF) {
        glow(c, pink, 12);
        c.strokeStyle = pink;
        c.lineWidth = 4;
        c.setLineDash(qp < 1 ? [12, 8] : []);
        rrect(c, x, top, bw, bh, 14);
        c.stroke();
        c.setLineDash([]);
        noGlow(c);
        if (qp > 0 && qp < 1) {
          c.fillStyle = "#ff8a5c";
          c.fillRect(sweep - 3, top - 10, 6, bh + 20);
        }
      }
      c.font = fontOf(t, 26, 700, t.mono);
      c.fillStyle = isF ? pink : t.muted;
      c.fillText(isF && qp >= 1 ? "new" : name, x + bw / 2, top + bh + 40);
    });
    c.font = fontOf(t, 30, 600);
    c.fillStyle = t.muted;
    c.globalAlpha = easeOut((f - q1) / 10);
    c.fillText(s.bottomNote ?? "The rest of the song is unchanged", W / 2, top + bh + 100);
    c.globalAlpha = 1;
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={q1}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ logistic regression: 0/1 labels and the fitted S-curve of the probability
export const LogisticScene: React.FC<{ s: Extract<SimScene, { type: "logistic" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const sim = useMemo(() => {
    const r = rand(23);
    const pts = Array.from({ length: 26 }, (_, i) => {
      const x = 0.3 + (i / 25) * 9.4 + 0.3 * (r() - 0.5);
      return { x, y: r() < sig(1.3 * (x - 5)) ? 1 : 0 };
    });
    // fitted by gradient descent on the log loss, the way the model is trained
    let a = 0, b = 0;
    for (let it = 0; it < 4000; it++) {
      let ga = 0, gb = 0;
      pts.forEach((p) => {
        const e = sig(a * p.x + b) - p.y;
        ga += (e * p.x) / pts.length;
        gb += e / pts.length;
      });
      a -= 0.15 * ga;
      b -= 0.15 * gb;
    }
    return { pts, a, b };
  }, []);
  const lab = s.labels ?? ["spam", "not spam"];
  const m = { l: 140, r: 40, t: 90, b: 100 };
  const X = (x: number) => m.l + (x / 10) * (W - m.l - m.r);
  const Y = (p: number) => H - m.b - p * (H - m.t - m.b);
  const c0 = 16, c1 = Math.max(c0 + 20, dur * 0.42), pr0 = c1 + 4, pr1 = Math.max(pr0 + 20, dur * 0.92);
  const pos = 1 + 8 * ease((f - pr0) / (pr1 - pr0));
  const pOf = (x: number) => sig(sim.a * x + sim.b);
  const hot = palette(t)[2];
  const draw = (c: CanvasRenderingContext2D) => {
    c.strokeStyle = rgba(t.muted, 0.7);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(m.l, m.t - 20);
    c.lineTo(m.l, H - m.b);
    c.lineTo(W - m.r, H - m.b);
    c.stroke();
    c.font = fontOf(t, 30, 500, t.mono);
    c.fillStyle = t.muted;
    c.textAlign = "right";
    [0, 0.5, 1].forEach((v) => {
      c.fillText(String(v), m.l - 14, Y(v) + 10);
      c.strokeStyle = rgba(t.muted, v === 0.5 ? 0.35 : 0.15);
      c.setLineDash([10, 10]);
      c.beginPath();
      c.moveTo(m.l, Y(v));
      c.lineTo(W - m.r, Y(v));
      c.stroke();
      c.setLineDash([]);
    });
    c.textAlign = "center";
    c.fillStyle = t.ink;
    c.font = fontOf(t, 32, 600);
    c.fillText(s.xLabel ?? "Number of links in the email", (W + m.l) / 2, H - 30);
    c.save();
    c.translate(30, (H - m.b + m.t) / 2);
    c.rotate(-Math.PI / 2);
    c.fillText(s.yLabel ?? "Probability of spam", 0, 0);
    c.restore();
    // legend
    c.font = fontOf(t, 30, 700);
    c.textAlign = "left";
    dot(c, m.l + 20, 30, 11, hot);
    c.fillStyle = t.ink;
    c.fillText(`${lab[0]} (1)`, m.l + 42, 41);
    dot(c, m.l + 330, 30, 11, t.accent);
    c.fillText(`${lab[1]} (0)`, m.l + 352, 41);
    // the labelled examples drop onto 1 or 0
    sim.pts.forEach((p, i) => {
      const a = easeOut((f + 4 - i * 0.6) / 10);
      const yy = Y(0.5) + (Y(p.y) - Y(0.5)) * a;
      glow(c, p.y ? hot : t.accent, 8);
      dot(c, X(p.x), yy, 12 * Math.min(1, a + 0.3), rgba(p.y ? hot : t.accent, 0.9));
      noGlow(c);
    });
    // the fitted curve
    const cp = ease((f - c0) / (c1 - c0));
    if (cp > 0) {
      glow(c, t.ink, 16 + 6 * pulse);
      c.strokeStyle = t.ink;
      c.lineWidth = 7;
      c.beginPath();
      for (let i = 0; i <= 120 * cp; i++) {
        const x = (i / 120) * 10;
        if (i === 0) c.moveTo(X(x), Y(pOf(x)));
        else c.lineTo(X(x), Y(pOf(x)));
      }
      c.stroke();
      noGlow(c);
    }
    // reading one probability off the curve
    if (f > pr0) {
      const a = easeOut((f - pr0) / 8);
      const p = pOf(pos);
      c.globalAlpha = a;
      c.strokeStyle = rgba(t.accent2, 0.9);
      c.lineWidth = 3;
      c.setLineDash([8, 8]);
      c.beginPath();
      c.moveTo(X(pos), H - m.b);
      c.lineTo(X(pos), Y(p));
      c.lineTo(m.l, Y(p));
      c.stroke();
      c.setLineDash([]);
      glow(c, t.accent2, 18);
      dot(c, X(pos), Y(p), 15, t.accent2);
      noGlow(c);
      const txt = `${s.readout ?? "P(spam)"} = ${p.toFixed(2)}`;
      c.font = fontOf(t, 36, 800, t.mono);
      const tw = c.measureText(txt).width + 36;
      const lx = m.l + 30;
      const ly = Y(0.86);
      c.fillStyle = t.card;
      rrect(c, lx, ly, tw, 60, 14);
      c.fill();
      c.strokeStyle = t.accent2;
      rrect(c, lx, ly, tw, 60, 14);
      c.stroke();
      c.fillStyle = t.ink;
      c.textAlign = "left";
      c.fillText(txt, lx + 18, ly + 42);
      c.globalAlpha = 1;
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={c1}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ training on labelled examples: predictions move to the labels as the weights change and the log loss falls
export const LabelTrainScene: React.FC<{ s: Extract<SimScene, { type: "labeltrain" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const items = s.items.slice(0, 4);
  const clues = s.clues.slice(0, 3);
  const lab = s.labels ?? ["spam", "not spam"];
  const sim = useMemo(() => {
    let w = clues.map(() => 0), b = 0;
    const steps: { w: number[]; b: number; loss: number }[] = [];
    for (let it = 0; it <= 60; it++) {
      let loss = 0;
      const gw = w.map(() => 0);
      let gb = 0;
      items.forEach((e) => {
        const p = sig(e.x.reduce((a, v, i) => a + v * w[i], b));
        loss -= (e.label ? Math.log(p) : Math.log(1 - p)) / items.length;
        e.x.forEach((v, i) => (gw[i] += ((p - e.label) * v) / items.length));
        gb += (p - e.label) / items.length;
      });
      steps.push({ w: w.slice(), b, loss });
      w = w.map((wi, i) => wi - 0.35 * (gw[i] + 0.04 * wi));
      b -= 0.35 * gb;
    }
    return steps;
  }, [JSON.stringify(items), JSON.stringify(clues)]);
  const a0 = 14, a1 = Math.max(a0 + 30, dur * 0.85);
  const pos = ease((f - a0) / (a1 - a0)) * (sim.length - 1);
  const k = Math.floor(pos), fr = pos - k;
  const s0 = sim[k], s1 = sim[Math.min(k + 1, sim.length - 1)];
  const w = s0.w.map((v, i) => v + (s1.w[i] - v) * fr);
  const b = s0.b + (s1.b - s0.b) * fr;
  const loss = s0.loss + (s1.loss - s0.loss) * fr;
  const hot = palette(t)[2];
  const wMax = Math.max(1, ...sim[sim.length - 1].w.map(Math.abs));
  const draw = (c: CanvasRenderingContext2D) => {
    c.textAlign = "left";
    c.font = fontOf(t, 28, 700, t.mono);
    c.fillStyle = t.muted;
    c.fillText(s.itemsLabel ?? "Labelled emails", 24, 30);
    c.textAlign = "right";
    c.fillText(s.predLabel ?? "Model's P(spam)", W - 24, 30);
    const rowH = 92;
    items.forEach((e, i) => {
      const y = 50 + i * rowH;
      const a = easeOut((f + 6 - i * 3) / 10);
      c.globalAlpha = a;
      c.fillStyle = t.card;
      rrect(c, 16, y, W - 32, rowH - 14, 14);
      c.fill();
      c.textAlign = "left";
      c.font = fontOf(t, 32, 700);
      c.fillStyle = t.ink;
      c.fillText(e.text, 36, y + 50);
      const col = e.label ? hot : t.accent;
      c.fillStyle = rgba(col, 0.2);
      rrect(c, 390, y + 16, 170, 46, 23);
      c.fill();
      c.strokeStyle = col;
      c.lineWidth = 3;
      rrect(c, 390, y + 16, 170, 46, 23);
      c.stroke();
      c.textAlign = "center";
      c.font = fontOf(t, 26, 800);
      c.fillStyle = col;
      c.fillText(e.label ? lab[0] : lab[1], 475, y + 48);
      const p = sig(e.x.reduce((acc, v, j) => acc + v * w[j], b));
      const tx = 590, tw = 200;
      c.fillStyle = rgba(t.ink, 0.12);
      c.fillRect(tx, y + 30, tw, 18);
      c.fillStyle = mixHex(t.accent, hot, p);
      c.fillRect(tx, y + 30, tw * p, 18);
      c.fillStyle = col; // where the label says it should end up
      c.fillRect(tx + (e.label ? tw - 4 : 0), y + 20, 4, 38);
      c.textAlign = "right";
      c.font = fontOf(t, 30, 700, t.mono);
      c.fillStyle = t.ink;
      c.fillText(p.toFixed(2), W - 30, y + 50);
      c.globalAlpha = 1;
    });
    // the clue weights
    const wy = 50 + items.length * rowH + 24;
    c.textAlign = "left";
    c.font = fontOf(t, 28, 700, t.mono);
    c.fillStyle = t.muted;
    c.fillText(s.weightsLabel ?? "Weight of each clue", 24, wy);
    const mid = 600, span = 170;
    c.strokeStyle = rgba(t.ink, 0.4);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(mid, wy + 14);
    c.lineTo(mid, wy + 14 + clues.length * 62);
    c.stroke();
    clues.forEach((name, i) => {
      const y = wy + 20 + i * 62;
      c.textAlign = "left";
      c.font = fontOf(t, 30, 600);
      c.fillStyle = t.ink;
      c.fillText(name, 30, y + 34);
      const len = (w[i] / wMax) * span;
      const col = w[i] >= 0 ? hot : t.accent;
      glow(c, col, 8 + 4 * pulse);
      c.fillStyle = col;
      c.fillRect(len >= 0 ? mid : mid + len, y + 12, Math.abs(len), 30);
      noGlow(c);
      c.font = fontOf(t, 26, 700, t.mono);
      c.fillStyle = t.ink;
      c.textAlign = "right";
      c.fillText((w[i] >= 0 ? "+" : "") + w[i].toFixed(1), W - 30, y + 36);
    });
    // log loss falling
    const ly = wy + 30 + clues.length * 62 + 20;
    c.textAlign = "left";
    c.font = fontOf(t, 28, 700, t.mono);
    c.fillStyle = t.muted;
    c.fillText(s.lossLabel ?? "Log loss", 24, ly + 30);
    c.font = fontOf(t, 56, 800, t.mono);
    c.fillStyle = t.accent2;
    c.fillText(loss.toFixed(2), 24, ly + 96);
    const gx = 260, gw2 = W - gx - 30, gh = 110, l0 = sim[0].loss;
    c.strokeStyle = rgba(t.muted, 0.5);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(gx, ly + 4);
    c.lineTo(gx, ly + gh + 4);
    c.lineTo(gx + gw2, ly + gh + 4);
    c.stroke();
    glow(c, t.accent2, 12);
    c.strokeStyle = t.accent2;
    c.lineWidth = 6;
    c.beginPath();
    for (let i = 0; i <= Math.min(pos, sim.length - 1); i += 0.5) {
      const j = Math.min(Math.floor(i), sim.length - 1);
      const xx = gx + (i / (sim.length - 1)) * gw2, yy = ly + 4 + gh - (sim[j].loss / l0) * gh;
      if (i === 0) c.moveTo(xx, yy);
      else c.lineTo(xx, yy);
    }
    c.stroke();
    noGlow(c);
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={a1 * 0.7}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// a music-like sound wave: a dense carrier under a slowly changing loudness, the same function everywhere so a filled gap can join it exactly
const musicEnv = (u: number) => 0.35 + 0.3 * Math.abs(Math.sin(u * 7.3 + 0.4)) + 0.25 * Math.abs(Math.sin(u * 19.1 + 1.2)) * Math.abs(Math.sin(u * 3.1));
const drawWave = (c: CanvasRenderingContext2D, x0: number, x1: number, y: number, amp: number, from: number, to: number, col: string | ((u: number) => string), f: number) => {
  for (let x = Math.max(x0, from); x <= Math.min(x1, to); x += 5) {
    const u = (x - x0) / (x1 - x0);
    const h = amp * musicEnv(u) * (0.55 + 0.45 * Math.abs(Math.sin(x * 0.37 + f * 0.05)));
    c.fillStyle = typeof col === "string" ? col : col(u);
    c.fillRect(x - 1.5, y - h, 3, 2 * h);
  }
};

// ================================================================ in-painting: a missing part of a track is generated to fit the music on both sides
export const InfillScene: React.FC<{ s: Extract<SimScene, { type: "infill" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const pink = palette(t)[2], green = palette(t)[3];
  const x0 = 30, x1 = W - 30, gx0 = W * 0.4, gx1 = W * 0.66, wy = 330, amp = 150;
  const show = ease(f / 14);
  const look = easeOut((f - 12) / 12);
  const g0 = Math.max(26, dur * 0.3), g1 = Math.max(g0 + 24, dur * 0.78);
  const fill = ease((f - g0) / (g1 - g0));
  const done = easeOut((f - g1) / 10);
  const draw = (c: CanvasRenderingContext2D) => {
    c.textAlign = "center";
    c.font = fontOf(t, 38, 800);
    c.fillStyle = t.ink;
    c.fillText(s.label ?? "A track with a missing part", W / 2, 50);
    // the music either side of the gap
    const reach = x0 + (x1 - x0) * show;
    drawWave(c, x0, x1, wy, amp, x0, Math.min(reach, gx0), t.accent, f);
    drawWave(c, x0, x1, wy, amp, gx1, reach, t.accent, f);
    // the gap
    c.strokeStyle = rgba(fill < 1 ? t.ink : pink, 0.8 * (1 - done) + 0.2);
    c.lineWidth = 3;
    c.setLineDash([14, 10]);
    rrect(c, gx0 + 4, wy - amp - 30, gx1 - gx0 - 8, 2 * amp + 60, 16);
    c.stroke();
    c.setLineDash([]);
    if (fill <= 0) {
      c.font = fontOf(t, 30, 700);
      c.fillStyle = t.muted;
      c.fillText("missing", (gx0 + gx1) / 2, wy + 10);
    }
    // the model listens to both sides
    c.globalAlpha = look * (1 - done);
    c.strokeStyle = green;
    c.lineWidth = 5;
    const arrow = (fromX: number, toX: number) => {
      const yA = wy - amp - 60;
      c.beginPath();
      c.moveTo(fromX, yA + 20);
      c.quadraticCurveTo((fromX + toX) / 2, yA - 50, toX, yA + 10);
      c.stroke();
      const dir = Math.sign(toX - fromX);
      c.beginPath();
      c.moveTo(toX, yA + 10);
      c.lineTo(toX - 22 * dir, yA - 2);
      c.moveTo(toX, yA + 10);
      c.lineTo(toX - 16 * dir, yA + 30);
      c.stroke();
    };
    arrow(gx0 - 200, gx0 + 30);
    arrow(gx1 + 200, gx1 - 30);
    c.globalAlpha = 1;
    // the new part, generated left to right; it meets the music on both sides
    const fx = gx0 + (gx1 - gx0) * fill;
    glow(c, pink, 10 + 6 * pulse);
    drawWave(c, x0, x1, wy, amp, gx0, fx, pink, f);
    noGlow(c);
    if (fill > 0 && fill < 1) {
      c.fillStyle = t.ink;
      c.fillRect(fx - 2, wy - amp - 20, 4, 2 * amp + 40);
    }
    [gx0, gx1].forEach((jx, i) => {
      const a = easeOut((f - g0 - (i ? g1 - g0 : 6)) / 8);
      if (a <= 0) return;
      glow(c, green, 14);
      c.strokeStyle = green;
      c.lineWidth = 5;
      c.beginPath();
      c.arc(jx, wy + amp + 70, 26 * a, 0, Math.PI * 2);
      c.stroke();
      c.font = fontOf(t, 30, 800);
      c.fillStyle = green;
      c.fillText("✓", jx, wy + amp + 81);
      noGlow(c);
    });
    // labels under the track
    c.font = fontOf(t, 30, 700);
    c.globalAlpha = look;
    c.fillStyle = t.accent;
    c.fillText(s.before ?? "music before", (x0 + gx0) / 2, wy + amp + 82);
    c.fillText(s.after ?? "music after", (gx1 + x1) / 2, wy + amp + 82);
    c.globalAlpha = easeOut((f - g0) / 10);
    c.fillStyle = pink;
    c.fillText(s.made ?? "generated to fit", (gx0 + gx1) / 2, wy - amp - 70 + 0 * done);
    c.globalAlpha = done;
    c.font = fontOf(t, 32, 600);
    c.fillStyle = t.muted;
    c.fillText(s.note ?? "The new part joins the music on both sides", W / 2, wy + amp + 170);
    c.globalAlpha = 1;
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={g1}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ an inaudible watermark: hidden in the sound, found by a checking tool, not by the ear
export const WatermarkScene: React.FC<{ s: Extract<SimScene, { type: "watermark" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const pink = palette(t)[2], green = palette(t)[3];
  const x0 = 40, x1 = W - 40, wy = 270, amp = 130;
  const s0 = Math.max(18, dur * 0.22), s1 = Math.max(s0 + 30, dur * 0.8);
  const sweep = ease((f - s0) / (s1 - s0));
  const lx = x0 + 70 + (x1 - x0 - 250) * sweep;
  const found = easeOut((f - s1) / 10);
  // the hidden mark: a fixed pattern of short ticks spread through the whole track
  const ticks = useMemo(() => {
    const r = rand(77);
    return Array.from({ length: 70 }, (_, i) => ({ x: x0 + ((i + 0.5) / 70) * (x1 - x0), y: wy + (r() - 0.5) * amp * 1.4, up: r() > 0.5 }));
  }, []);
  const draw = (c: CanvasRenderingContext2D) => {
    c.textAlign = "center";
    c.font = fontOf(t, 36, 800);
    c.fillStyle = t.ink;
    c.fillText(s.label ?? "A track made with Lyria 4", W / 2, 50);
    drawWave(c, x0, x1, wy, amp, x0, x0 + (x1 - x0) * ease(f / 14), t.accent, f);
    const tick = (a: number) => {
      ticks.forEach((k) => {
        c.strokeStyle = rgba(pink, a);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(k.x - 7, k.y + (k.up ? 7 : -7));
        c.lineTo(k.x + 7, k.y + (k.up ? -7 : 7));
        c.stroke();
      });
    };
    // to the ear (and to the eye, here) the mark is not there; under the checker's lens it shows
    if (f > s0 - 4 && f < s1 + 6) {
      c.save();
      c.beginPath();
      c.arc(lx, wy, 105, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = rgba(t.bg, 0.75);
      c.fillRect(lx - 110, wy - 110, 220, 220);
      glow(c, pink, 10);
      tick(1);
      noGlow(c);
      c.restore();
      glow(c, green, 16 + 6 * pulse);
      c.strokeStyle = green;
      c.lineWidth = 8;
      c.beginPath();
      c.arc(lx, wy, 105, 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 16;
      c.beginPath();
      c.moveTo(lx + 76, wy + 76);
      c.lineTo(lx + 140, wy + 140);
      c.stroke();
      noGlow(c);
    }
    if (found > 0) {
      glow(c, pink, 8);
      tick(0.9 * found);
      noGlow(c);
    }
    // two readers of the same track
    const py = 500, pw = (W - 60) / 2;
    const panel = (x: number, title: string, body: string, col: string, a: number, icon: (cx: number, cy: number) => void) => {
      c.globalAlpha = a;
      c.fillStyle = rgba(col, 0.1);
      rrect(c, x, py, pw, 300, 20);
      c.fill();
      c.strokeStyle = col;
      c.lineWidth = 3;
      rrect(c, x, py, pw, 300, 20);
      c.stroke();
      icon(x + pw / 2, py + 90);
      c.textAlign = "center";
      c.font = fontOf(t, 32, 800);
      c.fillStyle = col;
      c.fillText(title, x + pw / 2, py + 200);
      c.font = fontOf(t, 30, 600);
      c.fillStyle = t.ink;
      c.fillText(body, x + pw / 2, py + 250);
      c.globalAlpha = 1;
    };
    panel(20, s.earTitle ?? "You listen", s.earText ?? "You hear only music", t.accent, easeOut((f - 8) / 10), (cx, cy) => {
      c.strokeStyle = t.accent;
      c.lineWidth = 9;
      c.beginPath();
      c.arc(cx, cy + 10, 62, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
      c.fillStyle = t.accent;
      rrect(c, cx - 78, cy + 6, 30, 56, 10);
      c.fill();
      rrect(c, cx + 48, cy + 6, 30, 56, 10);
      c.fill();
    });
    panel(40 + pw, s.toolTitle ?? "Google's checker", found > 0.5 ? (s.toolText ?? "SynthID found ✓") : "Checking...", green, easeOut((f - s0) / 10), (cx, cy) => {
      c.strokeStyle = green;
      c.lineWidth = 8;
      c.beginPath();
      c.arc(cx - 8, cy, 44, 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 14;
      c.beginPath();
      c.moveTo(cx + 24, cy + 32);
      c.lineTo(cx + 60, cy + 68);
      c.stroke();
    });
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={s1}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ a threshold: each item's probability on a 0-1 line; the cutoff slides in and everything above it is flagged
export const ThresholdScene: React.FC<{ s: Extract<SimScene, { type: "threshold" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 860 : 960;
  const items = s.items.slice(0, 5);
  const cut = s.cutoff ?? 0.5;
  const hot = palette(t)[2];
  const ax0 = 70, ax1 = W - 50, axY = H - 120;
  const X = (p: number) => ax0 + p * (ax1 - ax0);
  const rowH = 118, top = 60;
  const c0 = Math.max(24, dur * 0.4), c1 = Math.max(c0 + 16, dur * 0.6);
  const cx = X(cut) + (1 - ease((f - c0) / (c1 - c0))) * (W - X(cut) + 40);
  const draw = (c: CanvasRenderingContext2D) => {
    // the 0 to 1 probability line
    c.strokeStyle = rgba(t.ink, 0.6);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(ax0, axY);
    c.lineTo(ax1, axY);
    c.stroke();
    c.font = fontOf(t, 30, 600, t.mono);
    c.fillStyle = t.muted;
    c.textAlign = "center";
    [0, 0.5, 1].forEach((v) => {
      c.fillRect(X(v) - 1.5, axY - 10, 3, 20);
      c.fillText(String(v), X(v), axY + 46);
    });
    c.font = fontOf(t, 30, 700);
    c.fillStyle = t.ink;
    c.fillText(s.axisLabel ?? "Probability it breaks a rule", W / 2, axY + 92);
    // the cutoff
    if (f > c0 - 2) {
      glow(c, t.accent2, 16);
      c.strokeStyle = t.accent2;
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(cx, top - 20);
      c.lineTo(cx, axY + 14);
      c.stroke();
      noGlow(c);
      c.font = fontOf(t, 30, 800);
      c.fillStyle = t.accent2;
      c.textAlign = "center";
      c.fillText(`${s.cutLabel ?? "Threshold"} ${cut}`, Math.min(cx, W - 120), top - 30);
    }
    // each item slides to its probability
    items.forEach((it, i) => {
      const a = ease((f - 2 - i * 4) / 16);
      const y = top + i * rowH;
      const x = ax0 + (X(it.p) - ax0) * a;
      const over = it.p > cut && f > c1 - 2;
      const col = over ? hot : t.accent;
      c.strokeStyle = rgba(col, 0.35);
      c.setLineDash([6, 8]);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, y + 60);
      c.lineTo(x, axY);
      c.stroke();
      c.setLineDash([]);
      glow(c, col, over ? 14 + 8 * pulse : 6);
      dot(c, x, y + 30, 14, col);
      noGlow(c);
      c.font = fontOf(t, 30, 700);
      const label = `${it.text}  ${it.p.toFixed(2)}`;
      const tw = c.measureText(label).width + 30;
      const lx = Math.min(W - tw - 10, Math.max(10, x - tw / 2));
      c.globalAlpha = Math.min(1, a * 1.5);
      c.fillStyle = over ? mixHex(t.bg, hot, 0.25) : mixHex(t.bg, t.accent, 0.12);
      rrect(c, lx, y + 52, tw, 50, 12);
      c.fill();
      c.strokeStyle = col;
      c.lineWidth = 2;
      rrect(c, lx, y + 52, tw, 50, 12);
      c.stroke();
      c.fillStyle = t.ink;
      c.textAlign = "left";
      c.fillText(label, lx + 15, y + 87);
      if (over) {  // the tag sits beside the dot, clear of the label
        c.font = fontOf(t, 26, 800);
        c.fillStyle = hot;
        const right = x + 26 + 110 < W;
        c.textAlign = right ? "left" : "right";
        c.fillText(s.flagLabel ?? "Flagged", right ? x + 26 : x - 26, y + 39);
      }
      c.globalAlpha = 1;
    });
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={c1}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ a tile grid for a count or a share (owner, 2026-12-22, from a reference short's "1 tile = $1M"):
// the tiles appear row by row, then the counted ones light up one after another while a counter climbs, then the legend says what one tile is
export const GridScene: React.FC<{ s: Extract<SimScene, { type: "grid" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const H = s.caption ? 880 : 980;
  const total = Math.max(10, Math.min(400, Math.round(s.total)));
  const part = Math.max(0, Math.min(total, Math.round(s.part)));
  const cols = total <= 100 ? 10 : 20;
  const rows = Math.ceil(total / cols);
  const gap = cols === 10 ? 10 : 6;
  const gridTop = 170;
  const size = Math.min((W - 80 - gap * (cols - 1)) / cols, (H - gridTop - 190 - gap * (rows - 1)) / rows);
  const gw = cols * size + (cols - 1) * gap;
  const x0 = (W - gw) / 2;
  const hot = palette(t)[2];
  const a0 = 2, a1 = Math.max(a0 + 14, dur * 0.22);           // tiles appear
  const l0 = a1 + 4, l1 = Math.max(l0 + 16, dur * 0.62);       // counted tiles light up
  const lit = part === 0 ? 0 : Math.round(part * ease((f - l0) / (l1 - l0)));
  const draw = (c: CanvasRenderingContext2D) => {
    // the big number, counting up with the lit tiles
    const shown = f < l0 ? "" : lit >= part ? s.display : `${lit}`;
    c.textAlign = "center";
    c.font = fontOf(t, 96, 800);
    glow(c, hot, 18 + 8 * pulse);
    c.fillStyle = hot;
    if (shown) c.fillText(shown, W / 2, 104);
    noGlow(c);
    for (let i = 0; i < total; i++) {
      const r = Math.floor(i / cols), k = i % cols;
      const a = ease((f - a0 - r * ((a1 - a0) / rows)) / 8);
      if (a <= 0) continue;
      const x = x0 + k * (size + gap), y = gridTop + r * (size + gap);
      const on = i < lit;
      const sc = 0.6 + 0.4 * a;
      const w = size * sc, o = (size - w) / 2;
      c.globalAlpha = a;
      if (on) glow(c, hot, 10);
      c.fillStyle = on ? hot : mixHex(t.bg, t.accent, 0.22);
      rrect(c, x + o, y + o, w, w, Math.min(8, w * 0.18));
      c.fill();
      noGlow(c);
      c.globalAlpha = 1;
    }
    // legend
    const la = ease((f - l1 + 4) / 14);
    if (la > 0) {
      const ly = gridTop + rows * (size + gap) + 60;
      c.globalAlpha = la;
      c.font = fontOf(t, 34, 700);
      c.textAlign = "left";
      const items: [string, string][] = [[hot, s.partLabel]];
      if (s.restLabel) items.push([mixHex(t.bg, t.accent, 0.22), s.restLabel]);
      items.forEach(([col, txt], j) => {
        const y = ly + j * 52;
        c.fillStyle = col;
        rrect(c, 60, y - 26, 30, 30, 6);
        c.fill();
        c.fillStyle = t.ink;
        c.fillText(txt, 108, y);
      });
      if (s.tile) {
        c.font = fontOf(t, 30, 600, t.mono);
        c.fillStyle = t.muted;
        c.fillText(s.tile, 60, ly + items.length * 52 + 6);
      }
      c.globalAlpha = 1;
    }
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={l1}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

// ================================================================ a spectrogram computed from a sound: a window slides along the wave and paints
// one column per step (a real short-time Fourier transform of a synthetic voice-like sound: a gliding pitch with its harmonics)
const SPEC = (() => {
  const sr = 8000, n = Math.round(sr * 1.3), win = 256, hop = 96, bins = 96;
  const wave: number[] = [];
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const tt = i / sr;
    const f0 = 150 + 90 * Math.sin(tt * 3.2) + 40 * tt;                       // a pitch that rises and falls
    ph += (2 * Math.PI * f0) / sr;
    const syl = Math.max(0, Math.sin(Math.PI * ((tt * 2.4) % 1))) ** 0.6;     // three syllables
    let v = 0;
    for (let h = 1; h <= 14; h++) {
      const fh = f0 * h;
      const formant = Math.exp(-(((fh - 600) / 300) ** 2)) + 0.7 * Math.exp(-(((fh - 1700) / 400) ** 2)) + 0.35 * Math.exp(-(((fh - 2800) / 500) ** 2));
      v += (formant + 0.04) * Math.sin(ph * h);
    }
    wave.push(v * syl);
  }
  const peak = Math.max(...wave.map(Math.abs));
  const cols: number[][] = [];
  for (let s0 = 0; s0 + win <= n; s0 += hop) {
    const col: number[] = [];
    for (let b = 0; b < bins; b++) {
      const fb = ((b + 0.5) / bins) * 4000;
      let re = 0, im = 0;
      for (let k = 0; k < win; k++) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (win - 1));
        const a = (2 * Math.PI * fb * k) / sr;
        re += wave[s0 + k] * w * Math.cos(a);
        im -= wave[s0 + k] * w * Math.sin(a);
      }
      col.push(Math.log10(1e-3 + Math.hypot(re, im)));
    }
    cols.push(col);
  }
  const all = cols.flat();
  const hi = Math.max(...all), lo = hi - 2.6;
  return { wave: wave.map((v) => v / peak), cols: cols.map((c) => c.map((v) => clamp01((v - lo) / (hi - lo)))), bins, sr };
})();

export const SpectroScene: React.FC<{ s: Extract<SimScene, { type: "spectro" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const H = s.caption ? 880 : 980;
  const hot = palette(t)[2];
  const L = 120, R = W - 40;
  const wTop = 60, wH = 170;
  const gTop = wTop + wH + 90, gH = H - gTop - 150;
  const { wave, cols, bins } = SPEC;
  const a0 = 2, a1 = Math.max(a0 + 12, dur * 0.18);   // the wave draws in
  const p0 = a1 + 2, p1 = Math.max(p0 + 30, dur * (s.mel ? 0.55 : 0.72)); // the window sweeps and paints
  const m0 = p1 + 6, m1 = Math.max(m0 + 18, dur * 0.82); // mel: the pitch axis is re-spaced
  const done = cols.length * clamp01((f - p0) / (p1 - p0));
  const mel = s.mel ? ease((f - m0) / (m1 - m0)) : 0;
  const lut = useMemo(() => Array.from({ length: 33 }, (_, i) => {
    const v = i / 32;
    return v < 0.5 ? mixHex(t.bg, t.accent, v * 2) : mixHex(t.accent, v < 0.85 ? hot : "#fff6d0", (v - 0.5) / (v < 0.85 ? 0.35 : 0.5));
  }), [t]);
  const melOf = (hz: number) => 2595 * Math.log10(1 + hz / 700);
  const yOf = (frac: number) => {   // frac = frequency / 4 kHz; linear on the way in, mel once re-spaced
    const lin = frac, m = melOf(frac * 4000) / melOf(4000);
    return gTop + gH * (1 - (lin + (m - lin) * mel));
  };
  const draw = (c: CanvasRenderingContext2D) => {
    // the sound wave
    const wa = ease((f - a0) / (a1 - a0));
    c.strokeStyle = t.accent;
    c.lineWidth = 2;
    glow(c, t.accent, 6);
    c.beginPath();
    const shown = Math.floor(wave.length * wa);
    for (let i = 0; i < shown; i += 3) {
      const x = L + ((R - L) * i) / wave.length, y = wTop + wH / 2 - wave[i] * (wH / 2 - 8);
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
    noGlow(c);
    c.font = fontOf(t, 30, 700);
    c.fillStyle = t.ink;
    c.textAlign = "left";
    c.fillText(s.inputLabel ?? "Sound wave: air pressure over time", L, wTop - 18);
    // the sliding window
    if (f >= p0 && done < cols.length) {
      const x = L + ((R - L) * done) / cols.length;
      c.strokeStyle = t.accent2;
      c.lineWidth = 3;
      rrect(c, x - 10, wTop - 4, 20, wH + 8, 6);
      c.stroke();
      c.setLineDash([6, 8]);
      c.beginPath();
      c.moveTo(x, wTop + wH + 6);
      c.lineTo(x, gTop - 6);
      c.stroke();
      c.setLineDash([]);
    }
    // the spectrogram, one column per window position
    const cw = (R - L) / cols.length;
    for (let k = 0; k < Math.floor(done); k++) {
      const col = cols[k];
      for (let b = 0; b < bins; b++) {
        const yA = yOf((b + 1) / bins), yB = yOf(b / bins);
        c.fillStyle = lut[Math.round(col[b] * 32)];
        c.fillRect(L + k * cw, yA, cw + 0.6, yB - yA + 0.6);
      }
    }
    c.strokeStyle = rgba(t.ink, 0.5);
    c.lineWidth = 2;
    c.strokeRect(L, gTop, R - L, gH);
    // axes, once painting has started
    const la = ease((f - p0 - 6) / 14);
    c.globalAlpha = la;
    c.font = fontOf(t, 30, 700);
    c.fillStyle = t.ink;
    c.textAlign = "center";
    c.fillText(`${s.xLabel ?? "time"} →`, (L + R) / 2, gTop + gH + 44);
    c.save();
    c.translate(L - 74, gTop + gH / 2);
    c.rotate(-Math.PI / 2);
    c.fillText(`${mel > 0.5 ? "Mel scale (pitch as heard)" : s.yLabel ?? "frequency (pitch)"} →`, 0, 0);
    c.restore();
    c.font = fontOf(t, 26, 600, t.mono);
    c.fillStyle = t.muted;
    c.textAlign = "right";
    [0, 1000, 2000, 3000, 4000].forEach((hz) => {
      const y = yOf(hz / 4000);
      c.fillText(hz === 0 ? "0" : `${hz / 1000}k`, L - 10, y + 9);
    });
    // what brightness means
    const by = gTop + gH + 74;
    for (let i = 0; i < 24; i++) {
      c.fillStyle = lut[Math.round((i / 23) * 32)];
      c.fillRect(L + 170 + i * 14, by, 14, 24);
    }
    c.font = fontOf(t, 26, 600);
    c.fillStyle = t.muted;
    c.textAlign = "left";
    c.fillText("quiet", L + 90, by + 21);
    c.fillText("loud: brightness", L + 170 + 24 * 14 + 14, by + 21);
    c.globalAlpha = 1;
  };
  return (
    <Frame caption={s.caption} f={f} captionAt={s.mel ? m1 : p1}>
      <Canvas h={H} draw={draw} />
    </Frame>
  );
};

export const SimView: React.FC<{ scene: SimScene; dur: number }> = ({ scene, dur }) => {
  switch (scene.type) {
    case "descent":
      return <DescentScene s={scene} dur={dur} />;
    case "kmeans":
      return <KMeansScene s={scene} dur={dur} />;
    case "galton":
      return <GaltonScene s={scene} dur={dur} />;
    case "fit":
      return <FitScene s={scene} dur={dur} />;
    case "boundary":
      return <BoundaryScene s={scene} dur={dur} />;
    case "intervals":
      return <IntervalsScene s={scene} dur={dur} />;
    case "scale":
      return <ScaleScene s={scene} dur={dur} />;
    case "embed":
      return <EmbedScene s={scene} dur={dur} />;
    case "sort":
      return <SortScene s={scene} dur={dur} />;
    case "panels":
      return <PanelsScene s={scene} dur={dur} />;
    case "codebuild":
      return <CodeBuildScene s={scene} dur={dur} />;
    case "reward":
      return <RewardScene s={scene} dur={dur} />;
    case "download":
      return <DownloadScene s={scene} dur={dur} />;
    case "hash":
      return <HashScene s={scene} dur={dur} />;
    case "generate":
      return <GenerateScene s={scene} dur={dur} />;
    case "repaint":
      return <RepaintScene s={scene} dur={dur} />;
    case "logistic":
      return <LogisticScene s={scene} dur={dur} />;
    case "labeltrain":
      return <LabelTrainScene s={scene} dur={dur} />;
    case "infill":
      return <InfillScene s={scene} dur={dur} />;
    case "watermark":
      return <WatermarkScene s={scene} dur={dur} />;
    case "threshold":
      return <ThresholdScene s={scene} dur={dur} />;
    case "grid":
      return <GridScene s={scene} dur={dur} />;
    case "spectro":
      return <SpectroScene s={scene} dur={dur} />;
  }
};

export const SIM_TYPES = new Set(["descent", "kmeans", "galton", "fit", "boundary", "intervals", "scale", "embed", "sort", "panels", "codebuild", "reward", "download", "hash", "generate", "repaint", "logistic", "labeltrain", "infill", "watermark", "threshold", "grid", "spectro"]);
