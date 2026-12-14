import React from "react";
import { Composition } from "remotion";
import { Staircase } from "./Staircase";
import { FPS, FRAMES, H, W } from "./story";

export const Root: React.FC = () => (
  <Composition id="Staircase" component={Staircase} durationInFrames={FRAMES} fps={FPS} width={W} height={H} />
);
