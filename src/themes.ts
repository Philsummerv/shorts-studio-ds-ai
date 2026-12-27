import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadGrotesk } from "@remotion/google-fonts/SpaceGrotesk";
import { loadFont as loadSerif } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadHand } from "@remotion/google-fonts/Caveat";

const opts = { subsets: ["latin" as const] };
const inter = loadInter("normal", { weights: ["400", "600", "800"], ...opts }).fontFamily;
const mono = loadMono("normal", { weights: ["400", "700"], ...opts }).fontFamily;
const grotesk = loadGrotesk("normal", { weights: ["500", "700"], ...opts }).fontFamily;
const serif = loadSerif("normal", { weights: ["600", "800"], ...opts }).fontFamily;
const hand = loadHand("normal", { weights: ["600", "700"], ...opts }).fontFamily;

export type Theme = {
  name: string;
  bg: string;
  grid: "lines" | "dots" | "none";
  gridColor: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  card: string;
  cardBorder: string;
  captionBg: string;
  captionInk: string;
  head: string;
  body: string;
  mono: string;
  headWeight: number;
  headCase: "none" | "uppercase";
};

export const themes: Record<string, Theme> = {
  // Deep navy drafting sheet, cyan lines, monospace labels.
  blueprint: {
    name: "blueprint",
    bg: "#0b1b33",
    grid: "lines",
    gridColor: "rgba(120,190,255,0.10)",
    ink: "#eaf3ff",
    muted: "#8fb0d6",
    accent: "#5cd6ff",
    accent2: "#ffc857",
    card: "rgba(255,255,255,0.05)",
    cardBorder: "rgba(120,190,255,0.35)",
    captionBg: "rgba(4,12,26,0.82)",
    captionInk: "#ffffff",
    head: grotesk,
    body: inter,
    mono,
    headWeight: 700,
    headCase: "none",
  },
  // Dark green chalkboard, hand-written headings, chalk yellow.
  chalk: {
    name: "chalk",
    bg: "#1f3a33",
    grid: "none",
    gridColor: "transparent",
    ink: "#f4f1e6",
    muted: "#a9c2b5",
    accent: "#ffe27a",
    accent2: "#ff9d8a",
    card: "rgba(0,0,0,0.16)",
    cardBorder: "rgba(244,241,230,0.45)",
    captionBg: "rgba(10,24,20,0.85)",
    captionInk: "#ffffff",
    head: hand,
    body: inter,
    mono,
    headWeight: 700,
    headCase: "none",
  },
  // Warm graph paper, navy ink, red pen, serif headings.
  paper: {
    name: "paper",
    bg: "#f6f1e4",
    grid: "dots",
    gridColor: "rgba(30,50,90,0.16)",
    ink: "#172443",
    muted: "#5d6a85",
    accent: "#d6402b",
    accent2: "#1f6feb",
    card: "#fffdf7",
    cardBorder: "rgba(23,36,67,0.25)",
    captionBg: "rgba(23,36,67,0.92)",
    captionInk: "#ffffff",
    head: serif,
    body: inter,
    mono,
    headWeight: 800,
    headCase: "none",
  },
};

// Caveat reads small; scale headings up when it is the heading font.
export const headScale = (t: Theme) => (t.name === "chalk" ? 1.28 : 1);
