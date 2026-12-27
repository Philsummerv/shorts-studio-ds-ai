import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import katex from "katex";
import "katex/dist/katex.min.css";
import { headScale, themes } from "./themes";
import { BeatCtx, FromCtx, T, rand, useBeatPulse, useT, type Beat } from "./ctx";
import { SimView, type SimScene } from "./sims";
import { Scene2View, isScene2, type Scene2 } from "./scenes2";
import { Scene3View, isScene3, type Scene3 } from "./scenes3";
import { Scene4View, isScene4, type Scene45 } from "./scenes5";

// ---------- data ----------
export type Scene =
  | Scene2
  | Scene3
  | { type: "title"; kicker?: string; headline: string[] }
  | { type: "statement"; text: string; sub?: string }
  | { type: "equation"; latex: string; caption?: string; terms?: { latex: string; meaning: string }[] }
  | { type: "network"; layers: number[]; inputLabels?: string[]; outputLabel?: string; caption?: string }
  | {
      type: "plot";
      fn?: string;
      points?: number[][];
      line?: { m: number; b: number };
      xLabel?: string;
      yLabel?: string;
      caption?: string;
      xRange?: [number, number];
      yRange?: [number, number];
    }
  | { type: "bars"; items: { label: string; value: number }[]; highlight?: number; caption?: string; unit?: string }
  | { type: "code"; code: string; highlight?: number[]; caption?: string }
  | { type: "steps"; heading?: string; items: string[]; labels?: string[] }
  | { type: "compare"; left: { title: string; points: string[] }; right: { title: string; points: string[] } }
  | { type: "tokens"; tokens: string[]; weights?: number[]; focus?: number; caption?: string }
  | {
      type: "matrix";
      rows: (number | string)[][];
      rowLabels?: string[];
      colLabels?: string[];
      highlight?: [number, number][];
      caption?: string;
    }
  | { type: "capture"; image: string; url?: string; caption?: string }
  | { type: "cta"; lines: string[] }
  | SimScene;

export type Line = { id: string; text: string; audio?: string; from: number; durationInFrames: number; scene: Scene; define?: { term: string; meaning: string }; header?: string; kicker?: string };
export type ShortData = {
  id: string;
  kind: "academic" | "tool" | "business";
  title: string;
  theme?: string;
  fps?: number;
  durationInFrames: number;
  lines: Line[];
  // Original sound bed made by scripts/soundbed.py; quiet, and lower still while the voice speaks.
  music?: { src: string; bpm: number; offset?: number; speech?: number; gap?: number };
};

// ---------- helpers ----------
const useIn = (delay = 0, damping = 200) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - delay, fps, config: { damping } });
};

const Rise: React.FC<{ delay?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({
  delay = 0,
  children,
  style,
}) => {
  const p = useIn(delay);
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 36}px)`, ...style }}>{children}</div>;
};

const Head: React.FC<{ size?: number; children: React.ReactNode; color?: string; style?: React.CSSProperties }> = ({
  size = 92,
  children,
  color,
  style,
}) => {
  const t = useT();
  return (
    <div
      style={{
        fontFamily: t.head,
        fontWeight: t.headWeight,
        fontSize: size * headScale(t),
        lineHeight: 1.08,
        color: color ?? t.ink,
        letterSpacing: t.name === "blueprint" ? -1.5 : 0,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

const Caption: React.FC<{ children: React.ReactNode; delay?: number }> = ({ children, delay = 10 }) => {
  const t = useT();
  return (
    <Rise delay={delay} style={{ marginTop: 44 }}>
      <div style={{ fontFamily: t.body, fontSize: 44, lineHeight: 1.3, color: t.muted, textAlign: "center", fontWeight: 600 }}>
        {children}
      </div>
    </Rise>
  );
};

const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => {
  const t = useT();
  return (
    <div
      style={{
        background: t.card,
        border: `3px solid ${t.cardBorder}`,
        borderRadius: 28,
        padding: 44,
        boxSizing: "border-box",
        ...style,
      }}
    >
      {children}
    </div>
  );
};

const Tex: React.FC<{ latex: string; size: number; display?: boolean; color?: string }> = ({ latex, size, display, color }) => {
  const t = useT();
  const html = katex.renderToString(latex, { throwOnError: false, displayMode: !!display, output: "html" });
  return <span style={{ fontSize: size, color: color ?? t.ink }} dangerouslySetInnerHTML={{ __html: html }} />;
};

// Shrinks its content to fit a maximum width (long equations).
const Fit: React.FC<{ max: number; children: React.ReactNode }> = ({ max, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [handle] = useState(() => delayRender("fit"));
  const measure = () => {
    const w = ref.current?.scrollWidth ?? 0;
    if (w > 0) setScale(Math.min(1, max / w));
  };
  useLayoutEffect(measure);
  useEffect(() => {
    // The math fonts arrive after first layout and change the width, so measure again once they are in.
    Promise.all([document.fonts.load("20px KaTeX_Math"), document.fonts.load("20px KaTeX_Main"), document.fonts.ready])
      .catch(() => null)
      .then(() => {
        measure();
        continueRender(handle);
      });
  }, [handle]);
  return (
    <div style={{ width: max, height: ref.current ? ref.current.offsetHeight * scale : undefined, margin: "0 auto", overflow: "visible" }}>
      <div ref={ref} style={{ display: "inline-block", whiteSpace: "nowrap", transform: `scale(${scale})`, transformOrigin: "left center", marginLeft: ref.current ? (max - ref.current.scrollWidth * scale) / 2 : 0 }}>
        {children}
      </div>
    </div>
  );
};

// ---------- scenes ----------
const TitleScene: React.FC<{ s: Extract<Scene, { type: "title" }> }> = ({ s }) => {
  const t = useT();
  const longest = Math.max(...s.headline.map((h) => h.length));
  const size = Math.min(150, Math.max(84, 1900 / longest));
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      {s.kicker ? (
        <Rise>
          <div
            style={{
              fontFamily: t.mono,
              fontSize: 40,
              color: t.accent,
              letterSpacing: 4,
              textTransform: "uppercase",
              marginBottom: 36,
              fontWeight: 700,
            }}
          >
            {s.kicker}
          </div>
        </Rise>
      ) : null}
      {s.headline.map((h, i) => (
        <Rise key={i} delay={4 + i * 5}>
          <Head size={size} color={i === s.headline.length - 1 && s.headline.length > 1 ? t.accent : t.ink}>
            {h}
          </Head>
        </Rise>
      ))}
      <Rise delay={16}>
        <div style={{ width: 220, height: 10, background: t.accent2, borderRadius: 5, marginTop: 48, boxShadow: `0 0 24px ${t.accent2}` }} />
      </Rise>
    </div>
  );
};

const StatementScene: React.FC<{ s: Extract<Scene, { type: "statement" }> }> = ({ s }) => {
  const t = useT();
  const size = s.text.length > 70 ? 76 : s.text.length > 40 ? 92 : 112;
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      <Rise>
        <Head size={size}>{s.text}</Head>
      </Rise>
      {s.sub ? (
        <Rise delay={12}>
          <div style={{ fontFamily: t.body, fontSize: 50, lineHeight: 1.3, color: t.muted, marginTop: 44, fontWeight: 600 }}>
            {s.sub}
          </div>
        </Rise>
      ) : null}
    </div>
  );
};

const EquationScene: React.FC<{ s: Extract<Scene, { type: "equation" }> }> = ({ s }) => {
  const t = useT();
  const size = 96;
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      <Rise>
        <Card style={{ textAlign: "center", padding: "70px 30px", borderColor: t.accent }}>
          <Fit max={860}>
            <Tex latex={s.latex} size={size} />
          </Fit>
        </Card>
      </Rise>
      {s.terms?.map((term, i) => {
        // A short symbol (w, b, x) sits beside its meaning; a worded term such as "real spam flagged" goes above it,
        // because side by side the two collide (seen in the precision and recall short, 2026-12-18).
        const plain = term.latex.replace(/\\[a-zA-Z]+/g, "").replace(/[{}\s]/g, "");
        const wide = plain.length > 4;
        return (
          <Rise key={i} delay={14 + i * 9}>
            {wide ? (
              <div style={{ marginTop: 34, textAlign: "center" }}>
                <Fit max={860}>
                  <Tex latex={term.latex} size={54} color={t.accent} />
                </Fit>
                <div style={{ fontFamily: t.body, fontSize: 44, color: t.ink, fontWeight: 600, lineHeight: 1.25, marginTop: 6 }}>{term.meaning}</div>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 30, marginTop: 34 }}>
                <div style={{ minWidth: 170, flexShrink: 0, textAlign: "center" }}>
                  <Tex latex={term.latex} size={58} color={t.accent} />
                </div>
                <div style={{ flex: 1, minWidth: 0, fontFamily: t.body, fontSize: 46, color: t.ink, fontWeight: 600, lineHeight: 1.25 }}>{term.meaning}</div>
              </div>
            )}
          </Rise>
        );
      })}
      {s.caption ? <Caption>{s.caption}</Caption> : null}
    </div>
  );
};

const NetworkScene: React.FC<{ s: Extract<Scene, { type: "network" }> }> = ({ s }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = useBeatPulse();
  const W = 940;
  const H = 760;
  const layers = s.layers.map((n) => Math.max(1, Math.min(6, Math.round(n))));
  // owner 2026-12-26: labels were cut off at the edge of the picture; the font shrinks and the side margin grows to fit the longest label
  const longIn = Math.max(0, ...(s.inputLabels ?? []).map((x) => x.length)), longOut = (s.outputLabel ?? "").length;
  const fsIn = Math.max(22, Math.min(38, 250 / (longIn * 0.6 || 1))), fsOut = Math.max(22, Math.min(38, 250 / (longOut * 0.6 || 1)));
  const padX = longIn ? Math.max(190, 112 + longIn * 0.6 * fsIn) : 90;
  const padR = longOut ? Math.max(190, 112 + longOut * 0.6 * fsOut) : 90;
  const xs = layers.map((_, i) => (layers.length === 1 ? W / 2 : padX + (i * (W - padX - padR)) / (layers.length - 1)));
  const ys = (n: number) => Array.from({ length: n }, (_, k) => H / 2 + (k - (n - 1) / 2) * Math.min(120, (H - 80) / n));
  const r = 34;
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {layers.slice(0, -1).map((n, li) =>
          ys(n).map((y1, a) =>
            ys(layers[li + 1]).map((y2, b) => {
              const o = interpolate(f, [8 + li * 12, 20 + li * 12], [0, 0.55], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              return <line key={`${li}-${a}-${b}`} x1={xs[li]} y1={y1} x2={xs[li + 1]} y2={y2} stroke={t.muted} strokeWidth={3} opacity={o} />;
            }),
          ),
        )}
        {layers.map((n, li) =>
          ys(n).map((y, k) => {
            const p = spring({ frame: f - li * 12 - k * 2, fps: 30, config: { damping: 14 } });
            const last = li === layers.length - 1;
            return (
              <circle
                key={`${li}-${k}`}
                cx={xs[li]}
                cy={y}
                r={r * p}
                fill={last ? t.accent2 : li === 0 ? t.accent : t.bg}
                stroke={last ? t.accent2 : t.accent}
                strokeWidth={5}
                style={{ filter: `drop-shadow(0 0 ${10 + 14 * pulse}px ${last ? t.accent2 : t.accent})` }}
              />
            );
          }),
        )}
        {f > 30
          ? layers.slice(0, -1).flatMap((n, li) =>
              ys(n).flatMap((y1, a) =>
                ys(layers[li + 1]).map((y2, b) => {
                  // a signal travelling forward along this connection, layer by layer
                  const r = rand(li * 97 + a * 13 + b * 7 + 1);
                  if (r() > 0.55) return null;
                  const period = 34;
                  const u = ((f - 30 - li * 11 + r() * period) % period) / period;
                  if (u < 0 || u > 1) return null;
                  const x = xs[li] + (xs[li + 1] - xs[li]) * u;
                  const y = y1 + (y2 - y1) * u;
                  return <circle key={`p${li}-${a}-${b}`} cx={x} cy={y} r={7} fill="#ffffff" opacity={Math.sin(Math.PI * u)} style={{ filter: `drop-shadow(0 0 10px ${t.accent})` }} />;
                }),
              ),
            )
          : null}
        {s.inputLabels?.slice(0, layers[0]).map((lab, k) => (
          <text key={k} x={xs[0] - 56} y={ys(layers[0])[k] + 14} textAnchor="end" fill={t.ink} fontFamily={t.mono} fontSize={fsIn}>
            {lab}
          </text>
        ))}
        {s.outputLabel ? (
          <text x={xs[xs.length - 1] + 56} y={H / 2 + 14} fill={t.ink} fontFamily={t.mono} fontSize={fsOut}>
            {s.outputLabel}
          </text>
        ) : null}
      </svg>
      {s.caption ? <Caption delay={24}>{s.caption}</Caption> : null}
    </div>
  );
};

const FNS: Record<string, { f: (x: number) => number; x: [number, number]; y: [number, number] }> = {
  sigmoid: { f: (x) => 1 / (1 + Math.exp(-x)), x: [-6, 6], y: [0, 1] },
  relu: { f: (x) => Math.max(0, x), x: [-3, 3], y: [0, 3] },
  tanh: { f: Math.tanh, x: [-4, 4], y: [-1, 1] },
  step: { f: (x) => (x >= 0 ? 1 : 0), x: [-3, 3], y: [0, 1] },
  linear: { f: (x) => x, x: [-3, 3], y: [-3, 3] },
  quadratic: { f: (x) => x * x, x: [-3, 3], y: [0, 9] },
  // Two valleys: a shallow one on the right (a local minimum) and a deeper one on the left.
  twovalley: { f: (x) => x ** 4 / 4 - x * x + 0.3 * x + 1.5, x: [-2.3, 2.3], y: [0, 4] },
  normal: { f: (x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI), x: [-4, 4], y: [0, 0.45] },
  exp: { f: Math.exp, x: [-2, 3], y: [0, 20] },
  log: { f: Math.log, x: [0.05, 8], y: [-3, 2.2] },
  sin: { f: Math.sin, x: [-6.3, 6.3], y: [-1.2, 1.2] },
};

const PlotScene: React.FC<{ s: Extract<Scene, { type: "plot" }> }> = ({ s }) => {
  const t = useT();
  const f = useCurrentFrame();
  const W = 940;
  const H = 760;
  const m = { l: 90, r: 30, t: 30, b: 90 };
  const fn = s.fn ? FNS[s.fn] : undefined;
  const pts = s.points ?? [];
  const span = (vals: number[], fallback: [number, number]): [number, number] => {
    if (!vals.length) return fallback;
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo || 1) * 0.12;
    return [lo - pad, hi + pad];
  };
  const xr = s.xRange ?? fn?.x ?? span(pts.map((p) => p[0]), [0, 10]);
  const yr = s.yRange ?? fn?.y ?? span(pts.map((p) => p[1]), [0, 10]);
  const X = (x: number) => m.l + ((x - xr[0]) / (xr[1] - xr[0])) * (W - m.l - m.r);
  const Y = (y: number) => H - m.b - ((y - yr[0]) / (yr[1] - yr[0])) * (H - m.t - m.b);
  const clampY = (y: number) => Math.max(yr[0], Math.min(yr[1], y));
  const curve = (g: (x: number) => number) =>
    Array.from({ length: 121 }, (_, i) => {
      const x = xr[0] + (i / 120) * (xr[1] - xr[0]);
      return `${i ? "L" : "M"}${X(x).toFixed(1)},${Y(clampY(g(x))).toFixed(1)}`;
    }).join(" ");
  const draw = interpolate(f, [10, 45], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const zeroX = xr[0] <= 0 && xr[1] >= 0 ? X(0) : m.l;
  const zeroY = yr[0] <= 0 && yr[1] >= 0 ? Y(0) : H - m.b;
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <line x1={m.l} y1={zeroY} x2={W - m.r} y2={zeroY} stroke={t.muted} strokeWidth={4} />
        <line x1={zeroX} y1={m.t} x2={zeroX} y2={H - m.b} stroke={t.muted} strokeWidth={4} />
        {pts.map((p, i) => {
          const pop = spring({ frame: f - 4 - i * 2, fps: 30, config: { damping: 12 } });
          return <circle key={i} cx={X(p[0])} cy={Y(p[1])} r={13 * pop} fill={t.accent2} style={{ filter: `drop-shadow(0 0 8px ${t.accent2})` }} />;
        })}
        {fn ? (
          <path d={curve(fn.f)} fill="none" stroke={t.accent} strokeWidth={9} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={draw} style={{ filter: `drop-shadow(0 0 12px ${t.accent})` }} />
        ) : null}
        {s.line ? (
          <path
            d={curve((x) => s.line!.m * x + s.line!.b)}
            fill="none"
            stroke={t.accent}
            strokeWidth={9}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={draw}
            style={{ filter: `drop-shadow(0 0 12px ${t.accent})` }}
          />
        ) : null}
        {s.xLabel ? (
          <text x={(W + m.l) / 2} y={H - 22} textAnchor="middle" fill={t.ink} fontFamily={t.mono} fontSize={36}>
            {s.xLabel}
          </text>
        ) : null}
        {s.yLabel ? (
          <text x={32} y={(H - m.b) / 2} textAnchor="middle" fill={t.ink} fontFamily={t.mono} fontSize={36} transform={`rotate(-90 32 ${(H - m.b) / 2})`}>
            {s.yLabel}
          </text>
        ) : null}
      </svg>
      {s.caption ? <Caption delay={30}>{s.caption}</Caption> : null}
    </div>
  );
};

const BarsScene: React.FC<{ s: Extract<Scene, { type: "bars" }> }> = ({ s }) => {
  const t = useT();
  const f = useCurrentFrame();
  const items = s.items.slice(0, 7);
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1e-9);
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      {items.map((it, i) => {
        const p = spring({ frame: f - 6 - i * 5, fps: 30, config: { damping: 200 } });
        const hot = s.highlight === i;
        return (
          <div key={i} style={{ marginBottom: 30 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: t.mono, fontSize: 40, color: t.ink, marginBottom: 10 }}>
              <span>{it.label}</span>
              <span style={{ color: hot ? t.accent2 : t.muted, fontWeight: 700 }}>
                {it.value}
                {s.unit ?? ""}
              </span>
            </div>
            <div style={{ height: 46, background: t.card, borderRadius: 12, border: `2px solid ${t.cardBorder}`, overflow: "hidden" }}>
              <div style={{ width: `${(Math.abs(it.value) / max) * 100 * p}%`, height: "100%", background: hot ? t.accent2 : t.accent, boxShadow: `0 0 22px ${hot ? t.accent2 : t.accent}` }} />
            </div>
          </div>
        );
      })}
      {s.caption ? <Caption delay={30}>{s.caption}</Caption> : null}
    </div>
  );
};

const CodeScene: React.FC<{ s: Extract<Scene, { type: "code" }> }> = ({ s }) => {
  const t = useT();
  const lines = s.code.replace(/\t/g, "  ").split("\n").slice(0, 14);
  const longest = Math.max(...lines.map((l) => l.length), 10);
  const size = Math.min(46, Math.floor(840 / (longest * 0.6)));
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      <Rise>
        <Card style={{ padding: "36px 28px", background: t.name === "paper" ? "#172443" : "rgba(0,0,0,0.35)" }}>
          <div style={{ display: "flex", gap: 12, marginBottom: 26 }}>
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
              <div key={c} style={{ width: 22, height: 22, borderRadius: 11, background: c }} />
            ))}
          </div>
          {lines.map((l, i) => {
            const hot = s.highlight?.includes(i + 1);
            return (
              <div
                key={i}
                style={{
                  fontFamily: t.mono,
                  fontSize: size,
                  lineHeight: 1.5,
                  whiteSpace: "pre",
                  color: hot ? "#ffffff" : "#c9d6ea",
                  background: hot ? "rgba(255,200,87,0.22)" : "transparent",
                  borderLeft: `6px solid ${hot ? "#ffc857" : "transparent"}`,
                  paddingLeft: 14,
                }}
              >
                {l || " "}
              </div>
            );
          })}
        </Card>
      </Rise>
      {s.caption ? <Caption>{s.caption}</Caption> : null}
    </div>
  );
};

const StepsScene: React.FC<{ s: Extract<Scene, { type: "steps" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const items = s.items.slice(0, 5);
  const gap = Math.max(8, Math.min(30, Math.floor((dur * 0.7) / items.length)));
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      {s.heading ? (
        <Rise>
          <Head size={76} style={{ marginBottom: 44 }}>
            {s.heading}
          </Head>
        </Rise>
      ) : null}
      {items.map((it, i) => (
        <Rise key={i} delay={8 + i * gap}>
          <div style={{ display: "flex", gap: 30, alignItems: "flex-start", marginBottom: 34 }}>
            {s.labels && s.labels[i] ? (
              <div style={{ minWidth: 200, fontFamily: t.mono, fontWeight: 700, fontSize: 40, color: i > 0 && s.labels[i] !== s.labels[i - 1] ? t.accent2 : t.accent, paddingTop: 12 }}>
                {s.labels[i]}
              </div>
            ) : (
            <div
              style={{
                minWidth: 76,
                height: 76,
                borderRadius: 38,
                border: `4px solid ${t.accent}`,
                color: t.accent,
                fontFamily: t.mono,
                fontWeight: 700,
                fontSize: 40,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {i + 1}
            </div>
            )}
            <div style={{ fontFamily: t.body, fontSize: 52, lineHeight: 1.25, color: t.ink, fontWeight: 600, paddingTop: 6 }}>{it}</div>
          </div>
        </Rise>
      ))}
    </div>
  );
};

const CompareScene: React.FC<{ s: Extract<Scene, { type: "compare" }> }> = ({ s }) => {
  const t = useT();
  const col = (c: { title: string; points: string[] }, color: string, delay: number) => (
    <Rise delay={delay} style={{ marginBottom: 36 }}>
      <Card style={{ borderColor: color }}>
        <Head size={64} color={color} style={{ marginBottom: 20 }}>
          {c.title}
        </Head>
        {c.points.slice(0, 3).map((p, i) => (
          <div key={i} style={{ fontFamily: t.body, fontSize: 46, lineHeight: 1.3, color: t.ink, fontWeight: 600, marginTop: 12 }}>
            {p}
          </div>
        ))}
      </Card>
    </Rise>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      {col(s.left, t.accent, 0)}
      {col(s.right, t.accent2, 16)}
    </div>
  );
};

const TokensScene: React.FC<{ s: Extract<Scene, { type: "tokens" }> }> = ({ s }) => {
  const t = useT();
  const f = useCurrentFrame();
  const tokens = s.tokens.slice(0, 12);
  const max = Math.max(...(s.weights ?? [1]), 1e-9);
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 22, justifyContent: "center" }}>
        {tokens.map((tok, i) => {
          const pop = spring({ frame: f - i * 3, fps: 30, config: { damping: 14 } });
          const w = s.weights ? (s.weights[i] ?? 0) / max : 0;
          const glow = interpolate(f, [20, 40], [0, w], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const focus = s.focus === i;
          return (
            <div key={i} style={{ transform: `scale(${pop})`, textAlign: "center" }}>
              <div
                style={{
                  fontFamily: t.mono,
                  fontSize: 54,
                  fontWeight: 700,
                  color: t.ink,
                  padding: "18px 28px",
                  borderRadius: 18,
                  border: `4px solid ${focus ? t.accent2 : t.cardBorder}`,
                  background: t.card,
                  boxShadow: s.weights ? `inset 0 0 0 200px ${t.accent}${Math.round(glow * 150).toString(16).padStart(2, "0")}` : "none",
                }}
              >
                {tok}
              </div>
              {s.weights ? (
                <div style={{ fontFamily: t.mono, fontSize: 32, color: t.muted, marginTop: 8, opacity: glow > 0 || w === 0 ? 1 : 0 }}>
                  {(s.weights[i] ?? 0).toFixed(2)}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {s.caption ? <Caption delay={24}>{s.caption}</Caption> : null}
    </div>
  );
};

const MatrixScene: React.FC<{ s: Extract<Scene, { type: "matrix" }> }> = ({ s }) => {
  const t = useT();
  const f = useCurrentFrame();
  const rows = s.rows.slice(0, 5).map((r) => r.slice(0, 5));
  const cols = Math.max(...rows.map((r) => r.length));
  const cell = Math.min(220, Math.floor((s.rowLabels ? 700 : 900) / cols));
  const hot = (r: number, c: number) => s.highlight?.some((h) => h[0] === r && h[1] === c);
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", height: "100%" }}>
      <div>
        {s.colLabels ? (
          <div style={{ display: "flex", marginLeft: s.rowLabels ? 220 : 0 }}>
            {s.colLabels.slice(0, cols).map((c, i) => (
              <div key={i} style={{ width: cell, textAlign: "center", fontFamily: t.mono, fontSize: 32, color: t.muted, paddingBottom: 14 }}>
                {c}
              </div>
            ))}
          </div>
        ) : null}
        {rows.map((r, ri) => (
          <div key={ri} style={{ display: "flex", alignItems: "center" }}>
            {s.rowLabels ? (
              <div style={{ width: 220, fontFamily: t.mono, fontSize: 32, color: t.muted, textAlign: "right", paddingRight: 20, boxSizing: "border-box" }}>
                {s.rowLabels[ri]}
              </div>
            ) : null}
            {r.map((v, ci) => {
              const p = spring({ frame: f - (ri * cols + ci) * 3, fps: 30, config: { damping: 200 } });
              const on = hot(ri, ci) && f > 24;
              return (
                <div
                  key={ci}
                  style={{
                    width: cell - 12,
                    height: cell - 12,
                    margin: 6,
                    borderRadius: 18,
                    border: `4px solid ${on ? t.accent2 : t.cardBorder}`,
                    background: on ? t.accent2 : t.card,
                    color: on ? "#111" : t.ink,
                    fontFamily: t.mono,
                    fontWeight: 700,
                    fontSize: Math.min(64, cell * 0.34),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: p,
                  }}
                >
                  {v}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {s.caption ? <Caption delay={26}>{s.caption}</Caption> : null}
    </div>
  );
};

const CaptureScene: React.FC<{ s: Extract<Scene, { type: "capture" }>; dur: number }> = ({ s, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const zoom = interpolate(f, [0, Math.max(dur, 1)], [1, 1.05]);
  let host = "";
  try {
    host = s.url ? new URL(s.url).host : "";
  } catch {
    host = "";
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
      <Rise>
        <div style={{ borderRadius: 26, overflow: "hidden", border: `3px solid ${t.cardBorder}`, background: "#fff" }}>
          <div style={{ background: "#e9edf3", padding: "16px 24px", display: "flex", alignItems: "center", gap: 12 }}>
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
              <div key={c} style={{ width: 20, height: 20, borderRadius: 10, background: c }} />
            ))}
            <div style={{ marginLeft: 16, flex: 1, background: "#fff", borderRadius: 12, padding: "8px 20px", fontFamily: t.mono, fontSize: 28, color: "#44506a" }}>
              {host}
            </div>
          </div>
          <div style={{ height: 900, overflow: "hidden" }}>
            <Img src={staticFile(s.image)} style={{ width: "100%", transform: `scale(${zoom})`, transformOrigin: "top center", display: "block" }} />
          </div>
        </div>
      </Rise>
      {s.caption ? <Caption>{s.caption}</Caption> : null}
    </div>
  );
};

const CtaScene: React.FC<{ s: Extract<Scene, { type: "cta" }> }> = ({ s }) => {
  const t = useT();
  const f = useCurrentFrame();
  const pulse = 1 + 0.04 * Math.sin(f / 5);
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", height: "100%", textAlign: "center" }}>
      <Rise>
        <div
          style={{
            transform: `scale(${pulse})`,
            background: t.accent,
            color: t.name === "paper" ? "#fff" : "#06162b",
            fontFamily: t.body,
            fontWeight: 800,
            fontSize: 64,
            padding: "26px 70px",
            borderRadius: 60,
            marginBottom: 56,
          }}
        >
          + Follow
        </div>
      </Rise>
      {s.lines.map((l, i) => (
        <Rise key={i} delay={8 + i * 6}>
          <Head size={78} color={i === s.lines.length - 1 ? t.accent2 : t.ink}>
            {l}
          </Head>
        </Rise>
      ))}
    </div>
  );
};

const SceneView: React.FC<{ scene: Scene; dur: number }> = ({ scene, dur }) => {
  switch (scene.type) {
    case "title":
      return <TitleScene s={scene} />;
    case "statement":
      return <StatementScene s={scene} />;
    case "equation":
      return <EquationScene s={scene} />;
    case "network":
      return <NetworkScene s={scene} />;
    case "plot":
      return <PlotScene s={scene} />;
    case "bars":
      return <BarsScene s={scene} />;
    case "code":
      return <CodeScene s={scene} />;
    case "steps":
      return <StepsScene s={scene} dur={dur} />;
    case "compare":
      return <CompareScene s={scene} />;
    case "tokens":
      return <TokensScene s={scene} />;
    case "matrix":
      return <MatrixScene s={scene} />;
    case "capture":
      return <CaptureScene s={scene} dur={dur} />;
    case "cta":
      return <CtaScene s={scene} />;
    default:
      return isScene4(scene.type) ? <Scene4View scene={scene as unknown as Scene45} dur={dur} /> : isScene3(scene.type) ? <Scene3View scene={scene as Scene3} dur={dur} /> : isScene2(scene.type) ? <Scene2View scene={scene as Scene2} dur={dur} /> : <SimView scene={scene as SimScene} dur={dur} />;
  }
};

// ---------- spoken captions ----------
const chunksOf = (text: string) => {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (cur && (cur + " " + w).length > 28) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + " " + w : w;
  }
  if (cur) out.push(cur);
  return out;
};

const Subtitles: React.FC<{ text: string; dur: number }> = ({ text, dur }) => {
  const t = useT();
  const f = useCurrentFrame();
  const chunks = chunksOf(text.replace(/\b([A-Z]) (?=[A-Z]\b)/g, "$1"));
  const total = chunks.reduce((a, c) => a + c.length + 4, 0);
  let acc = 0;
  let current = chunks[chunks.length - 1];
  for (const c of chunks) {
    acc += ((c.length + 4) / total) * dur;
    if (f < acc) {
      current = c;
      break;
    }
  }
  if (f > dur + 4) return null;
  return (
    <div style={{ position: "absolute", left: 60, right: 150, top: 1420, display: "flex", justifyContent: "center" }}>
      <div
        style={{
          background: t.captionBg,
          color: t.captionInk,
          fontFamily: t.body,
          fontWeight: 800,
          fontSize: 48,
          lineHeight: 1.2,
          padding: "18px 34px",
          borderRadius: 20,
          textAlign: "center",
        }}
      >
        {current}
      </div>
    </div>
  );
};

// A short, large header above the opening visual (owner, 2026-12-21: open on a visual, but with a brief title above it).
// Shown from the first frame, so the first picture of the short already says what it is about.
const Header: React.FC<{ text: string }> = ({ text }) => {
  const t = useT();
  const f = useCurrentFrame();
  const a = interpolate(f, [0, 8], [0.75, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const size = text.length <= 16 ? 92 : text.length <= 22 ? 78 : 66;
  return (
    <div style={{ position: "absolute", top: 255, left: 60, width: 960, height: 190, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: t.head, fontWeight: 800, fontSize: size, lineHeight: 1.05, color: t.ink, textAlign: "center", textTransform: t.headCase,
        transform: `scale(${a})`, textShadow: `0 0 26px ${t.accent}aa, 0 4px 18px rgba(0,0,0,0.6)` }}>
        {text}
      </div>
    </div>
  );
};

// A small label in capitals above everything, saying what kind of picture this is (owner, 2026-12-22, from a reference short's
// tags): MADE-UP EXAMPLE, REAL DATA, FROM THE ANNOUNCEMENT, HOW IT WORKS. Never "Illustration" (owner, 2026-12-23).
const Kicker: React.FC<{ text: string }> = ({ text }) => {
  const t = useT();
  const f = useCurrentFrame();
  const a = interpolate(f, [2, 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", top: 196, left: 0, width: 1080, display: "flex", justifyContent: "center", opacity: a }}>
      <div style={{ fontFamily: t.mono, fontWeight: 700, fontSize: 30, letterSpacing: 5, color: t.accent, textTransform: "uppercase",
        border: `2px solid ${t.accent}88`, borderRadius: 10, padding: "6px 18px", background: `${t.bg}cc` }}>
        {text}
      </div>
    </div>
  );
};

// A written definition of a term the voice has just used. On screen only; the voice does not read it.
const Define: React.FC<{ term: string; meaning: string }> = ({ term, meaning }) => {
  const t = useT();
  const f = useCurrentFrame();
  const a = interpolate(f, [6, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", top: 265, left: 70, width: 940, height: 170, display: "flex", alignItems: "center", opacity: a, transform: `translateY(${(1 - a) * -14}px)` }}>
      <div style={{ width: "100%", boxSizing: "border-box", background: t.card, border: `2px solid ${t.cardBorder}`, borderLeft: `10px solid ${t.accent}`, borderRadius: 16, padding: "14px 24px", fontFamily: t.body, fontSize: 36, lineHeight: 1.22, color: t.ink }}>
        <span style={{ fontWeight: 800, color: t.accent }}>{term}: </span>
        <span style={{ fontWeight: 400 }}>{meaning}</span>
      </div>
    </div>
  );
};

// The drafting sheet, alive: the grid drifts slowly, a soft light moves behind it and faint dust floats upward.
// On each kick drum of the music the grid brightens a little.
const DUST = (() => {
  const r = rand(2026);
  return Array.from({ length: 70 }, () => ({ x: r() * 1080, y: r() * 1920, s: 1.5 + r() * 3.5, v: 0.4 + r() * 1.4, ph: r() * 6.28 }));
})();

const Backdrop: React.FC<{ beat: Beat | null }> = ({ beat }) => {
  const t = useT();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  let pulse = 0;
  if (beat) {
    const tt = f / fps - (beat.offset ?? 0);
    if (tt > 0) pulse = Math.exp(-(((tt * beat.bpm) / 60) % 1) * 7);
  }
  const drift = f * 0.35;
  const lines = t.grid === "lines";
  const g = t.gridColor;
  const big = lines
    ? {
        backgroundImage: `linear-gradient(${g} 2px, transparent 2px), linear-gradient(90deg, ${g} 2px, transparent 2px)`,
        backgroundSize: "90px 90px",
        backgroundPosition: `${drift * 0.6}px ${-drift}px`,
      }
    : t.grid === "dots"
      ? { backgroundImage: `radial-gradient(${g} 3px, transparent 3px)`, backgroundSize: "54px 54px", backgroundPosition: `0px ${-drift}px` }
      : {};
  const fine = lines
    ? {
        backgroundImage: `linear-gradient(${g} 1px, transparent 1px), linear-gradient(90deg, ${g} 1px, transparent 1px)`,
        backgroundSize: "30px 30px",
        backgroundPosition: `${drift * 0.25}px ${-drift * 0.4}px`,
        opacity: 0.35,
      }
    : null;
  const lx = 540 + 260 * Math.sin(f / 140);
  const ly = 760 + 320 * Math.cos(f / 170);
  return (
    <AbsoluteFill style={{ background: t.bg }}>
      <AbsoluteFill style={{ background: `radial-gradient(900px 900px at ${lx}px ${ly}px, ${t.accent}22, transparent 70%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(700px 700px at ${1080 - lx}px ${1920 - ly}px, ${t.accent2}14, transparent 70%)` }} />
      {fine ? <AbsoluteFill style={fine} /> : null}
      <AbsoluteFill style={big} />
      <AbsoluteFill style={{ ...big, opacity: 0.8 * pulse }} />
      <AbsoluteFill>
        {DUST.map((d, i) => {
          const y = (((d.y - f * d.v) % 1920) + 1920) % 1920;
          const x = d.x + 14 * Math.sin(f / 50 + d.ph);
          return <div key={i} style={{ position: "absolute", left: x, top: y, width: d.s, height: d.s, borderRadius: d.s, background: t.accent, opacity: 0.18 + 0.18 * Math.sin(f / 30 + d.ph) + 0.15 * pulse, boxShadow: `0 0 ${d.s * 3}px ${t.accent}` }} />;
        })}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "radial-gradient(130% 90% at 50% 45%, transparent 55%, rgba(0,0,0,0.55) 100%)" }} />
    </AbsoluteFill>
  );
};

// Each scene comes in (rise, sharpen) and leaves (fade, slight blur) instead of cutting, and the camera creeps in while it is up.
const SceneShell: React.FC<{ span: number; children: React.ReactNode; instant?: boolean }> = ({ span, children, instant }) => {
  const f = useCurrentFrame();
  // the opening scene is fully there on frame 0: the first picture is what a scrolling viewer sees (owner, 2026-12-21)
  const inn = instant ? 1 : interpolate(f, [0, 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const out = interpolate(f, [span - 6, span], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const k = Math.min(inn, out);
  const push = interpolate(f, [0, Math.max(span, 1)], [1, 1.03]);
  const scale = push * (0.965 + 0.035 * inn) * (1 + 0.02 * (1 - out));
  return (
    <div style={{ width: "100%", height: "100%", opacity: k, transform: `translateY(${(1 - inn) * 26}px) scale(${scale})`, filter: k < 0.999 ? `blur(${(1 - k) * 10}px)` : undefined }}>
      {children}
    </div>
  );
};

// The sound bed: quiet under the voice, a little fuller in the pauses, faded in and out.
const Music: React.FC<{ short: ShortData }> = ({ short }) => {
  const m = short.music!;
  const speech = m.speech ?? 0.16;
  const gap = m.gap ?? 0.26;
  const ranges = short.lines.filter((l) => l.audio).map((l) => [l.from, l.from + l.durationInFrames] as const);
  const end = short.durationInFrames;
  return (
    <Audio
      src={staticFile(m.src)}
      volume={(f) => {
        let d = Infinity; // frames to the nearest speech
        for (const [a, b] of ranges) {
          if (f >= a && f <= b) {
            d = 0;
            break;
          }
          d = Math.min(d, f < a ? a - f : f - b);
        }
        const v = speech + (gap - speech) * Math.min(1, Math.max(0, (d - 2) / 8));
        const fadeIn = Math.min(1, f / 12);
        const fadeOut = Math.min(1, Math.max(0, (end - f) / 30));
        return v * fadeIn * fadeOut;
      }}
    />
  );
};

// ---------- the short ----------
export const Short: React.FC<{ short: ShortData }> = ({ short }) => {
  const theme = themes[short.theme ?? "blueprint"] ?? themes.blueprint;
  const beat: Beat | null = short.music ? { bpm: short.music.bpm, offset: short.music.offset ?? 0 } : null;
  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    document.fonts.ready.then(() => continueRender(handle));
  }, [handle]);
  return (
    <T.Provider value={theme}>
      <BeatCtx.Provider value={beat}>
        <Backdrop beat={beat} />
        {short.music ? <Music short={short} /> : null}
        {short.lines.map((line, i) => {
          const next = short.lines[i + 1];
          // line 1's picture starts on frame 0, before its voice (which keeps its own start)
          const start = i === 0 ? 0 : line.from;
          const span = (next ? next.from : short.durationInFrames) - start;
          return (
            <Sequence key={line.id} from={start} durationInFrames={span} layout="none">
              <FromCtx.Provider value={start}>
                {line.audio ? (start === line.from ? <Audio src={staticFile(line.audio)} /> : <Sequence from={line.from - start} layout="none"><Audio src={staticFile(line.audio)} /></Sequence>) : null}
                <div style={{ position: "absolute", top: 445, left: 70, width: 940, height: 1170, transform: "scale(0.81)", transformOrigin: "top center" }}>
                  <SceneShell span={next ? span : span + 40} instant={i === 0}>
                    <SceneView scene={line.scene} dur={line.durationInFrames + (line.from - start)} />
                  </SceneShell>
                </div>
                {line.define ? <Define term={line.define.term} meaning={line.define.meaning} /> : null}
                {line.header && !line.define ? <Header text={line.header} /> : null}
                {line.kicker ? <Kicker text={line.kicker} /> : null}
                <Sequence from={line.from - start} layout="none"><Subtitles text={line.text} dur={line.durationInFrames} /></Sequence>
              </FromCtx.Provider>
            </Sequence>
          );
        })}
      </BeatCtx.Provider>
    </T.Provider>
  );
};
