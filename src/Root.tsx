import React from "react";
import { Composition } from "remotion";
import { Short, type ShortData } from "./Short";
import sample from "./sample.json";

// One composition; each render passes its own short with --props=build/<id>.props.json.
export const RemotionRoot = () => (
  <Composition
    id="Short"
    component={Short}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={300}
    defaultProps={{ short: sample as unknown as ShortData }}
    calculateMetadata={({ props }) => ({
      durationInFrames: props.short.durationInFrames,
      fps: props.short.fps ?? 30,
    })}
  />
);
