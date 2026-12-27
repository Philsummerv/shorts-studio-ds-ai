import { createContext, useContext } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { themes, type Theme } from "./themes";

export const T = createContext<Theme>(themes.blueprint);
export const useT = () => useContext(T);

// The music's tempo, so motion can land on the beat. `from` is where the current line starts in the whole video,
// because useCurrentFrame() inside a <Sequence> counts from the start of that line.
export type Beat = { bpm: number; offset: number };
export const BeatCtx = createContext<Beat | null>(null);
export const FromCtx = createContext(0);

/** 1 on each kick drum, falling to 0 before the next one. 0 when the short has no music. */
export const useBeatPulse = (sharp = 7) => {
  const beat = useContext(BeatCtx);
  const from = useContext(FromCtx);
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!beat) return 0;
  const t = (from + f) / fps - beat.offset;
  if (t < 0) return 0;
  const ph = (t * beat.bpm) / 60 % 1;
  return Math.exp(-ph * sharp);
};

// Seeded random numbers: the same picture on every render and in every render process.
export const rand = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const gauss = (r: () => number) => {
  const u = Math.max(r(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
};
export const hashStr = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
